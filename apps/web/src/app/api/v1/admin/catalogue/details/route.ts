import { route } from "@/lib/api";
import { toCsv } from "@/lib/csv";
import { FORMS, suggest } from "@/lib/product-details";
import { audit, productsChanged } from "@medical/core";
import { brands, categories, compositions, db, products, vendorInventory } from "@medical/database";
import { and, asc, eq, gt } from "drizzle-orm";
import { z } from "zod";

export const maxDuration = 60;

const HEAD = ["id", "name", "brand", "category", "form", "pack_size", "composition", "mrp", "rx_required", "to_check"];

/** The items of a section as a file to correct: what is missing, with suggestions taken from the names. */
export const GET = route({ roles: ["admin"], permission: "catalog.manage" }, async ({ req }) => {
  const section = Number(new URL(req.url).searchParams.get("section")) || 1;
  const rows = await db
    .select({ id: products.id, name: products.name, form: products.form, packSize: products.packSize, mrp: products.mrp, rx: products.rxRequired, verified: products.verified, brand: brands.name, category: categories.name, composition: compositions.name })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .leftJoin(brands, eq(brands.id, products.brandId))
    .leftJoin(compositions, eq(compositions.id, products.compositionId))
    .where(eq(products.sectionId, section))
    .orderBy(asc(categories.name), asc(products.name));
  return {
    count: rows.length,
    csv: toCsv([HEAD, ...rows.map((p) => {
      const s = suggest(p);
      return [String(p.id), p.name, p.brand ?? "", p.category, s.form, s.packSize, p.composition ?? "", p.mrp, p.rx ? "yes" : "no", s.check];
    })]),
  };
});

/** toCsv marks cells that start with = + - @ with an apostrophe. */
const cell = (max: number) => z.string().max(max * 4).transform((v) => v.trim().replace(/^'(?=[=+\-@])/, "").slice(0, max)).optional().default("");
const row = z.object({ id: z.coerce.number().int().positive(), name: cell(180), form: cell(40), pack_size: cell(60), composition: cell(160), mrp: cell(20), rx_required: cell(10) });

/** Corrects existing items. An empty cell leaves the item as it is; stores keep their prices and stock. */
export const POST = route({ roles: ["admin"], permission: "catalog.manage", body: z.object({ rows: z.array(z.record(z.string().max(60), z.string().max(4000))).min(1).max(100) }) }, async ({ body, user, ip }) => {
  const changedIds: number[] = [];
  let changed = 0;
  let same = 0;
  const errors: { row: number; message: string }[] = [];
  const known = new Map(FORMS.map(([f]) => [f.toLowerCase(), f]));
  for (const [i, raw] of body.rows.entries()) {
    try {
      const parsed = row.safeParse(raw);
      if (!parsed.success) throw new Error("the id is missing or not a number");
      const r = parsed.data;
      const [p] = await db.select().from(products).where(eq(products.id, r.id)).limit(1);
      if (!p) throw new Error(`there is no item with id ${r.id}`);
      const set: Partial<typeof products.$inferInsert> = {};
      if (r.name && r.name !== p.name) set.name = r.name;
      if (r.form) set.form = known.get(r.form.toLowerCase()) ?? r.form;
      if (r.pack_size) set.packSize = r.pack_size;
      if (r.mrp) {
        const mrp = Number(r.mrp.replace(/[₹,\s]/g, ""));
        if (!(mrp > 0)) throw new Error(`the MRP "${r.mrp}" is not a price`);
        const [above] = await db.select({ id: vendorInventory.id }).from(vendorInventory).where(and(eq(vendorInventory.productId, p.id), gt(vendorInventory.price, mrp.toFixed(2)))).limit(1);
        if (above) throw new Error("a store sells this item for more than the new MRP");
        set.mrp = mrp.toFixed(2);
      }
      if (r.rx_required) {
        const rx = /^(yes|y|true|1|rx)$/i.test(r.rx_required);
        if (!rx && !/^(no|n|false|0|otc)$/i.test(r.rx_required)) throw new Error('rx_required must be "yes" or "no"');
        set.rxRequired = rx;
      }
      if (r.composition) {
        await db.insert(compositions).values({ name: r.composition }).onDuplicateKeyUpdate({ set: { name: r.composition } });
        const [c] = await db.select({ id: compositions.id }).from(compositions).where(eq(compositions.name, r.composition)).limit(1);
        set.compositionId = c!.id;
      }
      const differs = (Object.keys(set) as (keyof typeof set)[]).some((k) => set[k] !== p[k as keyof typeof p]);
      if (!differs) {
        same++;
        continue;
      }
      await db.update(products).set(set).where(eq(products.id, p.id));
      changed++;
      changedIds.push(p.id);
    } catch (e) {
      const m = (e as Error).message;
      errors.push({ row: i, message: m.length < 160 && !m.startsWith("Failed query") ? m : "could not be saved" });
    }
  }
  if (changed) {
    await productsChanged(changedIds);
    await audit({ id: user!.id, role: user!.role }, "catalogue.corrected", "product", 0, { changed }, ip);
  }
  return { changed, same, errors };
});
