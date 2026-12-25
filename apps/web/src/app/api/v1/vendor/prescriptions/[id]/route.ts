import { intParam, route } from "@/lib/api";
import { reviewPrescription } from "@medical/core";
import { rxReviewSchema } from "@medical/validation";
/** Vendors' registered pharmacists may review prescriptions on orders assigned to their pharmacy. */
export const POST = route({ roles: ["vendor"], permission: "prescriptions.review", body: rxReviewSchema }, async ({ user, params, body }) => {
  await reviewPrescription({ id: user!.id, role: user!.role }, intParam(params.id), body.action, body.reason);
  return { ok: true };
});
