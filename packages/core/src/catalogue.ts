import { brands, categories, compositions, db, inventoryBatches, manufacturers, orderItems, orders, products, vendorInventory, SHOP_SECTION } from "@medical/database";
import { and, asc, desc, eq, inArray, like, or, sql, type SQL } from "drizzle-orm";
import { cached, memoize } from "./redis";
import { isMongoConfigured, mongoListProducts, mongoSuggestMatches } from "./mongo";
import { logger } from "./logger";
import { searchGroups, searchWords } from "./search-terms";

export interface ProductCard {
  id: number;
  slug: string;
  name: string;
  packSize: string;
  form: string;
  mrp: string;
  price: string | null;
  discountPct: number;
  rxRequired: boolean;
  imageUrl: string | null;
  brand: string | null;
  composition: string | null;
  available: boolean;
  categorySlug: string;
}

/** What the customer site sells: medicines on sale. Items of other sections stay out until those have pages of their own. */
export const inShop = and(eq(products.active, true), eq(products.restricted, false), eq(products.sectionId, SHOP_SECTION))!;

export async function listCategories() {
  return cached("categories:v3", 300, () => db.select().from(categories).where(eq(categories.sectionId, SHOP_SECTION)).orderBy(asc(categories.sortOrder), asc(categories.name)));
}

/** Categories to show to customers: those with at least one product on sale, in the category itself or in a sub-category. */
export async function shopCategories() {
  return cached("categories:shop", 60, async () => {
    const [all, used] = await Promise.all([
      listCategories(),
      db.selectDistinct({ id: products.categoryId }).from(products).where(inShop),
    ]);
    const has = new Set(used.map((u) => u.id));
    return all.filter((c) => has.has(c.id) || all.some((s) => s.parentId === c.id && has.has(s.id)));
  });
}

/** Sellable stock = stock - reserved, only counting inventory with at least one unexpired batch. */
const sellable = sql`(${vendorInventory.stock} - ${vendorInventory.reserved})`;
/** Stock of the shop's own stores only. */
const inShopStore = sql`${vendorInventory.vendorId} IN (SELECT v.id FROM vendors v WHERE v.section_id = ${SHOP_SECTION})`;
const hasValidBatch = sql`EXISTS (SELECT 1 FROM ${inventoryBatches} b WHERE b.inventory_id = ${vendorInventory.id} AND b.expiry > CURRENT_DATE AND b.qty > 0)`;

/** Lowest available price per product among the given vendors (or all vendors when none provided). */
export async function availability(productIds: number[], vendorIds?: number[]) {
  const out = new Map<number, { price: string; stock: number }>();
  if (!productIds.length || (vendorIds && !vendorIds.length)) return out;
  const rows = await db
    .select({ productId: vendorInventory.productId, price: sql<string>`MIN(${vendorInventory.price})`, stock: sql<number>`SUM(${sellable})` })
    .from(vendorInventory)
    .where(and(inArray(vendorInventory.productId, productIds), eq(vendorInventory.active, true), sql`${sellable} > 0`, hasValidBatch, inShopStore, vendorIds ? inArray(vendorInventory.vendorId, vendorIds) : undefined))
    .groupBy(vendorInventory.productId);
  for (const r of rows) out.set(r.productId, { price: String(r.price), stock: Number(r.stock) });
  return out;
}

/** The price `availability` would return, as a subquery, so that the database can sort the whole list by discount (no price sorts last). */
function bestPrice(vendorIds?: number[]) {
  if (vendorIds && !vendorIds.length) return sql`NULL`;
  const near = vendorIds ? sql` AND vi.vendor_id IN (${sql.join(vendorIds.map((id) => sql`${id}`), sql`, `)})` : sql``;
  return sql`(SELECT MIN(vi.price) FROM vendor_inventory vi WHERE vi.product_id = products.id AND vi.vendor_id IN (SELECT v.id FROM vendors v WHERE v.section_id = ${SHOP_SECTION}) AND vi.active = 1 AND vi.stock - vi.reserved > 0 AND EXISTS (SELECT 1 FROM inventory_batches b WHERE b.inventory_id = vi.id AND b.expiry > CURRENT_DATE AND b.qty > 0)${near})`;
}

