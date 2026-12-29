import {
  brands,
  categories,
  compositions,
  db,
  inventoryBatches,
  manufacturers,
  productCategories,
  products,
  vendorInventory,
  SHOP_SECTION,
} from "@medical/database";
import { and, eq, inArray, sql } from "drizzle-orm";
import { MongoClient, type Collection, type Db, type Filter, type Sort } from "mongodb";
import { logger } from "./logger";
import { invalidate } from "./redis";

export interface MongoProductDoc {
  _id: number;
  slug: string;
  name: string;
  packSize: string;
  form: string;
  mrp: number;
  mrpStr: string;
  rxRequired: boolean;
  restricted: boolean;
  active: boolean;
  popularity: number;
  imageUrl: string | null;
  brand: string | null;
  brandSlug: string | null;
  manufacturer: string | null;
  composition: string | null;
  categoryId: number;
  categorySlug: string;
  categoryName: string;
  categorySlugs: string[];
  categoryNames: string[];
  sectionId: number;
  sectionSlug: string;
  bestPrice: number | null;
  bestPriceStr: string | null;
  discountPct: number;
  available: boolean;
  searchText: string;
  syncedAt: Date;
}

export interface MongoListQuery {
  q?: string;
  /** Words that must all match, each with its other names (see searchGroups). */
  groups?: string[][];
  category?: string;
  brands?: string[];
  manufacturer?: string;
  minPrice?: number;
  maxPrice?: number;
  rx?: "rx" | "otc";
  sort?: "popular" | "price_asc" | "price_desc" | "discount" | "name";
  page?: number;
  pageSize?: number;
  ids?: number[];
}

const g = globalThis as unknown as {
  __medicalMongoClient?: MongoClient;
  __medicalMongoPromise?: Promise<Db | null>;
  __medicalMongoIndexesReady?: boolean;
  __medicalMongoWarned?: boolean;
};

const COLLECTION = "products";
const SEARCH_INDEX_NAME = "products_search";

const SEARCH_INDEX_DEFINITION = {
  mappings: {
    dynamic: false,
    fields: {
      name: [
        { type: "string", analyzer: "lucene.standard" },
        { type: "autocomplete", tokenization: "edgeGram", minGrams: 2, maxGrams: 15, foldDiacritics: true },
      ],
      composition: [
        { type: "string", analyzer: "lucene.standard" },
        { type: "autocomplete", tokenization: "edgeGram", minGrams: 2, maxGrams: 15, foldDiacritics: true },
      ],
      brand: [
        { type: "string", analyzer: "lucene.standard" },
        { type: "autocomplete", tokenization: "edgeGram", minGrams: 2, maxGrams: 15, foldDiacritics: true },
      ],
      categoryNames: { type: "string", analyzer: "lucene.standard" },
      form: { type: "string", analyzer: "lucene.standard" },
      active: { type: "boolean" },
      restricted: { type: "boolean" },
      rxRequired: { type: "boolean" },
      categorySlugs: { type: "token" },
      brandSlug: { type: "token" },
      manufacturer: { type: "token" },
      mrp: { type: "number" },
    },
  },
};

export function isMongoConfigured(): boolean {
  return Boolean(process.env.MONGODB_URI?.trim());
}

/** Shared MongoDB Db handle. Returns null when MONGODB_URI is unset or unreachable. */
export async function getMongoDb(): Promise<Db | null> {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) return null;

  if (!g.__medicalMongoPromise) {
    const dbName = process.env.MONGODB_DB?.trim() || "medical";
    g.__medicalMongoPromise = (async () => {
      try {
        const client = new MongoClient(uri, {
          family: 4,
          maxPoolSize: 5,
          minPoolSize: 0,
          serverSelectionTimeoutMS: 10000,
          connectTimeoutMS: 10000,
        });
        await client.connect();
        g.__medicalMongoClient = client;
        g.__medicalMongoWarned = false;
        return client.db(dbName);
      } catch (e) {
        g.__medicalMongoPromise = undefined;
        if (!g.__medicalMongoWarned) {
          logger.warn({ err: e instanceof Error ? e.message : String(e) }, "[mongo] unavailable, falling back to MySQL");
          g.__medicalMongoWarned = true;
        }
        return null;
      }
    })();
  }
  return g.__medicalMongoPromise;
}

