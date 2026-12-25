import { InfiniteList } from "@/components/client/infinite-list";
import { ListingToolbar } from "@/components/client/listing-toolbar";
import { EmptyState } from "@/components/ui";
import { listKey } from "@/lib/lists/key";
import { loadProducts } from "@/lib/lists/shop";
import { getLocation, servingVendorIds } from "@/lib/location";
import { shopBrands } from "@medical/core";
import { SearchX } from "lucide-react";
import Link from "next/link";

export type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export async function Listing({ base, sp, fixed, grid = "grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7", stickyTop = "top-[118px] md:top-[106px]" }: { base: string; sp: SP; fixed?: { category?: string }; grid?: string; stickyTop?: string }) {
  const vendorIds = await servingVendorIds(await getLocation());
  // Old links with ?page= still work: the list then starts at that page.
  const page = Math.max(1, Math.floor(Number(one(sp.page))) || 1);
  const filter = { ...fixed, brand: one(sp.brand), rx: one(sp.rx), sort: one(sp.sort), min: one(sp.min), max: one(sp.max) };
  const [first, brands] = await Promise.all([loadProducts(filter, page), shopBrands(fixed?.category)]);
  const key = listKey(filter, page, vendorIds);
  const params = (patch: Record<string, string | undefined>) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...Object.fromEntries(Object.entries(sp).map(([k, v]) => [k, one(v)])), ...patch })) if (v) u.set(k, v);
    const s = u.toString();
    return s ? `${base}?${s}` : base;
  };
  return (
    <div>
      <ListingToolbar base={base} params={Object.fromEntries(Object.entries(sp).flatMap(([k, v]) => (one(v) ? [[k, one(v)!]] : [])))} brands={brands} stickyTop={stickyTop} />
      <p className="mb-3 text-xs text-ink-3">{first.total} product{first.total === 1 ? "" : "s"}{vendorIds ? " · prices from pharmacies near you" : " · set a location for local prices"}</p>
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
