import { route } from "@/lib/api";
import { fcmReady, removeDeviceToken, saveDeviceToken, sendFcm } from "@medical/core";
import { z } from "zod";

const token = z.string().trim().min(20).max(512);
const platform = z.enum(["android", "ios"]).optional().default("android");

/** Registers a native Android/iOS FCM token for upper-bar and lock-screen push notifications. */
export const POST = route({ auth: true, body: z.object({ token, platform }) }, async ({ user, body }) => {
  await saveDeviceToken(user!.id, body.token, body.platform);
  if (fcmReady()) {
    await sendFcm(user!.id, {
      title: "Notifications are on",
      body: "You'll get live order, prescription, and delivery updates here.",
      link: "/account/notifications",
    }).catch(() => {});
  }
  return { ok: true, fcmReady: fcmReady() };
});

export const DELETE = route({ auth: true, body: z.object({ token }) }, async ({ user, body }) => {
  await removeDeviceToken(user!.id, body.token);
  return { ok: true };
});
