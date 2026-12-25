import { route } from "@/lib/api";
import { refillToCart } from "@medical/core";
import { z } from "zod";

export const POST = route({ auth: true, body: z.object({ productIds: z.array(z.number().int().positive()).min(1).max(30) }) }, async ({ user, body }) => refillToCart(user!.id, body.productIds));
