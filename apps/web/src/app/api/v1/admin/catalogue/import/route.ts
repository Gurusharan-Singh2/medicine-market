import crypto from "node:crypto";
import sharp from "sharp";
import { z } from "zod";
import { badRequest, invalidate, logger, saveProductImage } from "@medical/core";
import { brands, categories, compositions, db, products, SECTION, sections, vendorInventory, vendors } from "@medical/database";
import { and, eq, sql } from "drizzle-orm";
import { route } from "@/lib/api";
import { guessForm, guessPack } from "@/lib/product-details";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

const rowSchema = z.object({
  category_id: z.union([z.string(), z.number()]).optional().default(""),
  category: z.string().optional().default(""),
  name: z.string().optional().default(""),
  brand: z.string().optional().default(""),
  price: z.union([z.string(), z.number()]).optional().default(""),
  currency: z.string().optional().default("INR"),
  availability: z.string().optional().default(""),
  description: z.string().optional().default(""),
  product_url: z.string().optional().default(""),
  image_urls: z.string().optional().default(""),
  pack_size: z.string().optional().default(""),
  form: z.string().optional().default(""),
  composition: z.string().optional().default(""),
  /** "yes": only with a prescription. */
  rx_required: z.string().optional().default(""),
  /** Price printed on the pack, when it is higher than the price. */
  mrp: z.union([z.string(), z.number()]).optional().default(""),
  stock: z.union([z.string(), z.number()]).optional().default(""),
});

const batchSchema = z.object({
  /** Everything in the file goes into this section. */
  sectionId: z.number().int().positive().optional().default(SECTION.medicine),
  categoryId: z.number().int().positive().optional(),
  addStock: z.boolean().optional().default(false),
  defaultStock: z.number().int().min(1).max(100000).optional().default(50),
  vendorId: z.number().int().positive().optional(),
  rows: z.array(rowSchema).min(1).max(50),
});

function slugify(input: string, maxLen: number): string {
  const s = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLen)
    .replace(/-+$/, "");
  return s || "item";
}

function truncate(input: string, maxLen: number): string {
  const s = input.trim();
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

function decodeBasicEntities(s: string): string {
  return s
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&rsquo;|&lsquo;/gi, "'")
    .replace(/&rdquo;|&ldquo;/gi, '"')
    .replace(/&mdash;|&ndash;/gi, "—")
    .replace(/&deg;/gi, "°")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n)));
}

