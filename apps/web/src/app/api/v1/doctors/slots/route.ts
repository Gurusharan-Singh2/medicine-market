import { route } from "@/lib/api";
import { doctorSlots } from "@medical/core";
import { z } from "zod";
export const GET = route({ body: z.object({ doctorId: z.coerce.number().int().positive(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }) }, async ({ body }) => ({ slots: await doctorSlots(body.doctorId, body.date) }));
