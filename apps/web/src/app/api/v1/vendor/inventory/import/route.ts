import { route } from "@/lib/api";
import { audit, badRequest, forbidden } from "@medical/core";
import { inventoryUpdateSchema } from "@medical/validation";
import { db, products, vendors } from "@medical/database";
import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { upsertInventory } from "@/lib/inventory";

/**
 * CSV import: header `slug,price,stock,batch_no,expiry` (Excel → "Save as CSV").
 * Each row is validated independently; errors are reported per line.
 */
export const POST = route({ roles: ["vendor"], body: z.object({ csv: z.string().max(500_000) }) }, async ({ user, body }) => {
  const [v] = await db.select({ id: vendors.id }).from(vendors).where(eq(vendors.userId, user!.id)).limit(1);
  if (!v) throw forbidden();
  const lines = body.csv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const header = lines.shift()?.toLowerCase().split(",").map((h) => h.trim()) ?? [];
  if (!header.includes("slug") || !header.includes("price") || !header.includes("stock")) throw badRequest("CSV must have columns: slug, price, stock (optional: batch_no, expiry)");
  const rows = lines.slice(0, 2000).map((l) => Object.fromEntries(l.split(",").map((c, i) => [header[i], c.trim()])));
  const slugs = rows.map((r) => r.slug).filter(Boolean) as string[];
  const pm = new Map((slugs.length ? await db.select({ id: products.id, slug: products.slug }).from(products).where(inArray(products.slug, slugs)) : []).map((p) => [p.slug, p.id]));
  let ok = 0;
  const errors: string[] = [];
  for (const [i, r] of rows.entries()) {
    try {
      const productId = pm.get(r.slug ?? "");
      if (!productId) throw new Error(`unknown product "${r.slug}"`);
      const parsed = inventoryUpdateSchema.parse({ productId, price: r.price, stock: r.stock, batchNo: r.batch_no || undefined, expiry: r.expiry || undefined });
      await upsertInventory(v.id, user!.id, parsed);
      ok++;
    } catch (e) {
      errors.push(`Line ${i + 2}: ${(e as Error).message.split("\n")[0]}`);
    }
  }
  await audit({ id: user!.id, role: "vendor" }, "inventory.import", "vendor", v.id, { ok, errors: errors.length });
  return { imported: ok, errors: errors.slice(0, 50) };
});