export interface ProductQuery {
  q?: string;
  category?: string;
  /** Brand slugs: products of any of them. */
  brands?: string[];
  manufacturer?: string;
  minPrice?: number;
  maxPrice?: number;
  rx?: "rx" | "otc";
  sort?: "popular" | "price_asc" | "price_desc" | "discount" | "name";
  page?: number;
  pageSize?: number;
  vendorIds?: number[];
  ids?: number[];
}

/** Products in the category or one of its sub-categories (null: there is no such category). For queries that join tables. */
async function inCategory(slug: string) {
  const [cat] = await db.select({ id: categories.id }).from(categories).where(eq(categories.slug, slug)).limit(1);
  if (!cat) return null;
  const children = await db.select({ id: categories.id }).from(categories).where(eq(categories.parentId, cat.id));
  const catIds = [cat.id, ...children.map((c) => c.id)];
  return or(
    inArray(products.categoryId, catIds),
    sql`EXISTS (SELECT 1 FROM product_categories x WHERE x.product_id = ${products.id} AND x.category_id IN (${sql.join(catIds.map((id) => sql`${id}`), sql`, `)}))`,
  );
}

async function listProductsUncached(qy: ProductQuery) {
  const page = Math.max(1, qy.page ?? 1);
  const pageSize = Math.min(48, Math.max(1, qy.pageSize ?? 24));
  const groups = qy.q?.trim() ? searchGroups(qy.q) : [];
  // Searched for something without a single usable word: no results, not the whole shop.
  if (qy.q?.trim() && !groups.length) return { items: [] as ProductCard[], total: 0, page, pageSize };
  if (isMongoConfigured()) {
    try {
      const mres = await mongoListProducts({
        q: qy.q,
        groups,
        category: qy.category,
        brands: qy.brands,
        manufacturer: qy.manufacturer,
        minPrice: qy.minPrice,
        maxPrice: qy.maxPrice,
        rx: qy.rx,
        sort: qy.sort,
        page,
        pageSize,
        ids: qy.ids,
      });
      if (mres) {
        const avail = qy.vendorIds
          ? await availability(
              mres.docs.map((d) => d._id),
              qy.vendorIds,
            )
          : null;
        const items: ProductCard[] = mres.docs.map((d) => {
          if (avail) {
            const a = avail.get(d._id);
            const price = a?.price ?? null;
            return {
              id: d._id,
              slug: d.slug,
              name: d.name,
              packSize: d.packSize,
              form: d.form,
              mrp: d.mrpStr,
              price,
              discountPct: price ? Math.max(0, Math.round((1 - Number(price) / d.mrp) * 100)) : 0,
              rxRequired: d.rxRequired,
              imageUrl: d.imageUrl,
              brand: d.brand,
              composition: d.composition,
              available: !!a,
              categorySlug: d.categorySlug,
            };
          }
          return {
            id: d._id,
            slug: d.slug,
            name: d.name,
            packSize: d.packSize,
            form: d.form,
            mrp: d.mrpStr,
            price: d.bestPriceStr,
            discountPct: d.discountPct,
            rxRequired: d.rxRequired,
            imageUrl: d.imageUrl,
            brand: d.brand,
            composition: d.composition,
            available: d.available,
            categorySlug: d.categorySlug,
          };
        });
        return { items, total: mres.total, page: mres.page, pageSize: mres.pageSize };
      }
    } catch (e) {
      logger.warn({ err: e instanceof Error ? e.message : String(e) }, "[mongo] listProducts failed, falling back to MySQL");
    }
  }
  const conds: (SQL | undefined)[] = [inShop];
  if (qy.ids) conds.push(inArray(products.id, qy.ids.length ? qy.ids : [0]));
  // Every word must match the name, composition, brand, dosage form or category (incl. parent category), or one of its other names the product name.
  for (const [w, ...others] of groups) {
    const term = `%${w}%`;
    conds.push(
      or(
        like(products.name, term),
        like(compositions.name, term),
        like(brands.name, term),
        like(products.form, term),
        sql`(${products.categoryId} IN (SELECT c.id FROM categories c LEFT JOIN categories pc ON pc.id = c.parent_id WHERE c.name LIKE ${term} OR pc.name LIKE ${term}) OR EXISTS (SELECT 1 FROM product_categories x JOIN categories c ON c.id = x.category_id LEFT JOIN categories pc ON pc.id = c.parent_id WHERE x.product_id = ${products.id} AND (c.name LIKE ${term} OR pc.name LIKE ${term})))`,
        ...others.map((o) => sql`CONCAT(' ', ${products.name}, ' ') LIKE ${`% ${o} %`}`),
      ),
    );
  }
  if (qy.category) {
    const inCat = await inCategory(qy.category);
    if (!inCat) return { items: [], total: 0, page, pageSize };
    conds.push(inCat);
  }
  if (qy.brands?.length) conds.push(inArray(brands.slug, qy.brands));
  if (qy.manufacturer) conds.push(eq(manufacturers.name, qy.manufacturer));
  if (qy.rx) conds.push(eq(products.rxRequired, qy.rx === "rx"));
  if (qy.minPrice !== undefined) conds.push(sql`${products.mrp} >= ${qy.minPrice}`);
  if (qy.maxPrice !== undefined) conds.push(sql`${products.mrp} <= ${qy.maxPrice}`);
  const where = and(...conds);
  // Every order ends with the id, so that pages loaded one after another never repeat or skip a product.
  const order =
    qy.sort === "price_asc" ? [asc(products.mrp), asc(products.id)]
    : qy.sort === "price_desc" ? [desc(products.mrp), asc(products.id)]
    : qy.sort === "name" ? [asc(products.name), asc(products.id)]
    : qy.sort === "discount" ? [desc(sql`ROUND((1 - ${bestPrice(qy.vendorIds)} / products.mrp) * 100)`), desc(products.popularity), asc(products.id)]
    : [desc(products.popularity), asc(products.id)];

  const base = db
    .select({
      id: products.id,
      slug: products.slug,
      name: products.name,
      packSize: products.packSize,
      form: products.form,
      mrp: products.mrp,
      rxRequired: products.rxRequired,
      imageUrl: products.imageUrl,
      brand: brands.name,
      composition: compositions.name,
      categorySlug: categories.slug,
    })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .leftJoin(brands, eq(brands.id, products.brandId))
    .leftJoin(manufacturers, eq(manufacturers.id, products.manufacturerId))
    .leftJoin(compositions, eq(compositions.id, products.compositionId))
    .where(where);
  const [rows, [{ total } = { total: 0 }]] = await Promise.all([
    base.orderBy(...order).limit(pageSize).offset((page - 1) * pageSize),
    db
      .select({ total: sql<number>`COUNT(*)` })
      .from(products)
      .innerJoin(categories, eq(categories.id, products.categoryId))
      .leftJoin(brands, eq(brands.id, products.brandId))
      .leftJoin(manufacturers, eq(manufacturers.id, products.manufacturerId))
      .leftJoin(compositions, eq(compositions.id, products.compositionId))
      .where(where),
  ]);
  const avail = await availability(
    rows.map((r) => r.id),
    qy.vendorIds,
  );
  const items: ProductCard[] = rows.map((r) => {
    const a = avail.get(r.id);
    const price = a?.price ?? null;
    return { ...r, price, available: !!a, discountPct: price ? Math.max(0, Math.round((1 - Number(price) / Number(r.mrp)) * 100)) : 0 };
  });
  return { items, total: Number(total), page, pageSize };
}

