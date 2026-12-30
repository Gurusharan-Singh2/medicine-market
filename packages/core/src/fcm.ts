/** Firebase Cloud Messaging (FCM HTTP v1) push for native Android/iOS app notifications. Zero extra SDK deps. */
import { createSign } from "node:crypto";
import { db, devicePushTokens } from "@medical/database";
import { and, eq, inArray } from "drizzle-orm";
import { sha256 } from "./crypto";
import { badRequest } from "./errors";
import { describeError, logger } from "./logger";

interface FcmCreds {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

const g = globalThis as unknown as { __medicalFcmToken?: { token: string; exp: number } };
const MAX_DEVICES = 10;
export const FCM_CHANNEL_ID = "nearwell_alerts_v2";

function getCreds(): FcmCreds | null {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson) as { project_id?: string; client_email?: string; private_key?: string };
      if (parsed.project_id && parsed.client_email && parsed.private_key) {
        return {
          projectId: parsed.project_id,
          clientEmail: parsed.client_email,
          privateKey: parsed.private_key.replace(/\\n/g, "\n"),
        };
      }
    } catch {
      return null;
    }
  }
  const projectId = process.env.FCM_PROJECT_ID;
  const clientEmail = process.env.FCM_CLIENT_EMAIL;
  const privateKey = process.env.FCM_PRIVATE_KEY?.replace(/\\n/g, "\n");
  return projectId && clientEmail && privateKey ? { projectId, clientEmail, privateKey } : null;
}

export const fcmReady = () => getCreds() !== null;

const b64url = (v: string | Buffer) => Buffer.from(v).toString("base64url");

async function accessToken(creds: FcmCreds): Promise<string> {
  if (g.__medicalFcmToken && Date.now() < g.__medicalFcmToken.exp) return g.__medicalFcmToken.token;
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(
    JSON.stringify({
      iss: creds.clientEmail,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }),
  );
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${claim}`);
  const jwt = `${header}.${claim}.${signer.sign(creds.privateKey, "base64url")}`;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }),
  });
  if (!res.ok) throw new Error(`FCM OAuth ${res.status}`);
  const data = (await res.json()) as { access_token: string; expires_in?: number };
  g.__medicalFcmToken = { token: data.access_token, exp: Date.now() + Math.max(60, (data.expires_in ?? 3600) - 120) * 1000 };
  return data.access_token;
}

export async function saveDeviceToken(userId: number | null, token: string, platform: "android" | "ios" = "android") {
  const clean = token.trim();
  if (clean.length < 20 || clean.length > 512) throw badRequest("Invalid device notification token");
  const tokenHash = sha256(clean);
  if (userId !== null) {
    await db
      .insert(devicePushTokens)
      .values({ userId, tokenHash, token: clean, platform })
      .onDuplicateKeyUpdate({ set: { userId, token: clean, platform } });
    const all = await db.select({ id: devicePushTokens.id }).from(devicePushTokens).where(eq(devicePushTokens.userId, userId)).orderBy(devicePushTokens.id);
    const old = all.slice(0, -MAX_DEVICES).map((x) => x.id);
    if (old.length) await db.delete(devicePushTokens).where(inArray(devicePushTokens.id, old));
  } else {
    // Guest install: save without overwriting an already-linked user_id if the same token re-registers while logged out.
    await db
      .insert(devicePushTokens)
      .values({ userId: null, tokenHash, token: clean, platform })
      .onDuplicateKeyUpdate({ set: { token: clean, platform } });
  }
}

export async function removeDeviceToken(userId: number | null, token: string) {
  if (userId === null) return;
  await db
    .update(devicePushTokens)
    .set({ userId: null })
    .where(and(eq(devicePushTokens.userId, userId), eq(devicePushTokens.tokenHash, sha256(token.trim()))));
}

export async function hasDeviceToken(userId: number): Promise<boolean> {
  if (!fcmReady()) return false;
  const [row] = await db.select({ id: devicePushTokens.id }).from(devicePushTokens).where(eq(devicePushTokens.userId, userId)).limit(1).catch(() => []);
  return !!row;
}

export interface PushMessage {
  title: string;
  body: string;
  link: string;
  image?: string;
}

function absoluteImageUrl(raw?: string): string | undefined {
  const v = raw?.trim();
  if (!v) return undefined;
  if (/^https:\/\//i.test(v)) return v;
  if (v.startsWith("/") && !v.startsWith("//")) {
    const base = (process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "https://medical-iota-ten.vercel.app")).replace(/\/+$/, "");
    return `${base}${v}`;
  }
  return undefined;
}

async function sendToTokenRows(rows: { id: number; token: string }[], message: PushMessage): Promise<{ sent: number; failed: number }> {
  const creds = getCreds();
  if (!creds || !rows.length) return { sent: 0, failed: 0 };

  const bearer = await accessToken(creds);
  const url = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(creds.projectId)}/messages:send`;
  const image = absoluteImageUrl(message.image);
  let sent = 0;
  let failed = 0;

  for (const row of rows) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${bearer}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          message: {
            token: row.token,
            notification: {
              title: message.title,
              body: message.body,
              ...(image ? { image } : {}),
            },
            data: {
              link: message.link,
              title: message.title,
              body: message.body,
              ...(image ? { image } : {}),
            },
            android: {
              priority: "HIGH",
              notification: {
                channel_id: FCM_CHANNEL_ID,
                visibility: "PUBLIC",
                sound: "default",
                default_sound: true,
                default_vibrate_timings: true,
                notification_priority: "PRIORITY_HIGH",
                ...(image ? { image } : {}),
              },
            },
          },
        }),
      });
      if (res.ok) {
        sent++;
        continue;
      }
      const errText = await res.text().catch(() => "");
      if (row.id > 0 && (res.status === 404 || errText.includes("UNREGISTERED") || errText.includes("NOT_FOUND"))) {
        await db.delete(devicePushTokens).where(eq(devicePushTokens.id, row.id));
      } else {
        failed++;
        logger.warn({ status: res.status, err: errText.slice(0, 200) }, "fcm push failed");
      }
    } catch (e) {
      failed++;
      logger.warn({ err: describeError(e) }, "fcm push error");
    }
  }
  return { sent, failed };
}

/** Sends a high-priority heads-up & lock-screen notification to every registered app device for the user. */
export async function sendFcm(userId: number, message: PushMessage): Promise<{ sent: number; failed: number }> {
  const rows = await db.select({ id: devicePushTokens.id, token: devicePushTokens.token }).from(devicePushTokens).where(eq(devicePushTokens.userId, userId)).catch(() => []);
  return sendToTokenRows(rows, message);
}

/** Sends directly to one FCM token (used for guest welcome push before sign-in). */
export async function sendFcmToToken(token: string, message: PushMessage): Promise<{ sent: number; failed: number }> {
  return sendToTokenRows([{ id: 0, token: token.trim() }], message);
}

/** Sends to all registered app devices (both signed-in and guest installs). */
export async function sendFcmToAll(message: PushMessage, limit = 500): Promise<{ sent: number; failed: number; targeted: number }> {
  const rows = await db.select({ id: devicePushTokens.id, token: devicePushTokens.token }).from(devicePushTokens).limit(limit).catch(() => []);
  const res = await sendToTokenRows(rows, message);
  return { ...res, targeted: rows.length };
}
