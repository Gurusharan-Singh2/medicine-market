import { Listing, type SP } from "@/components/shop/listing";
import { CategoryIcon } from "@/components/shop/icons";
import { getLocation, servingVendorIds } from "@/lib/location";
import { cn, inr, SITE_URL, BRAND } from "@/lib/utils";
import { categoryTree, listProducts, resolveArea } from "@medical/core";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const c = (await categoryTree()).all.find((x) => x.slug === slug);
  return c ? { title: `Buy ${c.name} online`, description: `Shop ${c.name.toLowerCase()} from licensed pharmacies near you with fast delivery. Compare prices and offers.`, alternates: { canonical: `/medicines/category/${slug}` } } : {};
}

/**
 * Category page: sticky left rail (sub-categories, or all categories when there are none) + product grid,
 * followed by SEO copy and a price list.
 */
export default async function Category({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<SP> }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const tree = await categoryTree();
  const c = tree.all.find((x) => x.slug === slug);
  if (!c) notFound();
  const parent = c.parentId ? tree.all.find((x) => x.id === c.parentId) ?? null : null;
  const group = parent ?? c;
  const children = tree.childrenOf(group.id);
  // Sidebar: "All <group>" + its sub-categories; categories without children show the full top-level list.
  const rail = children.length ? [{ ...group, name: `All ${group.name}` }, ...children] : tree.top;

  const loc = await getLocation();
  const [top, area] = await Promise.all([listProducts({ category: slug, vendorIds: await servingVendorIds(loc), pageSize: 10 }), loc ? resolveArea(loc) : null]);
  const city = area?.city.name ?? "India";
  const crumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [{ "@type": "ListItem", position: 1, name: "Medicines", item: `${SITE_URL}/medicines` }, ...(parent ? [{ "@type": "ListItem", position: 2, name: parent.name, item: `${SITE_URL}/medicines/category/${parent.slug}` }] : []), { "@type": "ListItem", position: parent ? 3 : 2, name: c.name, item: `${SITE_URL}/medicines/category/${c.slug}` }],
  };

  return (
    <div className="-mx-4 md:mx-0">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(crumbs) }} />
      <div className="border-y border-line bg-white md:rounded-card md:border">
        <div className="flex items-center justify-between rounded-t-card border-b border-line px-4 py-3">
          <h1 className="text-base font-bold sm:text-lg">{group.name}</h1>
          <nav className="hidden text-xs text-ink-3 sm:block" aria-label="Breadcrumb">
            <Link href="/medicines">Medicines</Link>{parent && <> / <Link href={`/medicines/category/${parent.slug}`}>{parent.name}</Link></>} / <span className="text-ink-2">{c.name}</span>
          </nav>
        </div>
        <div className="grid grid-cols-[84px_1fr] md:grid-cols-[150px_1fr]">
          <nav aria-label="Categories" className="no-scrollbar sticky top-[118px] max-h-[calc(100dvh-118px)] self-start overflow-y-auto border-r border-line md:top-[106px] md:max-h-[calc(100dvh-106px)]">
            <ul>
              {rail.map((r) => {
                const active = r.slug === slug;
                return (
                  <li key={r.id}>
                    <Link href={`/medicines/category/${r.slug}`} aria-current={active ? "page" : undefined} className={cn("relative flex flex-col items-center gap-1.5 px-1.5 py-3 text-center", active ? "bg-brand-50/60" : "hover:bg-bg-2")}>
                      {active && <span className="absolute inset-y-2 right-0 w-1 rounded-l bg-brand-600" />}
                      <span className="grid size-12 place-items-center rounded-xl md:size-14" style={{ background: r.color }}>
                        <CategoryIcon name={r.icon} className="size-6 text-ink-2" />
                      </span>
                      <span className={cn("line-clamp-3 text-[11px] leading-tight md:text-xs", active ? "font-bold text-ink" : "text-ink-2")}>{r.name}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="min-w-0 bg-bg-2/60 p-2.5 md:p-4">
            <Listing base={`/medicines/category/${slug}`} sp={sp} fixed={{ category: slug }} grid="grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5" stickyTop="top-[118px] md:top-[106px]" />
          </div>
        </div>
      </div>

      <section className="mt-6 grid gap-6 px-4 md:grid-cols-2 md:px-0">
        <div>
          <h2 className="text-lg font-bold">Buy {c.name} online in {city}</h2>
          <div className="mt-2 space-y-2 text-sm leading-relaxed text-ink-2">
            <p>Order {c.name.toLowerCase()} on {BRAND} from licensed pharmacies near you. Prices and availability shown are from stores that deliver to your location, and orders are usually delivered within minutes.</p>
            <p>Every product is dispensed by a verified retail pharmacy. Items marked <b>Rx</b> need a valid prescription, which a pharmacist checks before dispatch. Always read the label and follow your doctor&apos;s or pharmacist&apos;s advice.</p>
            {c.slug.includes("sexual") || parent?.slug === "sexual-wellness" ? <p>All sexual wellness orders are delivered in discreet packaging, and product names are not shown to delivery partners.</p> : null}
          </div>
        </div>
        {top.items.length > 0 && (
          <div>
            <h2 className="text-lg font-bold">{c.name} price list</h2>
            <table className="mt-2 w-full overflow-hidden rounded-card border border-line bg-white text-sm">
              <thead className="bg-bg-2 text-left text-xs uppercase text-ink-3"><tr><th className="px-3 py-2">Product</th><th className="px-3 py-2 text-right">Price</th></tr></thead>
              <tbody className="divide-y divide-line">
                {top.items.map((p) => (
                  <tr key={p.id}><td className="px-3 py-2"><Link className="hover:text-brand-600" href={`/medicine/${p.slug}`}>{p.name}</Link> <span className="text-xs text-ink-3">· {p.packSize}</span></td><td className="px-3 py-2 text-right font-semibold">{inr(p.price ?? p.mrp)}</td></tr>
                ))}
              </tbody>
            </table>
            <p className="mt-1 text-xs text-ink-3">Prices as of today from pharmacies near your location; MRP shown where unavailable.</p>
          </div>
        )}
      </section>
    </div>
  );
}