export interface SearchSuggestion {
  text: string;
  kind: "keyword" | "category" | "product";
  href: string;
  icon?: string;
  form?: string;
}

/** Keyword suggestions for the search page: matching categories, compositions/brands with their dosage forms, then products. */
async function searchSuggestionsUncached(q: string, limit = 7): Promise<SearchSuggestion[]> {
  const words = searchWords(q);
  if (!words.length) return [];
  const term = `%${words[0]}%`;
  const out: SearchSuggestion[] = [];
  const seen = new Set<string>();
  const push = (x: SearchSuggestion) => {
    const k = x.text.toLowerCase();
    if (!seen.has(k) && out.length < limit) {
      seen.add(k);
      out.push(x);
    }
  };
  let mSugg: Awaited<ReturnType<typeof mongoSuggestMatches>> = null;
  if (isMongoConfigured()) {
    try {
      mSugg = await mongoSuggestMatches(words[0]!);
    } catch (e) {
      logger.warn({ err: e instanceof Error ? e.message : String(e) }, "[mongo] suggest failed, falling back to MySQL");
    }
  }
  const [cats, comps, brs, prods] = await Promise.all([
    shopCategories().then((all) => all.filter((c) => c.name.toLowerCase().includes(words[0]!)).slice(0, 3)),
    mSugg
      ? Promise.resolve(mSugg.compositions)
      : db
          .select({ name: compositions.name, form: products.form, n: sql<number>`COUNT(*)` })
          .from(products)
          .innerJoin(compositions, eq(compositions.id, products.compositionId))
          .where(and(inShop, like(compositions.name, term)))
          .groupBy(compositions.name, products.form)
          .orderBy(desc(sql`COUNT(*)`))
          .limit(4),
    mSugg ? Promise.resolve(mSugg.brands.map((name) => ({ name }))) : db.select({ name: brands.name }).from(brands).where(and(like(brands.name, term), sql`EXISTS (SELECT 1 FROM products p WHERE p.brand_id = ${brands.id} AND p.section_id = ${SHOP_SECTION})`)).limit(2),
    listProducts({ q, pageSize: 6, sort: "popular" }),
  ]);
  // Dosage forms present in the matching products ("fever tablet", "fever syrup" …).
  // Only forms that the name confirms: imported products all say "Tablet".
  const named = (p: { name: string; form: string }) => p.name.toLowerCase().includes(p.form.toLowerCase());
  const forms = [...new Set(prods.items.filter(named).map((p) => p.form))].slice(0, 3);
  for (const c of comps) push({ text: `${c.name.split(" + ")[0]} ${c.form.toLowerCase()}`, kind: "keyword", href: `/search?q=${encodeURIComponent(`${c.name.split(" + ")[0]} ${c.form.toLowerCase()}`)}`, form: c.form });
  for (const c of cats) push({ text: c.name, kind: "category", href: `/medicines/category/${c.slug}`, icon: c.icon });
  // Main compositions behind the results ("fever" → "Paracetamol tablet").
  for (const p of prods.items) {
    if (!p.composition || !named(p)) continue;
    const t = `${p.composition.split(/[\s+]/)[0]} ${p.form.toLowerCase()}`;
    if (!t.toLowerCase().includes(words[0]!)) push({ text: t, kind: "keyword", href: `/search?q=${encodeURIComponent(t)}`, form: p.form });
    if (out.length >= 3) break;
  }
  for (const f of forms) if (!q.toLowerCase().includes(f.toLowerCase())) push({ text: `${q.trim()} ${f.toLowerCase()}`, kind: "keyword", href: `/search?q=${encodeURIComponent(`${q.trim()} ${f.toLowerCase()}`)}`, form: f });
  for (const b of brs) push({ text: b.name, kind: "keyword", href: `/search?q=${encodeURIComponent(b.name)}` });
  for (const p of prods.items.slice(0, 3)) push({ text: p.name, kind: "product", href: `/medicine/${p.slug}`, form: p.form });
  return out;
}

