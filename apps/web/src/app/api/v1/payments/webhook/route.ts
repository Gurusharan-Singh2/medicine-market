import { route } from "@/lib/api";
import { handleWebhook } from "@medical/core";

/** Payment provider webhook. Signature-verified (HMAC-SHA256 of the raw body) and idempotent. */
export const POST = route({ csrfExempt: true }, async ({ req }) => {
  const raw = await req.text();
  return handleWebhook(raw, req.headers.get("x-razorpay-signature") ?? req.headers.get("x-webhook-signature"));
});