async function productsCollection(mdb: Db): Promise<Collection<MongoProductDoc>> {
  return mdb.collection<MongoProductDoc>(COLLECTION);
}

async function ensureProductIndexes(col: Collection<MongoProductDoc>): Promise<void> {
  if (g.__medicalMongoIndexesReady) return;
  await Promise.all([
    col.createIndex({ slug: 1 }, { unique: true, name: "slug_uq" }),
    col.createIndex({ active: 1, restricted: 1, popularity: -1, _id: 1 }, { name: "active_pop_idx" }),
    col.createIndex({ active: 1, restricted: 1, sectionId: 1, popularity: -1, _id: 1 }, { name: "section_pop_idx" }),
    col.createIndex({ active: 1, restricted: 1, categorySlugs: 1, popularity: -1, _id: 1 }, { name: "cat_pop_idx" }),
    col.createIndex({ active: 1, restricted: 1, mrp: 1, _id: 1 }, { name: "mrp_idx" }),
    col.createIndex({ active: 1, restricted: 1, brandSlug: 1, popularity: -1, _id: 1 }, { name: "brand_pop_idx" }),
    col.createIndex({ active: 1, restricted: 1, discountPct: -1, popularity: -1, _id: 1 }, { name: "discount_pop_idx" }),
    col.createIndex({ active: 1, restricted: 1, available: -1, popularity: -1, _id: 1 }, { name: "avail_pop_idx" }),
    col.createIndex(
      { name: "text", composition: "text", brand: "text", categoryNames: "text", form: "text" },
      {
        name: "search_text_idx",
        weights: { name: 10, composition: 6, brand: 5, categoryNames: 3, form: 2 },
      },
    ),
  ]);
  g.__medicalMongoIndexesReady = true;
}

/** Creates the Atlas Search index if missing (best-effort; no-op on non-Atlas Mongo or when it already exists). */
export async function ensureAtlasSearchIndex(col?: Collection<MongoProductDoc>): Promise<"created" | "exists" | "skipped"> {
  const target = col ?? (await (async () => {
    const mdb = await getMongoDb();
    return mdb ? productsCollection(mdb) : null;
  })());
  if (!target) return "skipped";
  try {
    const existing = await target.listSearchIndexes(SEARCH_INDEX_NAME).toArray();
    if (existing.length > 0) return "exists";
    await target.createSearchIndex({ name: SEARCH_INDEX_NAME, definition: SEARCH_INDEX_DEFINITION });
    logger.info({ index: SEARCH_INDEX_NAME }, "[mongo] Atlas Search index created");
    return "created";
  } catch (e) {
    logger.warn({ err: e instanceof Error ? e.message : String(e) }, "[mongo] Atlas Search index check skipped");
    return "skipped";
  }
}

function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Syncs all products from Hostinger MySQL into MongoDB Atlas as denormalized documents.
 * Uses only 4 bulk SQL reads to stay well under Hostinger's 500 connections/hour limit.
 * With `only`, just these products are written again (after an edit) and nothing else is touched.
 */
