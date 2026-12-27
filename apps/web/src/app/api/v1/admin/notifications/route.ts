import { route } from "@/lib/api";
import { audit, badRequest, fcmReady, notFound, pushReady, sendPush } from "@medical/core";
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
        action: notifications.template,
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
  const userSet = new Set<number>([...appRows.map((r) => r.userId), ...webRows.map((r) => r.userId)]);
  return {
    fcmReady: fcmReady(),
    webPushReady: pushReady(),
    appDevices: appRows.length,
    webSubscriptions: webRows.length,
    reachableUsers: userSet.size,
    recent: logs,
  };
}

export const GET = route({ roles: ["admin"], permission: "settings.manage" }, async () => getStats());

export const POST = route({ roles: ["admin"], permission: "settings.manage", body: sendSchema }, async ({ user, body, ip }) => {
  const link = body.link || "/";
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
    const reachable = [...new Set([...appRows.map((r) => r.userId), ...webRows.map((r) => r.userId)])];
    if (!reachable.length) {
      throw badRequest("No devices are registered for push notifications yet. Open the app, allow notifications, and sign in first.");
    }
    if (body.audience === "all") {
      targetIds = reachable.slice(0, 500);
    } else {
      const matched = await db
        .select({ id: users.id })
        .from(users)
        .where(inArray(users.id, reachable.slice(0, 1000)));
      // Filter by role cleanly in a second query so Drizzle enum typing stays strict
      const roleMatched = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.role, body.audience));
      const roleSet = new Set(roleMatched.map((r) => r.id));
      targetIds = matched
        .map((r) => r.id)
        .filter((id) => roleSet.has(id))
        .slice(0, 500);
      if (!targetIds.length) {
        throw badRequest(`No registered ${body.audience} devices found yet.`);
      }
    }
  }

  let reached = 0;
  let failed = 0;
  const BATCH = 10;

  for (let i = 0; i < targetIds.length; i += BATCH) {
    const slice = targetIds.slice(i, i + BATCH);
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
          await sendPush(uid, { title: body.title, body: body.body, link });
          reached++;
        } catch {
          failed++;
        }
      }),
    );
  }

  await audit(
    { id: user!.id, role: user!.role },
    "notification.broadcast",
    "notification",
    body.audience === "user" ? targetIds[0]! : body.audience,
    { title: body.title, audience: body.audience, targeted: targetIds.length, reached, failed, link },
    ip,
  );

  return { ok: true, targeted: targetIds.length, reached, failed, fcmReady: fcmReady(), webPushReady: pushReady() };
});
