import { route } from "@/lib/api";
import { submitUpiUtr } from "@medical/core";
import { z } from "zod";

/** Direct UPI: customer submits their 12-digit UTR / Transaction ID after paying via QR or UPI app. */
export const POST = route(
  { auth: true, body: z.object({ providerOrderId: z.string().min(4).max(80), utr: z.string().min(10).max(24) }) },
  async ({ user, body }) => submitUpiUtr(body.providerOrderId, user!.id, body.utr),
);
