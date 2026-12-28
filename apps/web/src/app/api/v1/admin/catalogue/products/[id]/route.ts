import { route } from "@/lib/api";
import { upsertBrand, upsertComposition, upsertManufacturer } from "@/lib/catalogue-names";
import { FORMS } from "@/lib/product-details";
import { audit, badRequest, conflict, notFound, productsChanged } from "@medical/core";
import { brands, categories, compositions, db, inventoryAdjustments, inventoryBatches, manufacturers, products, vendorInventory, vendors } from "@medical/database";
import { imagePath, productEditSchema } from "@medical/validation";
import { and, asc, eq, inArray, sql } from "drizzle-orm";

const inr = (v: string | number) => `₹${Number(v)}`;

/** Everything the edit form shows. */
export const GET = route({ roles: ["admin"], permission: "catalog.manage" }, async ({ params }) => {
  const [row] = await db
    .select({ p: products, brand: brands.name, manufacturer: manufacturers.name, composition: compositions.name })
    .from(products)
    .leftJoin(brands, eq(brands.id, products.brandId))
    .leftJoin(manufacturers, eq(manufacturers.id, products.manufacturerId))
    .leftJoin(compositions, eq(compositions.id, products.compositionId))
    .where(eq(products.id, Number(params.id) || 0))
    .limit(1);
  if (!row) throw notFound("Product not found");
  const { p } = row;
  const cats = await db.select({ id: categories.id, name: categories.name, parentId: categories.parentId }).from(categories).where(eq(categories.sectionId, p.sectionId)).orderBy(asc(categories.sortOrder), asc(categories.name));
  const stores = await db
    .select({
      inventoryId: vendorInventory.id, name: vendors.businessName, price: vendorInventory.price, stock: vendorInventory.stock, reserved: vendorInventory.reserved,
      batch: sql<number>`EXISTS (SELECT 1 FROM ${inventoryBatches} b WHERE b.inventory_id = ${vendorInventory.id} AND b.expiry > CURRENT_DATE AND b.qty > 0)`,
    })
    .from(vendorInventory)
    .innerJoin(vendors, eq(vendors.id, vendorInventory.vendorId))
    .where(eq(vendorInventory.productId, p.id))
    .orderBy(asc(vendors.businessName));
  const form = {
    name: p.name, categoryId: p.categoryId, brand: row.brand ?? "", manufacturer: row.manufacturer ?? "", composition: row.composition ?? "", form: p.form, strength: p.strength ?? "", packSize: p.packSize,
    mrp: p.mrp, gstPct: p.gstPct, rxRequired: p.rxRequired, isDemo: p.isDemo, description: p.description ?? "", storage: p.storage ?? "", imageUrl: p.imageUrl ?? "",
  };
  return { form, slug: p.slug, categories: cats, forms: FORMS.map(([f]) => f), stores: stores.map((s) => ({ ...s, batch: Boolean(Number(s.batch)) })) };
});

/** Saves the product and the prices of its stores together: all of it, or nothing. The web address stays the same. */
export const PUT = route({ roles: ["admin"], permission: "catalog.manage", body: productEditSchema }, async ({ params, body, user, ip }) => {
  const [p] = await db.select().from(products).where(eq(products.id, Number(params.id) || 0)).limit(1);
  if (!p) throw notFound("Product not found");
  const [cat] = await db.select({ id: categories.id }).from(categories).where(and(eq(categories.id, body.categoryId), eq(categories.sectionId, p.sectionId))).limit(1);
  if (!cat) throw badRequest("Choose a category of this section");
  if (body.imageUrl !== (p.imageUrl ?? "") && !imagePath.safeParse(body.imageUrl).success) throw badRequest("Upload a picture");
  const { stores, brand, manufacturer, composition, strength, description, storage, imageUrl, mrp, gstPct, ...plain } = body;
  const set = {
    ...plain,
    mrp: mrp.toFixed(2), gstPct: gstPct.toFixed(2),
    brandId: await upsertBrand(brand), manufacturerId: await upsertManufacturer(manufacturer), compositionId: composition ? await upsertComposition(composition) : null,
    strength: strength || null, description: description || null, storage: storage || null, imageUrl: imageUrl || null,
  };
  await db.transaction(async (tx) => {
    const rows = await tx.select().from(vendorInventory).where(eq(vendorInventory.productId, p.id)).orderBy(asc(vendorInventory.id)).for("update");
    const names = new Map(rows.length ? (await tx.select({ id: vendors.id, name: vendors.businessName }).from(vendors).where(inArray(vendors.id, rows.map((r) => r.vendorId)))).map((v) => [v.id, v.name]) : []);
    for (const inv of rows) {
      const store = names.get(inv.vendorId) ?? "A store";
      const s = stores.find((x) => x.inventoryId === inv.id);
      const price = s?.price ?? Number(inv.price);
      if (price > mrp) throw badRequest(`${store} sells it for ${inr(price)}, which is more than the MRP of ${inr(mrp)}`);
      if (!s) continue;
      const stock = s.stock ? s.stock.to : inv.stock;
      if (s.stock && s.stock.from !== inv.stock) throw conflict(`The stock of ${store} has changed to ${inv.stock} meanwhile. Open the product again`);
      if (stock < inv.reserved) throw badRequest(`${inv.reserved} units at ${store} are reserved for open orders`);
      if (price.toFixed(2) === inv.price && stock === inv.stock) continue;
      await tx.update(vendorInventory).set({ price: price.toFixed(2), stock }).where(eq(vendorInventory.id, inv.id));
      if (stock !== inv.stock) await tx.insert(inventoryAdjustments).values({ inventoryId: inv.id, delta: stock - inv.stock, reason: "Changed by admin", actorId: user!.id });
    }
    await tx.update(products).set(set).where(eq(products.id, p.id));
  });
  const changed = (Object.keys(set) as (keyof typeof set)[]).filter((k) => set[k] !== p[k]);
  await audit({ id: user!.id, role: user!.role }, "catalogue.product_edited", "product", p.id, { changed, mrp: [p.mrp, set.mrp], stores }, ip);
  return { ok: true, listed: await productsChanged([p.id]) };
});