export async function syncProductsToMongo(only?: number[]): Promise<{ synced: number; deleted: number; durationMs: number }> {
  const started = Date.now();
  if (!isMongoConfigured()) {
    throw new Error("MONGODB_URI is not configured");
  }
  const mdb = await getMongoDb();
  if (!mdb) {
    throw new Error("Could not connect to MongoDB. Check MONGODB_URI and Atlas IP Access List (0.0.0.0/0).");
  }

  const sellable = sql`(${vendorInventory.stock} - ${vendorInventory.reserved})`;
  const hasValidBatch = sql`EXISTS (SELECT 1 FROM ${inventoryBatches} b WHERE b.inventory_id = ${vendorInventory.id} AND b.expiry > CURRENT_DATE AND b.qty > 0)`;

  // Sequential reads reuse a single pooled MySQL connection (Hostinger caps at 500 connections/hour).
  const prodRows = await db
    .select({
      id: products.id,
      slug: products.slug,
      name: products.name,
      packSize: products.packSize,
      form: products.form,
      mrp: products.mrp,
      rxRequired: products.rxRequired,
      restricted: products.restricted,
      active: products.active,
      popularity: products.popularity,
      imageUrl: products.imageUrl,
      categoryId: products.categoryId,
      sectionId: sql<number>`products.section_id`,
      brand: brands.name,
      brandSlug: brands.slug,
      manufacturer: manufacturers.name,
      composition: compositions.name,
    })
    .from(products)
    .leftJoin(brands, eq(brands.id, products.brandId))
    .leftJoin(manufacturers, eq(manufacturers.id, products.manufacturerId))
    .leftJoin(compositions, eq(compositions.id, products.compositionId))
    .where(and(eq(products.sectionId, SHOP_SECTION), only ? inArray(products.id, only) : undefined)); // the customer site lists medicines only
  const catRows = await db
    .select({ id: categories.id, parentId: categories.parentId, name: categories.name, slug: categories.slug })
    .from(categories);
  const pcRows = await db
    .select({ productId: productCategories.productId, categoryId: productCategories.categoryId })
    .from(productCategories)
    .where(only ? inArray(productCategories.productId, only) : undefined);
  const availRows = await db
    .select({
      productId: vendorInventory.productId,
      price: sql<string>`MIN(${vendorInventory.price})`,
    })
    .from(vendorInventory)
    .where(and(only ? inArray(vendorInventory.productId, only) : undefined, eq(vendorInventory.active, true), sql`${sellable} > 0`, hasValidBatch, sql`${vendorInventory.vendorId} IN (SELECT v.id FROM vendors v WHERE v.section_id = ${SHOP_SECTION})`))
    .groupBy(vendorInventory.productId);

  const catById = new Map(catRows.map((c) => [c.id, c]));
  const extraCatsByProd = new Map<number, number[]>();
  for (const link of pcRows) {
    let list = extraCatsByProd.get(link.productId);
    if (!list) {
      list = [];
      extraCatsByProd.set(link.productId, list);
    }
    list.push(link.categoryId);
  }
  const availByProd = new Map(availRows.map((a) => [a.productId, String(a.price)]));
  const sectionSlugById = new Map<number, string>([[1, "medicine"]]);
  try {
    const [secRows] = (await db.execute(sql`SELECT id, slug FROM sections`)) as unknown as [{ id: number; slug: string }[]];
    for (const s of secRows ?? []) sectionSlugById.set(Number(s.id), String(s.slug));
  } catch {
    /* default section 1 = medicine if sections table is unavailable */
  }

  const now = new Date();
  const docs: MongoProductDoc[] = prodRows.map((r) => {
    const primaryCat = catById.get(r.categoryId);
    const slugSet = new Set<string>();
    const nameSet = new Set<string>();
    const addCat = (catId: number) => {
      const c = catById.get(catId);
      if (!c) return;
      slugSet.add(c.slug);
      nameSet.add(c.name);
      if (c.parentId) {
        const parent = catById.get(c.parentId);
        if (parent) {
          slugSet.add(parent.slug);
          nameSet.add(parent.name);
        }
      }
    };
    addCat(r.categoryId);
    for (const cid of extraCatsByProd.get(r.id) ?? []) addCat(cid);

    const mrpNum = Number(r.mrp);
    const bestPriceStr = availByProd.get(r.id) ?? null;
    const bestPriceNum = bestPriceStr !== null ? Number(bestPriceStr) : null;
    const discountPct =
      bestPriceNum !== null && mrpNum > 0 ? Math.max(0, Math.round((1 - bestPriceNum / mrpNum) * 100)) : 0;
    const categoryNames = [...nameSet];
    const searchText = [r.name, r.composition ?? "", r.brand ?? "", r.form, ...categoryNames].join(" ").toLowerCase();

    return {
      _id: r.id,
      slug: r.slug,
      name: r.name,
      packSize: r.packSize,
      form: r.form,
      mrp: mrpNum,
      mrpStr: String(r.mrp),
      rxRequired: Boolean(r.rxRequired),
      restricted: Boolean(r.restricted),
      active: Boolean(r.active),
      popularity: r.popularity,
      imageUrl: r.imageUrl ?? null,
      brand: r.brand ?? null,
      brandSlug: r.brandSlug ?? null,
      manufacturer: r.manufacturer ?? null,
      composition: r.composition ?? null,
      categoryId: r.categoryId,
      categorySlug: primaryCat?.slug ?? "",
      categoryName: primaryCat?.name ?? "",
      categorySlugs: [...slugSet],
      categoryNames,
      sectionId: Number(r.sectionId ?? 1),
      sectionSlug: sectionSlugById.get(Number(r.sectionId ?? 1)) ?? "medicine",
      bestPrice: bestPriceNum,
      bestPriceStr,
      discountPct,
      available: bestPriceStr !== null,
      searchText,
      syncedAt: now,
    };
  });

  const col = await productsCollection(mdb);
  if (!only) {
    await ensureProductIndexes(col);
    await ensureAtlasSearchIndex(col);
  }

  const CHUNK = 500;
  let synced = 0;
  for (let i = 0; i < docs.length; i += CHUNK) {
    const batch = docs.slice(i, i + CHUNK);
    await col.bulkWrite(
      batch.map((doc) => ({
        replaceOne: {
          filter: { _id: doc._id },
          replacement: doc,
          upsert: true,
        },
      })),
      { ordered: false },
    );
    synced += batch.length;
  }

  const ids = docs.map((d) => d._id);
  const del = only ? await col.deleteMany({ _id: { $in: only.filter((x) => !ids.includes(x)) } }) : ids.length ? await col.deleteMany({ _id: { $nin: ids } }) : await col.deleteMany({});
  const deleted = del.deletedCount ?? 0;
  const durationMs = Date.now() - started;
  logger.info({ synced, deleted, durationMs }, "[mongo] products synced");
  return { synced, deleted, durationMs };
}

