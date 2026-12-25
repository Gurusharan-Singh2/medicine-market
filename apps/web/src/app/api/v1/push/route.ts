import { route } from "@/lib/api";
import { badRequest, pushReady, removePush, savePush, sendPush } from "@medical/core";
import { z } from "zod";

const endpoint = z.string().url().max(1000);

/** Remembers this browser and sends a first notification, so that the customer sees that it works. */
export const POST = route({ auth: true, body: z.object({ endpoint, p256dh: z.string().min(20).max(160), auth: z.string().min(8).max(80) }) }, async ({ user, body }) => {
  if (!pushReady()) throw badRequest("Push notifications are not set up yet");
  await savePush(user!.id, body);
  await sendPush(user!.id, { title: "Notifications are on", body: "We'll tell you when it is time to order again.", link: "/account/refills" }).catch(() => {});
  return { ok: true };
});

export const DELETE = route({ auth: true, body: z.object({ endpoint }) }, async ({ user, body }) => {
  await removePush(user!.id, body.endpoint);
  return { ok: true };
});