export async function autocomplete(q: string, limit = 8) {
  if (q.trim().length < 2) return [];
  const term = `%${q.trim().replace(/[%_]/g, "")}%`;
  const rows = await db
    .select({ slug: products.slug, name: products.name, packSize: products.packSize, composition: compositions.name, rxRequired: products.rxRequired })
    .from(products)
    .leftJoin(compositions, eq(compositions.id, products.compositionId))
    .where(and(inShop, or(like(products.name, term), like(compositions.name, term))))
    .orderBy(desc(products.popularity))
    .limit(limit);
  return rows;
}

async function getProductBySlugUncached(slug: string) {
  const [p] = await db
    .select({
      product: products,
      category: { name: categories.name, slug: categories.slug },
      brand: brands.name,
      manufacturer: manufacturers.name,
      composition: compositions.name,
      compositionId: compositions.id,
      brandSlug: brands.slug,
    })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .leftJoin(brands, eq(brands.id, products.brandId))
    .leftJoin(manufacturers, eq(manufacturers.id, products.manufacturerId))
    .leftJoin(compositions, eq(compositions.id, products.compositionId))
    .where(and(eq(products.slug, slug), eq(products.active, true), eq(products.sectionId, SHOP_SECTION)))
    .limit(1);
  return p ?? null;
}

