import { route } from "@/lib/api";
import { setRefillChannels } from "@medical/core";
import { z } from "zod";

export const PUT = route({ auth: true, body: z.object({ push: z.boolean(), sms: z.boolean(), email: z.boolean(), whatsapp: z.boolean() }) }, async ({ user, body }) => {
  await setRefillChannels(user!.id, body);
  return { ok: true };
});