function cleanDescription(raw: string): string {
  return decodeBasicEntities(raw.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function shortHash(s: string): string {
  return crypto.createHash("sha1").update(s).digest("hex").slice(0, 8);
}

function firstUrl(raw: string): string {
  for (const part of raw.split(/[;|]/)) {
    const p = part.trim();
    if (/^https?:\/\//i.test(p)) return p;
  }
  return "";
}

function parsePrice(raw: string | number): string | null {
  if (typeof raw === "number") return Number.isFinite(raw) && raw >= 0 ? raw.toFixed(2) : null;
  const cleaned = raw.trim().replace(/^[₹$,\s]+/, "").replace(/,/g, "");
  if (!cleaned) return "0.00";
  const v = Number(cleaned);
  if (!Number.isFinite(v) || v < 0) return null;
  return v.toFixed(2);
}

async function downloadAndConvertWebP(rawUrl: string): Promise<Buffer> {
  const u = new URL(rawUrl);
  if (u.protocol !== "http:" && u.protocol !== "https:") {
    throw new Error("Invalid image URL protocol");
  }
  const res = await fetch(u.toString(), { signal: AbortSignal.timeout(12_000) });
  if (!res.ok) throw new Error(`Image HTTP ${res.status}`);
  const arr = Buffer.from(await res.arrayBuffer());
  if (arr.length === 0) throw new Error("Empty image response");
  if (arr.length > MAX_IMAGE_BYTES) throw new Error("Image larger than 10 MB");

  const meta = await sharp(arr).metadata();
  const maxDim = Math.max(meta.width ?? 0, meta.height ?? 0);
  const pipeline =
    maxDim > 0 && maxDim < 600
      ? sharp(arr).resize(600, 600, { fit: "inside", kernel: sharp.kernel.lanczos3 }).sharpen({ sigma: 0.6 })
      : sharp(arr).resize(800, 800, { fit: "inside", withoutEnlargement: true });
  return pipeline.webp({ quality: 86 }).toBuffer();
}

async function upsertCategory(rawName: string, section: { id: number; slug: string }): Promise<number> {
  const name = truncate(rawName || "General", 100);
  let slug = slugify(name, 100);
  const [taken] = await db.select({ sectionId: categories.sectionId }).from(categories).where(eq(categories.slug, slug)).limit(1);
  // Two sections may both have, say, "Baby care": the second one gets its own address.
  if (taken && taken.sectionId !== section.id) slug = `${slugify(name, 100 - section.slug.length - 1)}-${section.slug}`;
  const [existing] = await db.select({ id: categories.id }).from(categories).where(eq(categories.slug, slug)).limit(1);
  if (existing) return existing.id;
  const [inserted] = await db
    .insert(categories)
    .values({ sectionId: section.id, name, slug, icon: "pill", color: "#e8f5ee", sortOrder: 100 })
    .onDuplicateKeyUpdate({ set: { name } });
  if (inserted.insertId) return Number(inserted.insertId);
  const [refetched] = await db.select({ id: categories.id }).from(categories).where(eq(categories.slug, slug)).limit(1);
  return refetched!.id;
}

async function upsertBrand(rawName: string): Promise<number | null> {
  const name = truncate(rawName, 100);
  if (!name) return null;
  const slug = slugify(name, 100);
  const [existing] = await db.select({ id: brands.id }).from(brands).where(eq(brands.slug, slug)).limit(1);
  if (existing) return existing.id;
  const [inserted] = await db.insert(brands).values({ name, slug }).onDuplicateKeyUpdate({ set: { name } });
  if (inserted.insertId) return Number(inserted.insertId);
  const [refetched] = await db.select({ id: brands.id }).from(brands).where(eq(brands.slug, slug)).limit(1);
  return refetched?.id ?? null;
}

async function upsertComposition(rawName: string): Promise<number> {
  const name = truncate(rawName, 160);
  await db.insert(compositions).values({ name }).onDuplicateKeyUpdate({ set: { name } });
  const [c] = await db.select({ id: compositions.id }).from(compositions).where(eq(compositions.name, name)).limit(1);
  return c!.id;
}

async function resolveCategoryId(
  rowCategoryId: string | number,
  fallbackCategoryId: number | undefined,
  rowCategoryName: string,
  validIds: Set<number>,
  section: { id: number; slug: string; name: string },
): Promise<number> {
  const raw = String(rowCategoryId ?? "").trim();
  if (raw !== "") {
    const parsed = Number(raw);
    if (!Number.isInteger(parsed) || parsed <= 0 || !validIds.has(parsed)) {
      throw new Error(`category_id "${raw}" is not a category of ${section.name}`);
    }
    return parsed;
  }
  if (fallbackCategoryId !== undefined) {
    if (!validIds.has(fallbackCategoryId)) {
      throw new Error(`the chosen category is not in ${section.name}`);
    }
    return fallbackCategoryId;
  }
  const id = await upsertCategory(rowCategoryName, section);
  validIds.add(id);
  return id;
}

function parseStock(raw: string | number): number | null {
  if (typeof raw === "number") return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const v = Number(trimmed);
  return Number.isInteger(v) && v > 0 ? v : null;
}

async function ensureStockForProduct(productId: number, mrp: string, qty: number, vendorIds: number[]) {
  if (!vendorIds.length) return;
  await db
    .insert(vendorInventory)
    .values(
      vendorIds.map((vendorId) => ({
        vendorId,
        productId,
        price: mrp,
        stock: qty,
        reserved: 0,
        lowStockAt: 5,
        active: true,
      })),
    )
    .onDuplicateKeyUpdate({
      set: {
        price: sql`VALUES(price)`,
        stock: sql`VALUES(stock)`,
        active: sql`1`,
      },
    });

  await db.execute(sql`
    INSERT INTO inventory_batches (inventory_id, batch_no, expiry, qty)
    SELECT vi.id, CONCAT('IMP-', LPAD(vi.id, 5, '0')), DATE_ADD(CURRENT_DATE, INTERVAL 2 YEAR), vi.stock
    FROM vendor_inventory vi
    WHERE vi.product_id = ${productId}
      AND NOT EXISTS (
        SELECT 1 FROM inventory_batches b
        WHERE b.inventory_id = vi.id AND b.expiry > CURRENT_DATE AND b.qty > 0
      )
  `);
}

export const POST = route(
  { roles: ["admin"], permission: "catalog.manage", body: batchSchema },
  async ({ body }) => {
    let imported = 0;
    let skipped = 0;
    let failed = 0;
    const errors: string[] = [];

    const [section] = await db.select().from(sections).where(eq(sections.id, body.sectionId)).limit(1);
    if (!section) throw badRequest("Choose a section");
    const existingCats = await db.select({ id: categories.id }).from(categories).where(eq(categories.sectionId, section.id));
    const validCatIds = new Set(existingCats.map((c) => c.id));
    const brandCache = new Map<string, number | null>();
    const needsVendors = body.addStock || body.rows.some((r) => parseStock(r.stock) !== null);
    const approvedVendorIds = needsVendors
      ? (
          await db
            .select({ id: vendors.id })
            .from(vendors)
            .where(and(eq(vendors.kycStatus, "approved"), eq(vendors.sectionId, section.id), body.vendorId ? eq(vendors.id, body.vendorId) : undefined))
        ).map((v) => v.id)
      : [];

    const version = Math.floor(Date.now() / 1000);

    for (const [idx, row] of body.rows.entries()) {
      const name = truncate(row.name, 180);
      if (!name) {
        skipped++;
        continue;
      }
      const price = parsePrice(row.price);
      const printed = String(row.mrp).trim() ? parsePrice(row.mrp) : price;
      const mrp = printed !== null && price !== null && Number(printed) < Number(price) ? null : printed;
      if (mrp === null || price === null) {
        failed++;
        errors.push(`Row ${idx + 1} (${name}): ${price !== null && printed !== null ? "the MRP is lower than the price" : `invalid price "${price === null ? row.price : row.mrp}"`}`);
        continue;
      }

      try {
        const baseSlug = slugify(name, 140);
        const slug = row.product_url.trim() ? `${baseSlug}-${shortHash(row.product_url.trim())}` : baseSlug;

        const [existing] = await db.select({ id: products.id, imageUrl: products.imageUrl, sectionId: products.sectionId }).from(products).where(eq(products.slug, slug)).limit(1);
        if (existing && existing.sectionId !== section.id) throw new Error("an item with this name is already in another section");

        const categoryId = await resolveCategoryId(row.category_id, body.categoryId, row.category, validCatIds, section);
        const brandKey = truncate(row.brand, 100).toLowerCase();
        let brandId: number | null = null;
        if (brandKey) {
          if (brandCache.has(brandKey)) brandId = brandCache.get(brandKey)!;
          else {
            brandId = await upsertBrand(row.brand);
            brandCache.set(brandKey, brandId);
          }
        }
        let imageUrl: string | undefined;
        const imgSrc = firstUrl(row.image_urls);
        if (imgSrc) {
          try {
            const webp = await downloadAndConvertWebP(imgSrc);
            const savedUrl = await saveProductImage(slug, webp);
            const bust = savedUrl.includes("?") ? `${savedUrl}&v=${version}` : `${savedUrl}?v=${version}`;
            imageUrl = truncate(bust, 255);
          } catch (e) {
            errors.push(`${name}: image skipped (${e instanceof Error ? e.message : "error"})`);
          }
        }

        const description = cleanDescription(row.description);
        const packSize = truncate(row.pack_size || guessPack(name) || "1 unit", 60);
        const details = {
          ...(row.form.trim() ? { form: truncate(row.form, 40) } : {}),
          ...(row.pack_size.trim() ? { packSize } : {}),
          ...(row.rx_required.trim() ? { rxRequired: /^(yes|y|true|1|rx)$/i.test(row.rx_required.trim()) } : {}),
          ...(row.composition.trim() ? { compositionId: await upsertComposition(row.composition) } : {}),
        };
        const avail = row.availability.trim().toLowerCase();
        const active = avail === "" || avail.includes("instock") || avail === "true" || avail === "1";

        let productId: number;
        if (existing) {
          productId = existing.id;
          await db
            .update(products)
            .set({
              name,
              categoryId,
              brandId,
              mrp,
              description,
              imageUrl: imageUrl ?? existing.imageUrl,
              active,
              isDemo: false,
              ...details,
            })
            .where(eq(products.id, existing.id));
        } else {
          const [inserted] = await db.insert(products).values({
            sectionId: section.id,
            slug,
            name,
            categoryId,
            brandId,
            packSize,
            form: guessForm(name) ?? undefined,
            ...details,
            mrp,
            description,
            imageUrl: imageUrl ?? null,
            active,
            isDemo: false,
          });
          productId = Number(inserted.insertId);
        }

        const rowStock = parseStock(row.stock);
        if (rowStock !== null || body.addStock) {
          await ensureStockForProduct(productId, price, rowStock ?? body.defaultStock, approvedVendorIds);
        }
        imported++;
      } catch (e) {
        failed++;
        errors.push(`${name}: ${e instanceof Error ? e.message : "DB error"}`);
      }
    }

    if (imported > 0) await invalidate("");
    logger.info(
      { total: body.rows.length, imported, skipped, failed, errorCount: errors.length, sectionId: section.id, addStock: body.addStock, vendorId: body.vendorId ?? null },
      "catalogue CSV batch imported",
    );
    return { total: body.rows.length, imported, skipped, failed, errors };
  },
);
