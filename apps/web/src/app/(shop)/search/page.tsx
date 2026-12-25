import { InfiniteList } from "@/components/client/infinite-list";
import { SearchSuggestions } from "@/components/client/search-suggestions";
import { CategoryGrid } from "@/components/shop/category-tile";
import { ProductRail } from "@/components/shop/product-card";
import { SectionTitle } from "@/components/ui";
import { listKey } from "@/lib/lists/key";
import { loadProducts } from "@/lib/lists/shop";
import { deliveryEta, getLocation, servingVendorIds } from "@/lib/location";
import { categoryTree, listProducts } from "@medical/core";
import { SearchX } from "lucide-react";
import Link from "next/link";

export const metadata = { title: "Search", robots: { index: false } };

const TRENDING = ["Paracetamol", "Vitamin D3", "Thermometer", "Cough syrup", "Fever", "Condoms", "Sunscreen", "Glucometer"];

export default async function Search({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const q = ((Array.isArray(sp.q) ? sp.q[0] : sp.q) ?? "").trim().slice(0, 80);
  const vendorIds = await servingVendorIds(await getLocation());
  const [results, popular, eta, tree] = await Promise.all([
    q ? loadProducts({ q }, 1) : null,
    listProducts({ vendorIds, sort: "popular", pageSize: 24 }),
    deliveryEta(),
    q ? null : categoryTree(),
  ]);
  const key = listKey(q, vendorIds);
  const shown = new Set<string | number>(results?.items.map((p) => p.id));
  // Results first, then one row of recommended products (available nearby, not already shown).
  const recommended = popular.items.filter((p) => !shown.has(p.id) && p.available).slice(0, 12);

  return (
    <div>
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
              <p className="mt-1 text-sm text-ink-3">Try a medicine name, brand, composition (generic name) or symptom such as &ldquo;fever&rdquo;.</p>
            </div>
          )}
        </>
      ) : (
        <>
          <h1 className="mb-3 text-lg font-bold">Trending searches</h1>
          <div className="mb-6 flex flex-wrap gap-2">
            {TRENDING.map((t) => (
              <Link key={t} href={`/search?q=${encodeURIComponent(t)}`} className="rounded-full border border-line bg-white px-3.5 py-1.5 text-sm hover:border-brand-400 hover:bg-brand-50">{t}</Link>
            ))}
          </div>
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
