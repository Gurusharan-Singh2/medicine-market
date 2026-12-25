import { OfferSlider, type OfferSlide } from "@/components/client/offer-slider";
import { ProductRail } from "@/components/shop/product-card";
import { CategoryIcon } from "@/components/shop/icons";
import { RecentlyViewed } from "@/components/shop/recently-viewed";
import { Badge, Card, SectionTitle } from "@/components/ui";
import { currentUser } from "@/lib/api";
import { deliveryEta, getLocation, servingVendorIds } from "@/lib/location";
import { BRAND, inr } from "@/lib/utils";
import { categoryTree, listLabTests, listPosts, listProducts, searchDoctors, topSellingIds } from "@medical/core";
import { banners, coupons, db, orderItems, orders } from "@medical/database";
import { and, desc, eq } from "drizzle-orm";
import { FileUp, FlaskConical, Pill, ShieldCheck, Stethoscope, Truck } from "lucide-react";
import Link from "next/link";


export default async function Home() {
  const loc = await getLocation();
  const vendorIds = await servingVendorIds(loc);
  const user = await currentUser();
  const rail = (category?: string, sort?: "popular" | "discount") => listProducts({ category, vendorIds, pageSize: 12, sort }).then((r) => r.items);
  const [tree, bannerRows, popular, essentials, personal, diabetes, vitamins, baby, ayur, sexual, tests, packages, doctors, posts, offers, eta, bestIds, deals] = await Promise.all([
    categoryTree(),
    db.select().from(banners).where(eq(banners.active, true)).orderBy(banners.sortOrder),
    rail(undefined, "popular"),
    rail("first-aid"),
    rail("personal-care"),
    rail("diabetes-care"),
    rail("vitamins-supplements"),
    rail("baby-mother-care"),
    rail("ayurveda"),
    rail("sexual-wellness"),
    listLabTests({ packages: false }),
    listLabTests({ packages: true }),
    searchDoctors({ point: loc }),
    listPosts({ limit: 4 }),
    db.select().from(coupons).where(eq(coupons.active, true)).limit(4),
    deliveryEta(),
    topSellingIds(12),
    listProducts({ vendorIds, pageSize: 24, sort: "discount" }).then((r) => r.items.filter((p) => p.available && p.discountPct > 0).slice(0, 12)),
  ]);
  // Top selling = most units sold in the last 30 days; falls back to popular products on a fresh database.
  const bestRows = bestIds.length ? (await listProducts({ ids: bestIds, vendorIds, pageSize: 12 })).items.sort((a, b) => bestIds.indexOf(a.id) - bestIds.indexOf(b.id)) : [];
  const topSelling = bestRows.length >= 4 ? bestRows : popular;
  const slides: OfferSlide[] = [
    ...bannerRows.map((b) => ({ key: `b${b.id}`, title: b.title, subtitle: b.subtitle, cta: b.cta, href: b.href, tone: b.tone })),
    { key: "sw", title: "Sexual wellness", subtitle: "Condoms, lubricants, pregnancy tests & intimate care", cta: "Explore", href: "/medicines/category/sexual-wellness", tone: "pink" },
    ...offers.map((c, i) => ({
      key: `c${c.id}`,
      title: c.type === "percent" ? `${Number(c.value)}% off` : `Flat ${inr(c.value)} off`,
      subtitle: `${c.description}${Number(c.minOrder) > 0 ? ` · Min order ${inr(c.minOrder)}` : ""}`,
      cta: "Use code",
      code: c.code,
      href: `/medicines`,
      tone: ["amber", "blue", "teal"][i % 3]!,
    })),
  ];
  const cats = tree.top;
  let reorder: { productId: number }[] = [];
  if (user) {
    reorder = await db
      .selectDistinct({ productId: orderItems.productId })
      .from(orderItems)
      .innerJoin(orders, eq(orders.id, orderItems.orderId))
      .where(and(eq(orders.userId, user.id), eq(orders.status, "delivered")))
      .orderBy(desc(orderItems.productId))
      .limit(12);
  }
  const reorderItems = reorder.length ? (await listProducts({ ids: reorder.map((r) => r.productId), vendorIds, pageSize: 12 })).items : [];

  return (
    <div className="space-y-8">
      {!loc && (
        <Card className="flex items-center justify-between gap-3 border-brand-200 bg-brand-50 p-3 text-sm">
          <span>Set your delivery location to see prices and availability from pharmacies near you.</span>
        </Card>
      )}
      <OfferSlider slides={slides} />

      <section className="grid grid-cols-4 gap-2 sm:gap-3" aria-label="Services">
        {[
          { href: "/medicines", label: "Medicines", icon: Pill, bg: "bg-brand-50 text-brand-600" },
          { href: "/lab-tests", label: "Lab tests", icon: FlaskConical, bg: "bg-teal-50 text-teal-600" },
          { href: "/doctors", label: "Doctors", icon: Stethoscope, bg: "bg-info-bg text-info" },
          { href: "/prescriptions/upload", label: "Upload Rx", icon: FileUp, bg: "bg-warn-bg text-warn" },
        ].map((s) => (
          <Link key={s.href} href={s.href} className="flex flex-col items-center gap-1.5 rounded-card border border-line bg-white p-3 text-center shadow-card">
            <span className={`grid size-11 place-items-center rounded-xl ${s.bg}`}>
              <s.icon className="size-6" />
            </span>
            <span className="text-xs font-semibold sm:text-sm">{s.label}</span>
          </Link>
        ))}
      </section>

      <section>
        <SectionTitle title="Shop by category" href="/categories" />
        <div className="grid grid-cols-4 gap-2.5 sm:grid-cols-6 lg:grid-cols-10">
          {cats.slice(0, 12).map((c) => (
            <Link key={c.id} href={`/medicines/category/${c.slug}`} className="flex flex-col items-center gap-1.5 text-center lg:[&:nth-child(n+11)]:hidden">
              <span className="grid aspect-square w-full place-items-center rounded-2xl" style={{ background: c.color }}>
                <CategoryIcon name={c.icon} className="size-7 text-ink-2" />
              </span>
              <span className="line-clamp-2 text-[11px] font-medium leading-tight sm:text-xs">{c.name}</span>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <SectionTitle title="Top selling" sub="Most ordered in the last 30 days" href="/medicines?sort=popular" />
        <ProductRail items={topSelling} eta={eta} />
      </section>
      {sexual.length > 0 && (
        <section>
          <SectionTitle title="Sexual wellness" sub="Condoms, lubricants, tests & intimate care" href="/medicines/category/sexual-wellness" />
          <ProductRail items={sexual} eta={eta} />
        </section>
      )}
      {deals.length > 0 && (
        <section>
          <SectionTitle title="Top offers" sub="Biggest discounts near you" href="/medicines?sort=discount" />
          <ProductRail items={deals} eta={eta} />
        </section>
      )}

      {reorderItems.length > 0 && (
        <section>
          <SectionTitle title="Reorder your medicines" sub="From your previous orders" href="/account/orders" cta="Orders" />
          <ProductRail items={reorderItems} eta={eta} />
        </section>
      )}
      <section>
        <SectionTitle title="Frequently purchased" href="/medicines" />
        <ProductRail items={popular} eta={eta} />
      </section>

      <section className="grid gap-3 sm:grid-cols-3">
        {[
          { icon: ShieldCheck, t: "Licensed pharmacies only", d: "Retail drug licence verified before activation" },
          { icon: FileUp, t: "Pharmacist-verified prescriptions", d: "Rx medicines dispatch only after verification" },
          { icon: Truck, t: "Fast local delivery", d: "From the nearest pharmacy with stock" },
        ].map((x) => (
          <Card key={x.t} className="flex items-start gap-3 p-3">
            <x.icon className="mt-0.5 size-5 text-brand-600" />
            <div>
              <div className="text-sm font-semibold">{x.t}</div>
              <div className="text-xs text-ink-3">{x.d}</div>
            </div>
          </Card>
        ))}
      </section>

      {[
        ["Healthcare essentials", "first-aid", essentials],
        ["Diabetes care", "diabetes-care", diabetes],
        ["Vitamins & supplements", "vitamins-supplements", vitamins],
        ["Personal care", "personal-care", personal],
        ["Baby & mother care", "baby-mother-care", baby],
        ["Ayurveda", "ayurveda", ayur],
      ].map(([title, slug, items]) => (
        <section key={slug as string}>
          <SectionTitle title={title as string} href={`/medicines/category/${slug}`} />
          <ProductRail items={items as typeof popular} eta={eta} />
        </section>
      ))}

      <section>
        <SectionTitle title="Popular lab tests" href="/lab-tests" sub="Home sample collection available" />
        <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4">
          {tests.filter((t) => t.popular).map((t) => (
            <Link key={t.id} href={`/lab-tests/${t.slug}`} className="w-56 shrink-0 rounded-card border border-line bg-white p-3 shadow-card">
              <div className="line-clamp-2 min-h-10 text-sm font-semibold">{t.name}</div>
              <div className="mt-1 text-xs text-ink-3">{t.parameters} parameter{t.parameters > 1 ? "s" : ""} · Report in {t.reportHours}h</div>
              <div className="mt-2 text-sm font-bold">{t.minPrice ? `From ${inr(t.minPrice)}` : inr(t.mrp)}</div>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <SectionTitle title="Health checkup packages" href="/health-packages" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {packages.slice(0, 3).map((t) => (
            <Link key={t.id} href={`/lab-tests/${t.slug}`} className="rounded-card border border-line bg-gradient-to-br from-teal-50 to-white p-4 shadow-card">
              <Badge tone="teal">{t.includes?.length ?? 0} tests · {t.parameters} parameters</Badge>
              <div className="mt-2 font-bold">{t.name}</div>
              <div className="mt-1 text-sm">
                <span className="font-bold">{t.minPrice ? inr(t.minPrice) : inr(t.mrp)}</span> <span className="text-xs text-ink-3 line-through">{inr(t.mrp)}</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <SectionTitle title="Find doctors near you" href="/doctors" />
        <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4">
          {doctors.slice(0, 8).map((d) => (
            <Link key={d.id} href={`/doctor/${d.slug}`} className="w-60 shrink-0 rounded-card border border-line bg-white p-3 shadow-card">
              <div className="flex items-center gap-3">
                <span className="grid size-11 place-items-center rounded-full bg-info-bg font-bold text-info">{d.name.replace("Dr. ", "").slice(0, 1)}</span>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">{d.name}</div>
                  <div className="truncate text-xs text-ink-3">{d.specialization} · {d.experienceYears} yrs</div>
                </div>
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-ink-2">
                <span>{inr(d.fee)} consultation</span>
                {d.distanceKm !== null && <span>{d.distanceKm} km</span>}
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section>
        <SectionTitle title="Wellness reads" href="/wellness" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {posts.map((p) => (
            <Link key={p.id} href={`/wellness/${p.slug}`} className="rounded-card border border-line bg-white p-3 shadow-card">
              <Badge tone="green">{p.category}</Badge>
              <div className="mt-2 line-clamp-2 text-sm font-semibold">{p.title}</div>
              <p className="mt-1 line-clamp-2 text-xs text-ink-3">{p.excerpt}</p>
            </Link>
          ))}
        </div>
      </section>

      <RecentlyViewed />
      <p className="text-center text-xs text-ink-3">{BRAND} is a temporary brand name. All businesses, people and products shown are fictional demo data.</p>
    </div>
  );
}
