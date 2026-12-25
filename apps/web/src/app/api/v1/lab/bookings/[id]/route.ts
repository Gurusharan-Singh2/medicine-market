import { intParam, route } from "@/lib/api";
import { labUpdateBooking } from "@medical/core";
import { z } from "zod";
export const POST = route({ roles: ["lab"], body: z.object({ action: z.enum(["assign_phlebotomist", "sample_collected", "processing", "cancel"]), name: z.string().trim().max(120).optional(), phone: z.string().trim().max(20).optional(), reason: z.string().max(200).optional() }) }, async ({ user, params, body }) => {
  await labUpdateBooking({ id: user!.id, role: user!.role }, intParam(params.id), body.action, body);
  return { ok: true };
});
