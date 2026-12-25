import { intParam, route } from "@/lib/api";
import { confirmAppointment } from "@medical/core";
import { z } from "zod";
export const POST = route({ roles: ["doctor"], body: z.object({ status: z.enum(["confirmed", "completed", "cancelled", "no_show"]) }) }, async ({ user, params, body }) => {
  await confirmAppointment(user!.id, intParam(params.id), body.status);
  return { ok: true };
});