/**
 * Call after changing products: the shop forgets its cached lists and the search copy gets the new values. False when that
 * copy could not be reached; the products themselves are saved, and "Sync MongoDB" in the catalogue catches up.
 */
export async function productsChanged(ids: number[]): Promise<boolean> {
  let listed = true;
  if (ids.length && isMongoConfigured()) {
    try {
      await syncProductsToMongo(ids);
    } catch (e) {
      listed = false;
      logger.error({ err: e instanceof Error ? e.message : String(e), ids: ids.slice(0, 20) }, "[mongo] edited products not synced");
    }
  }
  await invalidate("");
  return listed;
}

/** Fast product listing/filtering/search from MongoDB. Returns null if MongoDB is unavailable. */
export async function mongoListProducts(qy: MongoListQuery): Promise<{ docs: MongoProductDoc[]; total: number; page: number; pageSize: number } | null> {
  if (!isMongoConfigured()) return null;
  const mdb = await getMongoDb();
  if (!mdb) return null;

  const page = Math.max(1, qy.page ?? 1);
  const pageSize = Math.min(48, Math.max(1, qy.pageSize ?? 24));
  const col = await productsCollection(mdb);
  const groups = qy.groups ?? [];

  // Use Atlas Search ($search) for text queries: autocomplete, relevance scoring, and single-roundtrip $facet count.
  if (groups.length > 0) {
    try {
      const searchFilter: Record<string, unknown>[] = [
        { equals: { path: "active", value: true } },
        { equals: { path: "restricted", value: false } },
      ];
      if (qy.category) searchFilter.push({ equals: { path: "categorySlugs", value: qy.category } });
      if (qy.brands?.length) searchFilter.push({ in: { path: "brandSlug", value: qy.brands } });
      if (qy.manufacturer) searchFilter.push({ equals: { path: "manufacturer", value: qy.manufacturer } });
      if (qy.rx) searchFilter.push({ equals: { path: "rxRequired", value: qy.rx === "rx" } });
      if (qy.minPrice !== undefined || qy.maxPrice !== undefined) {
        const range: Record<string, unknown> = { path: "mrp" };
        if (qy.minPrice !== undefined) range.gte = qy.minPrice;
        if (qy.maxPrice !== undefined) range.lte = qy.maxPrice;
        searchFilter.push({ range });
      }

      const text = (query: string, value: number, fuzzy?: object) => ({ text: { query, path: ["name", "composition", "brand", "categoryNames", "form"], ...(fuzzy ? { fuzzy } : {}), score: { boost: { value } } } });
      const starts = (query: string, path: string, value: number) => ({ autocomplete: { query, path, score: { boost: { value } } } });
      const any = (should: object[]) => ({ compound: { should, minimumShouldMatch: 1 } });
      // "gas-o-fast" is stored as three words, and each of them must match.
      const exact = (w: string) => {
        const parts = w.split("-").filter(Boolean);
        return { compound: { must: parts.map((x) => any([text(x, 2), ...(x.length > 1 ? [starts(x, "name", 4), starts(x, "brand", 3), starts(x, "composition", 2.5)] : [])])) } };
      };
      const mustExact = groups.map(([w, ...others]) => any([exact(w!), ...others.map((o) => ({ phrase: { query: o, path: "name", score: { boost: { value: 6 } } } }))]));
      // Spelling mistakes, only when nothing matches as typed: "crosin" finds Crocin, but "dolo" must not find Doliosis.
      const mustFuzzy = groups.map(([w]) => (w!.length >= 5 ? text(w!, 2, { maxEdits: w!.length >= 8 ? 2 : 1, prefixLength: 2 }) : exact(w!)));

      const searchSort: Record<string, unknown> =
        qy.sort === "price_asc" ? { mrp: 1, _id: 1 }
        : qy.sort === "price_desc" ? { mrp: -1, _id: 1 }
        : qy.sort === "name" ? { name: 1, _id: 1 }
        : qy.sort === "discount" ? { discountPct: -1, popularity: -1, _id: 1 }
        : { searchScore: -1, popularity: -1, _id: 1 };

      const pipeline = (must: object[]): Record<string, unknown>[] => [
        {
          $search: {
            index: SEARCH_INDEX_NAME,
            compound: {
              filter: searchFilter,
              must,
              should: [{ phrase: { query: groups.map((g) => g[0]).join(" "), path: "name", score: { boost: { value: 5 } } } }],
            },
          },
        },
        ...(qy.ids ? [{ $match: { _id: { $in: qy.ids.length ? qy.ids : [0] } } }] : []),
        // Homeopathic dilutions have short names, which score high: "fever" must not open with twenty of them.
        { $addFields: { searchScore: { $multiply: [{ $meta: "searchScore" }, { $cond: [{ $regexMatch: { input: "$name", regex: "dilution|trituration|mother tincture|globule", options: "i" } }, 0.3, 1] }] } } },
        { $sort: searchSort },
        {
          $facet: {
            docs: [{ $skip: (page - 1) * pageSize }, { $limit: pageSize }, { $project: { searchScore: 0 } }],
            meta: [{ $count: "total" }],
          },
        },
      ];

      const run = async (must: object[]) => (await col.aggregate<{ docs: MongoProductDoc[]; meta: { total: number }[] }>(pipeline(must)).toArray())[0];
      let facet = await run(mustExact);
      if (!facet?.meta[0]?.total) facet = await run(mustFuzzy);
      const total = facet?.meta[0]?.total ?? 0;
      const docs = facet?.docs ?? [];
      if (total > 0 || (await col.estimatedDocumentCount()) > 0) {
        return { docs, total, page, pageSize };
      }
      return null;
    } catch (e) {
      logger.warn({ err: e instanceof Error ? e.message : String(e) }, "[mongo] Atlas Search unavailable, falling back to regex");
    }
  }

  const filter: Filter<MongoProductDoc> = { active: true, restricted: false };

  if (qy.ids) filter._id = { $in: qy.ids.length ? qy.ids : [0] };
  if (qy.category) filter.categorySlugs = qy.category;
  if (qy.brands?.length) filter.brandSlug = { $in: qy.brands };
  if (qy.manufacturer) filter.manufacturer = qy.manufacturer;
  if (qy.rx) filter.rxRequired = qy.rx === "rx";
  if (qy.minPrice !== undefined || qy.maxPrice !== undefined) {
    const mrpRange: Record<string, number> = {};
    if (qy.minPrice !== undefined) mrpRange.$gte = qy.minPrice;
    if (qy.maxPrice !== undefined) mrpRange.$lte = qy.maxPrice;
    filter.mrp = mrpRange;
  }
  if (groups.length) {
    filter.$and = groups.map(([w, ...others]) => ({
      $or: [{ searchText: { $regex: escapeRegex(w!) } }, ...others.map((o) => ({ searchText: { $regex: `(^|\\s)${escapeRegex(o)}(\\s|$)` } }))],
    }));
  }

  const sort: Sort =
    qy.sort === "price_asc" ? { mrp: 1, _id: 1 }
    : qy.sort === "price_desc" ? { mrp: -1, _id: 1 }
    : qy.sort === "name" ? { name: 1, _id: 1 }
    : qy.sort === "discount" ? { discountPct: -1, popularity: -1, _id: 1 }
    : { popularity: -1, _id: 1 };

  const [docs, total] = await Promise.all([
    col.find(filter).sort(sort).skip((page - 1) * pageSize).limit(pageSize).toArray(),
    col.countDocuments(filter),
  ]);
  if (total === 0 && (await col.estimatedDocumentCount()) === 0) return null;
  return { docs, total, page, pageSize };
}

