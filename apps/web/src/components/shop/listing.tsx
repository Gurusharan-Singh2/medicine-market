import { ProductGrid } from "@/components/shop/product-card";
import { EmptyState } from "@/components/ui";
import { deliveryEta, getLocation, servingVendorIds } from "@/lib/location";
import { listBrands, listProducts, type ProductQuery } from "@medical/core";
import { SearchX } from "lucide-react";
import Link from "next/link";

export type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export async function Listing({ base, sp, fixed, grid, stickyTop = "top-[118px] md:top-[106px]" }: { base: string; sp: SP; fixed?: Partial<ProductQuery>; grid?: string; stickyTop?: string }) {
  const vendorIds = await servingVendorIds(await getLocation());
  const page = Math.max(1, Number(one(sp.page) ?? 1));
  const q: ProductQuery = {
    ...fixed,
    brand: one(sp.brand),
    rx: one(sp.rx) as ProductQuery["rx"],
    sort: (one(sp.sort) as ProductQuery["sort"]) ?? "popular",
    minPrice: one(sp.min) ? Number(one(sp.min)) : undefined,
    maxPrice: one(sp.max) ? Number(one(sp.max)) : undefined,
    page,
    pageSize: 20,
    vendorIds,
  };
  const [res, brands, eta] = await Promise.all([listProducts(q), listBrands(), deliveryEta()]);
  const params = (patch: Record<string, string | undefined>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...Object.fromEntries(Object.entries(sp).map(([k, v]) => [k, one(v)])), ...patch })) if (v) u.set(k, v);
    const s = u.toString();
    return s ? `${base}?${s}` : base;
  };
  const chip = (active: boolean) => `whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold ${active ? "border-brand-500 bg-brand-50 text-brand-700" : "border-line bg-white text-ink-2"}`;
  const pages = Math.ceil(res.total / res.pageSize);
  return (
    <div>
      <div className={`no-scrollbar sticky ${stickyTop} z-20 mb-3 flex gap-2 overflow-x-auto bg-bg-2/95 py-2`}>
        {[["popular", "Popular"], ["price_asc", "Price: low to high"], ["price_desc", "Price: high to low"], ["discount", "Best discount"]].map(([v, l]) => (
          <Link key={v} href={params({ sort: v, page: undefined })} className={chip((one(sp.sort) ?? "popular") === v)}>{l}</Link>
        ))}
        <Link href={params({ rx: one(sp.rx) === "otc" ? undefined : "otc", page: undefined })} className={chip(one(sp.rx) === "otc")}>No prescription needed</Link>
        <Link href={params({ max: one(sp.max) === "200" ? undefined : "200", page: undefined })} className={chip(one(sp.max) === "200")}>Under ₹200</Link>
      </div>
      <details className="mb-3 rounded-card border border-line bg-white p-3 text-sm">
        <summary className="cursor-pointer font-semibold">Filter by brand</summary>
        <div className="mt-2 flex flex-wrap gap-2">
          {brands.map((b) => (
            <Link key={b.id} href={params({ brand: one(sp.brand) === b.slug ? undefined : b.slug, page: undefined })} className={chip(one(sp.brand) === b.slug)}>{b.name}</Link>
          ))}
        </div>
      </details>
      <p className="mb-3 text-xs text-ink-3">{res.total} products{vendorIds ? " · prices from pharmacies near you" : " · set a location for local prices"}</p>
      {res.items.length ? <ProductGrid items={res.items} eta={eta} className={grid} /> : <EmptyState icon={<SearchX className="size-6" />} title="No products found" body="Try a different search or remove some filters." />}
      {pages > 1 && (
        <nav className="mt-6 flex items-center justify-center gap-2 text-sm" aria-label="Pagination">
          {page > 1 && <Link className="rounded-lg border border-line bg-white px-3 py-1.5" href={params({ page: String(page - 1) })}>‹ Prev</Link>}
          <span className="text-ink-3">Page {page} of {pages}</span>
          {page < pages && <Link className="rounded-lg border border-line bg-white px-3 py-1.5" href={params({ page: String(page + 1) })}>Next ›</Link>}
        </nav>
      )}
    </div>
  );
}
