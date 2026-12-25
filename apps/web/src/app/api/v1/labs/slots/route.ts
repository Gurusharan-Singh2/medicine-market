import { route } from "@/lib/api";
import { labSlots } from "@medical/core";
import { z } from "zod";

export const GET = route({ body: z.object({ labId: z.coerce.number().int().positive(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }) }, async ({ body }) => ({ slots: await labSlots(body.labId, body.date) }));
