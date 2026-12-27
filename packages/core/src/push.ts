/** Web push: browsers of customers that allowed notifications. Needs VAPID keys (npm run push:keys). */
import { db, pushSubscriptions } from "@medical/database";
import { and, eq, inArray } from "drizzle-orm";
import { sendNotification } from "web-push";
import { fcmReady, hasDeviceToken, sendFcm } from "./fcm";
import { sha256 } from "./crypto";
import { badRequest } from "./errors";
import { describeError, logger } from "./logger";

export const pushPublicKey = () => process.env.VAPID_PUBLIC_KEY || null;
export const pushReady = () => !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

/** Push services of the browsers. The server posts to the address that a browser gives, so accept no other host. */
const HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/, /(^|\.)push\.apple\.com$/];
export function isPushEndpoint(endpoint: string): boolean {
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && !u.port && !u.username && HOSTS.some((h) => h.test(u.hostname));
  } catch {
    return false;
  }
}

const MAX_BROWSERS = 10;

export async function savePush(userId: number, s: { endpoint: string; p256dh: string; auth: string }) {
  if (!isPushEndpoint(s.endpoint)) throw badRequest("This browser's notification service is not supported");
  const endpointHash = sha256(s.endpoint);
  // The same browser with another account: the notifications now belong to the new one.
  await db.insert(pushSubscriptions).values({ userId, endpointHash, ...s }).onDuplicateKeyUpdate({ set: { userId, p256dh: s.p256dh, auth: s.auth } });
  const all = await db.select({ id: pushSubscriptions.id }).from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId)).orderBy(pushSubscriptions.id);
  const old = all.slice(0, -MAX_BROWSERS).map((x) => x.id);
  if (old.length) await db.delete(pushSubscriptions).where(inArray(pushSubscriptions.id, old));
}

export async function removePush(userId: number, endpoint: string) {
  await db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpointHash, sha256(endpoint))));
}

/** False without keys or before the tables exist, so that other notifications never depend on push. */
export async function hasPush(userId: number): Promise<boolean> {
  if (pushReady()) {
    const [s] = await db.select({ id: pushSubscriptions.id }).from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId)).limit(1).catch(() => []);
    if (s) return true;
  }
  return hasDeviceToken(userId);
}

/** Sends to every browser and mobile app device of the customer. Fails only when none could be reached. */
export async function sendPush(userId: number, message: { title: string; body: string; link: string; image?: string }) {
  let sent = 0;
  let failed = 0;

  if (pushReady()) {
    const subs = await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId)).catch(() => []);
    const vapidDetails = { subject: process.env.VAPID_SUBJECT || process.env.NEXT_PUBLIC_SITE_URL || "mailto:support@example.com", publicKey: process.env.VAPID_PUBLIC_KEY!, privateKey: process.env.VAPID_PRIVATE_KEY! };
    for (const s of subs) {
      try {
        await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(message), { vapidDetails, TTL: 86400, timeout: 10_000 });
        sent++;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, s.id));
        else {
          failed++;
          logger.warn({ status, err: describeError(e) }, "push failed");
        }
      }
    }
  }

  if (fcmReady()) {
    const r = await sendFcm(userId, message);
    sent += r.sent;
    failed += r.failed;
  }

  if (failed && sent === 0) throw new Error("Push failed");
}
