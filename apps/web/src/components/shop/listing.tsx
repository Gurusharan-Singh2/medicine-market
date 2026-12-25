import { InfiniteList } from "@/components/client/infinite-list";
import { EmptyState } from "@/components/ui";
import { listKey } from "@/lib/lists/key";
import { loadProducts } from "@/lib/lists/shop";
import { getLocation, servingVendorIds } from "@/lib/location";
import { listBrands } from "@medical/core";
import { SearchX } from "lucide-react";
import Link from "next/link";

export type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export async function Listing({ base, sp, fixed, grid = "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5", stickyTop = "top-[118px] md:top-[106px]" }: { base: string; sp: SP; fixed?: { category?: string }; grid?: string; stickyTop?: string }) {
  const vendorIds = await servingVendorIds(await getLocation());
  // Old links with ?page= still work: the list then starts at that page.
  const page = Math.max(1, Math.floor(Number(one(sp.page))) || 1);
  const filter = { ...fixed, brand: one(sp.brand), rx: one(sp.rx), sort: one(sp.sort), min: one(sp.min), max: one(sp.max) };
  const [first, brands] = await Promise.all([loadProducts(filter, page), listBrands()]);
  const key = listKey(filter, page, vendorIds);
  const params = (patch: Record<string, string | undefined>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...Object.fromEntries(Object.entries(sp).map(([k, v]) => [k, one(v)])), ...patch })) if (v) u.set(k, v);
    const s = u.toString();
    return s ? `${base}?${s}` : base;
  };
  const chip = (active: boolean) => `whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold ${active ? "border-brand-500 bg-brand-50 text-brand-700" : "border-line bg-white text-ink-2"}`;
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
      <p className="mb-3 text-xs text-ink-3">{first.total} products{vendorIds ? " · prices from pharmacies near you" : " · set a location for local prices"}</p>
      {page > 1 && <Link className="mb-3 inline-block text-xs font-semibold text-brand-600" href={params({ page: undefined })}>‹ See the list from the start</Link>}
      {first.items.length ? (
        <InfiniteList key={key} id={key} first={first} load={loadProducts.bind(null, filter)} placeholder="product" className={`grid gap-3 ${grid}`} end={`That is all ${first.total} products`} />
      ) : (
        <EmptyState icon={<SearchX className="size-6" />} title="No products found" body="Try a different search or remove some filters." />
      )}
      {first.next && <noscript><Link href={params({ page: String(first.next) })}>More products</Link></noscript>}
    </div>
  );
}