/** Products with the same composition (shown as information only — never auto-substituted for Rx items). */
/** Other brands of the same medicine as cards; those that can be bought nearby come first. */
async function sameCompositionUncached(compositionId: number, excludeId: number, vendorIds?: number[]): Promise<ProductCard[]> {
  const rows = await db
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.compositionId, compositionId), sql`${products.id} <> ${excludeId}`, inShop))
    .orderBy(desc(products.popularity), asc(products.id))
    .limit(12);
  if (!rows.length) return [];
  const { items } = await listProducts({ ids: rows.map((r) => r.id), vendorIds, pageSize: 12 });
  return [...items.filter((i) => i.available), ...items.filter((i) => !i.available)];
}

async function nearestBatchInfoUncached(productId: number, vendorIds?: number[]) {
  const rows = await db
    .select({ batchNo: inventoryBatches.batchNo, expiry: inventoryBatches.expiry })
    .from(inventoryBatches)
    .innerJoin(vendorInventory, eq(vendorInventory.id, inventoryBatches.inventoryId))
    .where(and(eq(vendorInventory.productId, productId), sql`${inventoryBatches.expiry} > CURRENT_DATE`, inShopStore, vendorIds?.length ? inArray(vendorInventory.vendorId, vendorIds) : undefined))
    .orderBy(asc(inventoryBatches.expiry))
    .limit(1);
  return rows[0] ?? null;
}

/** Brands with products on sale (in the category, when given), and how many products each has. */
export async function shopBrands(category?: string) {
  return cached(`brands:shop:${category ?? ""}`, 300, async () => {
    const inCat = category ? await inCategory(category) : undefined;
    if (inCat === null) return [];
    const rows = await db
      .select({ slug: brands.slug, name: brands.name, count: sql<number>`COUNT(*)` })
      .from(products)
      .innerJoin(brands, eq(brands.id, products.brandId))
      .where(and(inShop, inCat))
      .groupBy(brands.id, brands.slug, brands.name)
      .orderBy(asc(brands.name));
    return rows.map((r) => ({ ...r, count: Number(r.count) }));
  });
}
export async function listManufacturers() {
  return cached("manufacturers:v2", 300, () => db.select().from(manufacturers).where(sql`EXISTS (SELECT 1 FROM products p WHERE p.manufacturer_id = ${manufacturers.id} AND p.section_id = ${SHOP_SECTION})`).orderBy(asc(manufacturers.name)));
}

/* ------------------------------------------------------------------ cross-selling */

/** Complementary categories used when there isn't enough order history (e.g. fever → thermometers, first aid). */
const COMPLEMENTS: Record<string, string[]> = {
  "pain-fever": ["healthcare-devices", "first-aid", "vitamins-supplements"],
  "cold-cough": ["vitamins-supplements", "ayurveda", "healthcare-devices"],
  "diabetes-care": ["healthcare-devices", "fitness-nutrition", "elderly-care"],
  "heart-care": ["healthcare-devices", "vitamins-supplements", "fitness-nutrition"],
  antibiotics: ["stomach-digestion", "vitamins-supplements"],
  "stomach-digestion": ["vitamins-supplements", "ayurveda"],
  "vitamins-supplements": ["fitness-nutrition", "ayurveda"],
  "personal-care": ["skin-care", "oral-care"],
  "skin-care": ["personal-care", "vitamins-supplements"],
  "baby-mother-care": ["personal-care", "first-aid"],
  ayurveda: ["vitamins-supplements", "stomach-digestion"],
  "healthcare-devices": ["diabetes-care", "first-aid"],
  "first-aid": ["pain-fever", "healthcare-devices"],
  "eye-ear-care": ["personal-care", "allergy"],
  "oral-care": ["personal-care"],
  allergy: ["cold-cough", "eye-ear-care"],
  "thyroid-care": ["vitamins-supplements", "healthcare-devices"],
  "womens-health": ["intimate-hygiene", "vitamins-supplements", "personal-care"],
  "elderly-care": ["healthcare-devices", "vitamins-supplements"],
  "fitness-nutrition": ["vitamins-supplements"],
  "sexual-wellness": ["womens-health", "personal-care"],
  condoms: ["lubricants-gels", "intimate-hygiene"],
  "lubricants-gels": ["condoms", "intimate-hygiene"],
  "pregnancy-ovulation-tests": ["womens-health", "vitamins-supplements"],
  "intimate-hygiene": ["womens-health", "personal-care"],
};

