import { intParam, route } from "@/lib/api";
import { partnerAdvance } from "@medical/core";
import { partnerAdvanceSchema } from "@medical/validation";
export const POST = route({ roles: ["delivery"], body: partnerAdvanceSchema }, async ({ user, params, body }) => {
  await partnerAdvance(user!.id, intParam(params.id), body.action, { otp: body.otp, reason: body.reason, proofNote: body.proofNote });
  return { ok: true };
});
