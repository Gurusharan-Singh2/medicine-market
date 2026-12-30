import { route } from "@/lib/api";
import { audit, badRequest, fcmReady, notFound, pushReady, sendFcmToAll, sendPush } from "@medical/core";
import { db, devicePushTokens, notifications, pushSubscriptions, users } from "@medical/database";
import { desc, eq, inArray, or } from "drizzle-orm";
import { z } from "zod";

export const runtime = "nodejs";

const AUDIENCES = ["all", "customer", "delivery", "vendor", "lab", "doctor", "user"] as const;

const sendSchema = z.object({
  title: z.string().trim().min(1).max(100),
  body: z.string().trim().min(1).max(300),
  link: z
    .string()
    .trim()
    .max(200)
    .optional()
    .default("/")
    .refine((v) => !v || (v.startsWith("/") && !v.startsWith("//")), "Link must start with /"),
  image: z
    .string()
    .trim()
    .max(500)
    .optional()
    .default("")
    .refine((v) => !v || /^https:\/\//i.test(v) || (v.startsWith("/") && !v.startsWith("//")), "Image must be an https:// URL or uploaded path"),
  audience: z.enum(AUDIENCES),
  target: z.string().trim().max(160).optional(),
});

async function getStats() {
  const [appRows, webRows, logs] = await Promise.all([
    db.select({ userId: devicePushTokens.userId }).from(devicePushTokens).catch(() => []),
    db.select({ userId: pushSubscriptions.userId }).from(pushSubscriptions).catch(() => []),
    db
      .select({
        id: notifications.id,
        title: notifications.title,
        body: notifications.body,
        link: notifications.link,
        status: notifications.status,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .where(eq(notifications.template, "admin_broadcast"))
      .orderBy(desc(notifications.id))
      .limit(20)
      .catch(() => []),
  ]);
  const userSet = new Set<number>([
    ...appRows.map((r) => r.userId).filter((v): v is number => v !== null),
    ...webRows.map((r) => r.userId),
  ]);
  return {
    fcmReady: fcmReady(),
    webPushReady: pushReady(),
    appDevices: appRows.length,
    webSubscriptions: webRows.length,
    reachableUsers: Math.max(userSet.size, appRows.length > 0 ? 1 : 0),
    recent: logs,
  };
}

export const GET = route({ roles: ["admin"], permission: "settings.manage" }, async () => getStats());

export const POST = route({ roles: ["admin"], permission: "settings.manage", body: sendSchema }, async ({ user, body, ip }) => {
  const defaultLink = body.audience === "vendor" ? "/vendor" : body.audience === "delivery" ? "/delivery-partner" : "/";
  const link = body.link && body.link !== "/" ? body.link : defaultLink;
  const image = body.image || undefined;
  let targeted = 0;
  let reached = 0;
  let failed = 0;

  if (body.audience === "all") {
    const [appRows, webRows] = await Promise.all([
      db.select({ userId: devicePushTokens.userId }).from(devicePushTokens).catch(() => []),
      db.select({ userId: pushSubscriptions.userId }).from(pushSubscriptions).catch(() => []),
    ]);
    if (!appRows.length && !webRows.length) {
      throw badRequest("No devices are registered yet. Open the v1.5 Android app, tap Allow on notifications, and try again.");
    }

    if (fcmReady() && appRows.length) {
      const fcmRes = await sendFcmToAll({ title: body.title, body: body.body, link, image });
      targeted += fcmRes.targeted;
      reached += fcmRes.sent;
      failed += fcmRes.failed;
    }

    const linkedUsers = [...new Set([...appRows.map((r) => r.userId).filter((v): v is number => v !== null), ...webRows.map((r) => r.userId)])].slice(0, 500);
    const webUserSet = new Set(webRows.map((r) => r.userId));
    for (let i = 0; i < linkedUsers.length; i += 10) {
      const slice = linkedUsers.slice(i, i + 10);
      await Promise.all(
        slice.map(async (uid) => {
          await db.insert(notifications).values({
            userId: uid,
            channel: "in_app",
            template: "admin_broadcast",
            title: body.title,
            body: body.body,
            link,
            status: "sent",
          }).catch(() => {});
          if (webUserSet.has(uid) && pushReady()) {
            targeted++;
            try {
              await sendPush(uid, { title: body.title, body: body.body, link, image });
              reached++;
            } catch {
              failed++;
            }
          }
        }),
      );
    }

    if (!linkedUsers.length) {
      await db.insert(notifications).values({
        userId: user!.id,
        channel: "in_app",
        template: "admin_broadcast",
        title: body.title,
        body: body.body,
        link,
        status: reached > 0 ? "sent" : "failed",
      }).catch(() => {});
    }
  } else {
    let targetIds: number[] = [];
    if (body.audience === "user") {
      const q = (body.target ?? "").trim();
      if (!q) throw badRequest("Enter a user ID, phone number, or email");
      const digits = q.replace(/\D/g, "");
      const phone10 = digits.length > 10 ? digits.slice(-10) : digits;
      const conds = [eq(users.email, q.toLowerCase())];
      if (phone10.length >= 10) conds.push(eq(users.phone, phone10), eq(users.phone, q));
      if (/^\d+$/.test(q)) conds.push(eq(users.id, Number(q)));
      const [found] = await db.select({ id: users.id }).from(users).where(or(...conds)).limit(1);
      if (!found) throw notFound("No user found matching that ID, phone, or email");
      targetIds = [found.id];
    } else {
      const [appRows, webRows] = await Promise.all([
        db.select({ userId: devicePushTokens.userId }).from(devicePushTokens).catch(() => []),
        db.select({ userId: pushSubscriptions.userId }).from(pushSubscriptions).catch(() => []),
      ]);
      const reachable = [...new Set([...appRows.map((r) => r.userId).filter((v): v is number => v !== null), ...webRows.map((r) => r.userId)])];
      if (!reachable.length) {
        throw badRequest(`No signed-in ${body.audience} devices are registered yet.`);
      }
      const matched = await db.select({ id: users.id }).from(users).where(inArray(users.id, reachable.slice(0, 1000)));
      const roleMatched = await db.select({ id: users.id }).from(users).where(eq(users.role, body.audience));
      const roleSet = new Set(roleMatched.map((r) => r.id));
      targetIds = matched.map((r) => r.id).filter((id) => roleSet.has(id)).slice(0, 500);
      if (!targetIds.length) throw badRequest(`No registered ${body.audience} devices found yet.`);
    }

    targeted = targetIds.length;
    for (let i = 0; i < targetIds.length; i += 10) {
      const slice = targetIds.slice(i, i + 10);
      await Promise.all(
        slice.map(async (uid) => {
          try {
            await db.insert(notifications).values({
              userId: uid,
              channel: "in_app",
              template: "admin_broadcast",
              title: body.title,
              body: body.body,
              link,
              status: "sent",
            });
            await sendPush(uid, { title: body.title, body: body.body, link, image });
            reached++;
          } catch {
            failed++;
          }
        }),
      );
    }
  }

  await audit(
    { id: user!.id, role: user!.role },
    "notification.broadcast",
    "notification",
    body.audience,
    { title: body.title, audience: body.audience, targeted, reached, failed, link, hasImage: !!image },
    ip,
  );

  return { ok: true, targeted, reached, failed, fcmReady: fcmReady(), webPushReady: pushReady() };
});
