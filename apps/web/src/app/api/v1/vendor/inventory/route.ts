import { route } from "@/lib/api";
import { audit, forbidden } from "@medical/core";
import { upsertInventory } from "@/lib/inventory";
import { inventoryUpdateSchema } from "@medical/validation";
import { db, inventoryBatches, products, vendorInventory, vendors } from "@medical/database";
import { and, eq, like, sql } from "drizzle-orm";

async function vendorId(userId: number) {
  const [v] = await db.select({ id: vendors.id }).from(vendors).where(eq(vendors.userId, userId)).limit(1);
  if (!v) throw forbidden();
  return v.id;
}

export const GET = route({ roles: ["vendor"] }, async ({ user, req }) => {
  const vid = await vendorId(user!.id);
  const q = new URL(req.url).searchParams.get("q") ?? "";
  const rows = await db
    .select({ productId: products.id, name: products.name, packSize: products.packSize, mrp: products.mrp, rx: products.rxRequired, invId: vendorInventory.id, price: vendorInventory.price, stock: vendorInventory.stock, reserved: vendorInventory.reserved, active: vendorInventory.active, nextExpiry: sql<string | null>`(SELECT MIN(b.expiry) FROM ${inventoryBatches} b WHERE b.inventory_id = ${vendorInventory.id} AND b.qty > 0)` })
    .from(products)
    .leftJoin(vendorInventory, and(eq(vendorInventory.productId, products.id), eq(vendorInventory.vendorId, vid)))
    .where(and(eq(products.restricted, false), q ? like(products.name, `%${q.replace(/[%_]/g, "")}%`) : undefined))
    .orderBy(products.name)
    .limit(100);
  return { items: rows };
});

export const PUT = route({ roles: ["vendor"], body: inventoryUpdateSchema }, async ({ user, body }) => {
  const vid = await vendorId(user!.id);
  await upsertInventory(vid, user!.id, body);
  await audit({ id: user!.id, role: "vendor" }, "inventory.update", "product", body.productId, { price: body.price, stock: body.stock });
  return { ok: true };
});
