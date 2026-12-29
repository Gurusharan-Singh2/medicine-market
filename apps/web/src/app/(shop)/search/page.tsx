import { InfiniteList } from "@/components/client/infinite-list";
import { OpenLocationButton } from "@/components/client/open-location-button";
import { SearchLink, SearchSync } from "@/components/client/search-link";
import { SearchSuggestions } from "@/components/client/search-suggestions";
import { CategoryGrid } from "@/components/shop/category-tile";
import { ProductRail } from "@/components/shop/product-card";
import { SectionTitle } from "@/components/ui";
import { listKey } from "@/lib/lists/key";
import { loadProducts } from "@/lib/lists/shop";
import { deliveryEta, getLocation, servingVendorIds } from "@/lib/location";
import { trendingSearches } from "@/lib/trending";
import { categoryTree, listProducts } from "@medical/core";
import { FileUp, MapPin, SearchX } from "lucide-react";
import Link from "next/link";

export const metadata = { title: "Search", robots: { index: false } };

export default async function Search({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const q = ((Array.isArray(sp.q) ? sp.q[0] : sp.q) ?? "").trim().slice(0, 80);
  const loc = await getLocation();
  const vendorIds = await servingVendorIds(loc);
  const [results, popular, eta, tree, trending] = await Promise.all([
    q ? loadProducts({ q }, 1) : null,
    listProducts({ vendorIds, sort: "popular", pageSize: 24 }),
    deliveryEta(),
    q ? null : categoryTree(),
    q ? [] : trendingSearches(),
  ]);
  const key = listKey(q, vendorIds);
  const shown = new Set<string | number>(results?.items.map((p) => p.id));
  // Results first, then one row of recommended products (available nearby, not already shown).
  const recommended = popular.items.filter((p) => !shown.has(p.id) && p.available).slice(0, 12);

  return (
    <div>
      <SearchSync q={q} />
      {q ? (
        <>
          <SearchSuggestions q={q} />
          {results!.items.length ? (
            <>
              <h1 className="mb-3 text-lg font-bold">Showing results for &ldquo;{q}&rdquo;</h1>
              <InfiniteList key={key} id={key} first={results!} load={loadProducts.bind(null, { q })} placeholder="product" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7" end={`That is all ${results!.total} results`} />
            </>
          ) : (
            <div className="flex flex-col items-center py-10 text-center">
              <span className="mb-3 grid size-16 place-items-center rounded-full bg-bg-2 text-ink-3"><SearchX className="size-8" /></span>
              <h1 className="text-lg font-bold">No results for &ldquo;{q}&rdquo;</h1>
              <p className="mt-1 max-w-md text-sm text-ink-3">{loc ? `Nothing found for ${loc.label}. ` : ""}Check the spelling, or try a brand or a symptom such as &ldquo;fever&rdquo;.</p>
              <div className="mt-5 flex w-full max-w-sm flex-col gap-2.5 sm:flex-row sm:justify-center">
                <Link href="/prescriptions/upload" className="flex h-12 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-brand-600 px-4 text-[15px] font-bold text-white hover:bg-brand-700"><FileUp className="size-5" aria-hidden /> Upload prescription</Link>
                <OpenLocationButton className="flex h-12 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-brand-600 bg-white px-4 text-[15px] font-bold text-brand-700 hover:bg-brand-50"><MapPin className="size-5" aria-hidden /> {loc ? "Change location" : "Set location"}</OpenLocationButton>
              </div>
            </div>
          )}
        </>
      ) : (
        <>
          {trending.length > 0 && (
            <>
              <h1 className="mb-3 text-lg font-bold">Trending searches</h1>
              <div className="mb-6 flex flex-wrap gap-2">
                {trending.map((t) => <SearchLink key={t} term={t} className="rounded-full border border-line bg-white px-3.5 py-1.5 text-sm hover:border-brand-400 hover:bg-brand-50">{t}</SearchLink>)}
              </div>
            </>
          )}
          <h2 className="mb-3 text-lg font-bold">Browse categories</h2>
          <div className="mb-8">
            <CategoryGrid categories={tree!.top} />
          </div>
        </>
      )}
      {recommended.length > 0 && (
        <section className="mt-8">
          <SectionTitle title="Recommended for you" sub="Popular near you" href="/medicines" />
          <ProductRail items={recommended} eta={eta} />
        </section>
      )}
    </div>
  );
}
