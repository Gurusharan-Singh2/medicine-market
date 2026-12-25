import { intParam, route } from "@/lib/api";
import { vendorUpdateStatus } from "@medical/core";
import { vendorStatusSchema } from "@medical/validation";
export const POST = route({ roles: ["vendor"], body: vendorStatusSchema }, async ({ user, params, body }) => {
  await vendorUpdateStatus(user!.id, intParam(params.id), body.status);
  return { ok: true };
});
