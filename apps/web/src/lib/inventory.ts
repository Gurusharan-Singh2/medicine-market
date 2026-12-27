import "server-only";
import { badRequest } from "@medical/core";
import { inventoryUpdateSchema } from "@medical/validation";
import { db, inventoryAdjustments, inventoryBatches, products, vendorInventory, vendors } from "@medical/database";
import { and, eq } from "drizzle-orm";
import type { z } from "zod";

/** Upsert stock/price for one product (optionally recording a new batch). Stock changes are logged. */
export async function upsertInventory(vid: number, actorId: number, v: z.infer<typeof inventoryUpdateSchema>) {
  const [p] = await db.select({ mrp: products.mrp, restricted: products.restricted }).from(products).innerJoin(vendors, eq(vendors.sectionId, products.sectionId)).where(and(eq(products.id, v.productId), eq(vendors.id, vid))).limit(1);
  if (!p || p.restricted) throw badRequest("Unknown or restricted product, or not from the section of this store");
  if (v.price > Number(p.mrp)) throw badRequest("Selling price cannot exceed MRP");
  if (v.expiry && v.expiry <= new Date().toISOString().slice(0, 10)) throw badRequest("Expired batches cannot be added");
  await db.transaction(async (tx) => {
    const [cur] = await tx.select().from(vendorInventory).where(and(eq(vendorInventory.vendorId, vid), eq(vendorInventory.productId, v.productId))).for("update");
    let invId = cur?.id;
    if (!cur) invId = (await tx.insert(vendorInventory).values({ vendorId: vid, productId: v.productId, price: v.price.toFixed(2), stock: v.stock }))[0].insertId;
    else {
      if (v.stock < cur.reserved) throw badRequest(`${cur.reserved} units are reserved for open orders`);
      await tx.update(vendorInventory).set({ price: v.price.toFixed(2), stock: v.stock }).where(eq(vendorInventory.id, cur.id));
    }
    const delta = v.stock - (cur?.stock ?? 0);
    if (delta !== 0) await tx.insert(inventoryAdjustments).values({ inventoryId: invId!, delta, reason: v.batchNo ? `Stock update (batch ${v.batchNo})` : "Manual stock update", actorId });
    if (v.batchNo && v.expiry && delta > 0) await tx.insert(inventoryBatches).values({ inventoryId: invId!, batchNo: v.batchNo, expiry: v.expiry, qty: delta });
  });
}

