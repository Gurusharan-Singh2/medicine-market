import { route } from "@/lib/api";
import { audit, forbidden } from "@medical/core";
import { db, products, vendorInventory, vendors } from "@medical/database";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";

/** Sets every price to (MRP × (100 − discount%)), capped at MRP. */
export const POST = route({ roles: ["vendor"], body: z.object({ discountPct: z.coerce.number().min(0).max(50) }) }, async ({ user, body }) => {
  const [v] = await db.select({ id: vendors.id }).from(vendors).where(eq(vendors.userId, user!.id)).limit(1);
  if (!v) throw forbidden();
  await db.execute(sql`UPDATE ${vendorInventory} vi JOIN ${products} p ON p.id = vi.product_id SET vi.price = ROUND(p.mrp * ${(100 - body.discountPct) / 100}, 2) WHERE vi.vendor_id = ${v.id}`);
  await audit({ id: user!.id, role: "vendor" }, "inventory.bulk_price", "vendor", v.id, body);
  return { ok: true };
});