/** Fast composition/brand/product suggestions from MongoDB. Returns null if MongoDB is unavailable. */
export async function mongoSuggestMatches(word: string): Promise<{
  compositions: { name: string; form: string; n: number }[];
  brands: string[];
} | null> {
  if (!isMongoConfigured()) return null;
  const mdb = await getMongoDb();
  if (!mdb) return null;

  const col = await productsCollection(mdb);
  const w = word.trim();

  // Try Atlas Search autocomplete first; fall back to regex if index is unavailable.
  try {
    const [comps, brandRows] = await Promise.all([
      col
        .aggregate<{ name: string; form: string; n: number }>([
          {
            $search: {
              index: SEARCH_INDEX_NAME,
              compound: {
                filter: [
                  { equals: { path: "active", value: true } },
                  { equals: { path: "restricted", value: false } },
                ],
                must: [{ autocomplete: { query: w, path: "composition" } }],
              },
            },
          },
          { $group: { _id: { name: "$composition", form: "$form" }, n: { $sum: 1 } } },
          { $sort: { n: -1 } },
          { $limit: 4 },
          { $project: { _id: 0, name: "$_id.name", form: "$_id.form", n: 1 } },
        ])
        .toArray(),
      col
        .aggregate<{ name: string }>([
          {
            $search: {
              index: SEARCH_INDEX_NAME,
              compound: {
                filter: [
                  { equals: { path: "active", value: true } },
                  { equals: { path: "restricted", value: false } },
                ],
                must: [{ autocomplete: { query: w, path: "brand" } }],
              },
            },
          },
          { $group: { _id: "$brand" } },
          { $limit: 2 },
          { $project: { _id: 0, name: "$_id" } },
        ])
        .toArray(),
    ]);
    return { compositions: comps, brands: brandRows.map((b) => b.name) };
  } catch (e) {
    logger.warn({ err: e instanceof Error ? e.message : String(e) }, "[mongo] Atlas Search suggest unavailable, falling back to regex");
  }

  const rx = { $regex: escapeRegex(w.toLowerCase()), $options: "i" };
  const [comps, brandRows] = await Promise.all([
    col
      .aggregate<{ name: string; form: string; n: number }>([
        { $match: { active: true, restricted: false, composition: rx } },
        { $group: { _id: { name: "$composition", form: "$form" }, n: { $sum: 1 } } },
        { $sort: { n: -1 } },
        { $limit: 4 },
        { $project: { _id: 0, name: "$_id.name", form: "$_id.form", n: 1 } },
      ])
      .toArray(),
    col
      .aggregate<{ name: string }>([
        { $match: { active: true, restricted: false, brand: rx } },
        { $group: { _id: "$brand" } },
        { $limit: 2 },
        { $project: { _id: 0, name: "$_id" } },
      ])
      .toArray(),
  ]);
  return { compositions: comps, brands: brandRows.map((b) => b.name) };
}

/** Returns total document count in MongoDB `products` collection, or null if unavailable. */
export async function mongoProductCount(): Promise<number | null> {
  if (!isMongoConfigured()) return null;
  const mdb = await getMongoDb();
  if (!mdb) return null;
  try {
    return await (await productsCollection(mdb)).countDocuments();
  } catch {
    return null;
  }
}
