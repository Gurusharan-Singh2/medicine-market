import { route } from "@/lib/api";
import { fcmReady, removeDeviceToken, saveDeviceToken, sendFcmToToken, sha256 } from "@medical/core";
import { db, devicePushTokens } from "@medical/database";
import { eq } from "drizzle-orm";
import { z } from "zod";

const token = z.string().trim().min(20).max(512);
const platform = z.enum(["android", "ios"]).optional().default("android");

/** Registers a native Android/iOS FCM token (works both before and after sign-in). */
export const POST = route({ body: z.object({ token, platform }) }, async ({ req, user, body }) => {
  const tokenHash = sha256(body.token);
  const [existing] = await db.select({ id: devicePushTokens.id }).from(devicePushTokens).where(eq(devicePushTokens.tokenHash, tokenHash)).limit(1).catch(() => []);
  await saveDeviceToken(user?.id ?? null, body.token, body.platform);

  // Send one welcome push the first time a device registers.
  if (!existing && fcmReady()) {
    const portal = req.headers.get("x-portal");
    const link = portal === "vendor" ? "/vendor" : portal === "delivery" ? "/delivery-partner" : "/account/notifications";
    await sendFcmToToken(body.token, {
      title: "Notifications are on",
      body: portal === "vendor" ? "You'll get instant sound alerts when new pharmacy orders arrive." : portal === "delivery" ? "You'll get instant sound alerts when new delivery requests arrive." : "You'll get live order, prescription, and delivery updates here.",
      link,
    }).catch(() => {});
  }
  return { ok: true, linkedUser: !!user, fcmReady: fcmReady() };
});

export const DELETE = route({ auth: true, body: z.object({ token }) }, async ({ user, body }) => {
  await removeDeviceToken(user!.id, body.token);
  return { ok: true };
});
