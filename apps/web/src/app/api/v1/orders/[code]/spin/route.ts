import { route } from "@/lib/api";
import { notFound, spinWheel } from "@medical/core";
import { db, orders } from "@medical/database";
import { and, eq } from "drizzle-orm";

/** Spins the wheel of the customer's own order. The server picks the gift; spinning again returns the same one. */
export const POST = route({ auth: true }, async ({ user, params }) => {
  const [o] = await db.select().from(orders).where(and(eq(orders.code, params.code ?? ""), eq(orders.userId, user!.id))).limit(1);
  if (!o) throw notFound();
  return spinWheel(o);
});
