import { route } from "@/lib/api";
import { cancelOrder, notFound } from "@medical/core";
import { db, orders } from "@medical/database";
import { eq } from "drizzle-orm";
import { z } from "zod";

export const POST = route({ auth: true, body: z.object({ reason: z.string().trim().min(3).max(200) }) }, async ({ user, params, body }) => {
  const [o] = await db.select({ id: orders.id, userId: orders.userId }).from(orders).where(eq(orders.code, params.code ?? "")).limit(1);
  if (!o || o.userId !== user!.id) throw notFound();
  await cancelOrder({ id: user!.id, role: user!.role }, o.id, body.reason);
  return { ok: true };
});
