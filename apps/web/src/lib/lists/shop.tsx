"use server";
import type { Chunk } from "@/components/client/infinite-list";
import { ArticleCard, DoctorCard, LabTestCard, PackageCard } from "@/components/shop/health-cards";
import { ProductCard } from "@/components/shop/product-card";
import { deliveryEta, getLocation, servingVendorIds } from "@/lib/location";
import { fmtDate } from "@/lib/utils";
import { listLabTests, listPosts, listProducts, searchDoctors } from "@medical/core";
import { z } from "zod";

/*
 * Lists of the shop, one batch at a time. The page renders the first batch, and `InfiniteList` calls the same
 * function for the following ones. These are server actions, so anyone can call them: check every argument.
 */
const cursor = z.number().int().min(0).max(100_000);
const text = z.string().trim().max(80).optional().catch(undefined);
const amount = z.coerce.number().min(0).max(1_000_000).optional().catch(undefined);

const productFilter = z.object({
  q: text,
  category: text,
  /** One or more brand slugs, separated by commas. */
  brand: z.string().max(2000).transform((v) => v.split(",").map((b) => b.trim()).filter(Boolean).slice(0, 30)).optional().catch(undefined),
  rx: z.enum(["rx", "otc"]).optional().catch(undefined),
  sort: z.enum(["popular", "price_asc", "price_desc", "discount", "name"]).catch("popular"),
  min: amount,
  max: amount,
});
export type ProductFilter = { [K in keyof z.input<typeof productFilter>]?: unknown };

/** `page` starts at 1. */
export async function loadProducts(filter: ProductFilter, page: number): Promise<Chunk & { total: number }> {
  const { min, max, brand, ...f } = productFilter.parse(filter);
  const at = Math.max(1, cursor.parse(page));
  const vendorIds = await servingVendorIds(await getLocation());
  const [res, eta] = await Promise.all([listProducts({ ...f, brands: brand, minPrice: min, maxPrice: max, page: at, pageSize: 20, vendorIds }), deliveryEta()]);
  return {
    items: res.items.map((p) => ({ id: p.id, node: <ProductCard p={p} eta={eta} /> })),
    next: res.items.length && at * res.pageSize < res.total ? at + 1 : null,
    total: res.total,
  };
}

const LABS = 12;
const labFilter = z.object({ packages: z.boolean(), q: text, category: text });

export async function loadLabTests(filter: { packages: boolean; q?: unknown; category?: unknown }, from: number): Promise<Chunk> {
  const at = cursor.parse(from);
  const f = labFilter.parse(filter);
  const rows = await listLabTests({ ...f, limit: LABS + 1, offset: at });
  return {
    items: rows.slice(0, LABS).map((t) => ({
      id: t.id,
      node: f.packages ? <PackageCard pack={t} /> : <LabTestCard test={t} grid />,
    })),
    next: rows.length > LABS ? at + LABS : null,
  };
}

const DOCTORS = 10;
const doctorFilter = z.object({ city: text, spec: text, q: text, km: z.coerce.number().positive().max(100).optional().catch(undefined), near: z.boolean().optional() });

/** `near`: sort by distance from the saved location. */
export async function loadDoctors(filter: { city?: string; spec?: unknown; q?: unknown; km?: unknown; near?: boolean }, from: number): Promise<Chunk> {
  const at = cursor.parse(from);
  const f = doctorFilter.parse(filter);
  const rows = await searchDoctors({ city: f.city, specialization: f.spec, q: f.q, maxKm: f.km, point: f.near ? await getLocation() : undefined, limit: DOCTORS + 1, offset: at });
  return { items: rows.slice(0, DOCTORS).map((d) => ({ id: d.id, node: <DoctorCard doctor={d} grid /> })), next: rows.length > DOCTORS ? at + DOCTORS : null };
}

const POSTS = 12;

export async function loadPosts(category: unknown, from: number): Promise<Chunk> {
  const at = cursor.parse(from);
  const rows = await listPosts({ category: text.parse(category), limit: POSTS + 1, offset: at });
  return {
    items: rows.slice(0, POSTS).map((p) => ({ id: p.id, node: <ArticleCard post={p} meta={`${fmtDate(p.publishAt ?? p.createdAt, false)}${p.reviewerName && !p.isDemo ? ` · Reviewed by ${p.reviewerName}` : ""}`} /> })),
    next: rows.length > POSTS ? at + POSTS : null,
  };
}
