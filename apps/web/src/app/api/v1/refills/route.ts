import { route } from "@/lib/api";
import { MAX_CYCLE, MIN_CYCLE, setRefill } from "@medical/core";
import { z } from "zod";

/** Switches the reminder for one product on or off. `cycleDays`: the customer's own number of days, or null for the guess. */
export const PUT = route({ auth: true, body: z.object({ productId: z.number().int().positive(), active: z.boolean(), cycleDays: z.number().int().min(MIN_CYCLE).max(MAX_CYCLE).nullable().optional() }) }, async ({ user, body }) => {
  await setRefill(user!.id, body.productId, body);
  return { ok: true };
});