export interface CrossSellRow {
  key: string;
  title: string;
  href?: string;
  items: ProductCard[];
}

/**
 * Cross-selling rows for a product page: similar products, frequently bought together (order co-occurrence,
 * falling back to complementary categories), more from the brand, and picks from related categories.
 * Information only — prescription medicines are never substituted automatically.
 */
async function crossSellUncached(p: { id: number; categoryId: number; brandId: number | null }, vendorIds?: number[]): Promise<CrossSellRow[]> {
  const [cat] = await db.select({ slug: categories.slug, name: categories.name, parentId: categories.parentId }).from(categories).where(eq(categories.id, p.categoryId)).limit(1);
  if (!cat) return [];
  const [brand] = p.brandId ? await db.select({ slug: brands.slug, name: brands.name }).from(brands).where(eq(brands.id, p.brandId)).limit(1) : [];
  const not = (items: ProductCard[], ex: Set<number>) => items.filter((i) => !ex.has(i.id));
  const used = new Set<number>([p.id]);
  const rows: CrossSellRow[] = [];

  const similar = not((await listProducts({ category: cat.slug, vendorIds, pageSize: 14 })).items, used).slice(0, 12);
  similar.forEach((i) => used.add(i.id));
  if (similar.length) rows.push({ key: "similar", title: "Similar products", href: `/medicines/category/${cat.slug}`, items: similar });

  const co = (await db.execute(sql`SELECT oi2.product_id AS id, COUNT(*) AS n FROM order_items oi1 JOIN order_items oi2 ON oi2.order_id = oi1.order_id AND oi2.product_id <> oi1.product_id WHERE oi1.product_id = ${p.id} GROUP BY oi2.product_id ORDER BY n DESC LIMIT 12`)) as unknown as [{ id: number }[]];
  let together = co[0]?.length ? not((await listProducts({ ids: co[0].map((r) => Number(r.id)), vendorIds, pageSize: 12 })).items, used) : [];
  const comps = COMPLEMENTS[cat.slug] ?? [];
  if (together.length < 4 && comps[0]) together = [...together, ...not((await listProducts({ category: comps[0], vendorIds, pageSize: 10 })).items, used)].slice(0, 12);
  together.forEach((i) => used.add(i.id));
  if (together.length) rows.push({ key: "together", title: "Frequently bought together", items: together });

  if (brand) {
    const more = not((await listProducts({ brands: [brand.slug], vendorIds, pageSize: 14 })).items, used).slice(0, 12);
    more.forEach((i) => used.add(i.id));
    if (more.length >= 3) rows.push({ key: "brand", title: `More from ${brand.name}`, items: more });
  }

  for (const c of comps.slice(1, 3)) {
    const [cc] = await db.select({ name: categories.name }).from(categories).where(eq(categories.slug, c)).limit(1);
    if (!cc) continue;
    const items = not((await listProducts({ category: c, vendorIds, pageSize: 12 })).items, used);
    items.forEach((i) => used.add(i.id));
    if (items.length) rows.push({ key: `cat-${c}`, title: `You may also need: ${cc.name}`, href: `/medicines/category/${c}`, items });
  }
  return rows;
}

/**
 * "You might also like" in the cart: what others bought with these items, then products of categories that go with them,
 * then popular ones. Leaves out items in the cart, and medicines that need a prescription.
 */
export async function cartSuggestions(ids: number[], vendorIds?: number[], limit = 10): Promise<ProductCard[]> {
  if (!ids.length) return [];
  const out = new Map<number, ProductCard>();
  const add = (items: ProductCard[]) => {
    for (const p of items) if (out.size < limit && p.available && !p.rxRequired && !ids.includes(p.id)) out.set(p.id, p);
  };
  const [rows] = (await db.execute(sql`SELECT oi2.product_id AS id, COUNT(*) AS n FROM order_items oi1 JOIN order_items oi2 ON oi2.order_id = oi1.order_id AND oi2.product_id <> oi1.product_id WHERE oi1.product_id IN (${sql.join(ids.map((i) => sql`${i}`), sql`, `)}) GROUP BY oi2.product_id ORDER BY n DESC LIMIT 20`)) as unknown as [{ id: number }[]];
  if (rows.length) {
    const found = new Map((await listProducts({ ids: rows.map((r) => Number(r.id)), vendorIds, pageSize: 20 })).items.map((p) => [p.id, p]));
    add(rows.flatMap((r) => found.get(Number(r.id)) ?? []));
  }
  if (out.size < limit) {
    const cats = await db.selectDistinct({ slug: categories.slug }).from(products).innerJoin(categories, eq(categories.id, products.categoryId)).where(inArray(products.id, ids));
    const matching = [...new Set(cats.flatMap((c) => COMPLEMENTS[c.slug] ?? []))].slice(0, 4);
    // One of each category in turn, so that the row is mixed.
    const lists = await Promise.all(matching.map(async (category) => (await listProducts({ category, vendorIds, pageSize: 6 })).items));
    for (let i = 0; i < 6; i++) add(lists.flatMap((l) => l[i] ?? []));
  }
  if (out.size < limit) add((await listProducts({ vendorIds, sort: "popular", pageSize: 30 })).items);
  return [...out.values()];
}

/** Top-level categories (for home & category switcher) and the children of a parent. */
/** `top` and `childrenOf` leave out categories without products; `all` has every category, so that an old link still opens. */
export async function categoryTree() {
  const [all, shown] = await Promise.all([listCategories(), shopCategories()]);
  return { all, top: shown.filter((c) => !c.parentId), childrenOf: (id: number) => shown.filter((c) => c.parentId === id) };
}

/** Units sold per product in the last `hours` (non-cancelled orders) — real data only, for "bought recently" badges. */
export async function recentPurchaseCounts(ids: number[], hours = 24): Promise<Map<number, number>> {
  if (!ids.length) return new Map();
  return new Map(await cached(`bought:${hours}:${[...ids].sort((a, b) => a - b).join(",")}`, 120, () => recentPurchaseEntries(ids, hours)));
}

async function recentPurchaseEntries(ids: number[], hours: number): Promise<[number, number][]> {
  const since = new Date(Date.now() - hours * 3600_000);
  const rows = await db
    .select({ productId: orderItems.productId, n: sql<number>`SUM(${orderItems.qty})` })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(and(inArray(orderItems.productId, ids), sql`${orders.createdAt} >= ${since}`, sql`${orders.status} <> 'cancelled'`))
    .groupBy(orderItems.productId);
  return rows.map((r) => [r.productId, Number(r.n)] as [number, number]);
}

/** "999+", "500+", "100+", "50+", "10+" or the exact count below 10. */
export function boughtLabel(n: number): string | null {
  if (!n) return null;
  for (const b of [999, 500, 100, 50, 10]) if (n >= b) return `${b}+`;
  return String(n);
}

/** Best sellers by units sold in the last `days` days (non-cancelled orders), most sold first. */
async function topSellingIdsUncached(limit = 12, days = 30): Promise<number[]> {
  const since = new Date(Date.now() - days * 86400_000);
  const rows = await db
    .select({ productId: orderItems.productId, n: sql<number>`SUM(${orderItems.qty})` })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .innerJoin(products, eq(products.id, orderItems.productId))
    .where(and(sql`${orders.createdAt} >= ${since}`, sql`${orders.status} <> 'cancelled'`, inShop))
    .groupBy(orderItems.productId)
    .orderBy(desc(sql`SUM(${orderItems.qty})`))
    .limit(limit);
  return rows.map((r) => r.productId);
}

/** Cached for 60s (memory + Redis). */
export const listProducts = memoize("lp:v2", 60, listProductsUncached);

/** Cached for 300s (memory + Redis). */
export const getProductBySlug = memoize("pdp", 300, getProductBySlugUncached);

/** Cached for 600s (memory + Redis). */
export const sameComposition = memoize("samecomp:v2", 600, sameCompositionUncached);

/** Cached for 120s (memory + Redis). */
export const nearestBatchInfo = memoize("batch", 120, nearestBatchInfoUncached);

/** Cached for 300s (memory + Redis). */
export const crossSell = memoize("xsell", 300, crossSellUncached);

/** Cached for 600s (memory + Redis). */
export const topSellingIds = memoize("topsell", 600, topSellingIdsUncached);

/** Cached for 300s (memory + Redis). */
export const searchSuggestions = memoize("sugg:v2", 300, searchSuggestionsUncached);
