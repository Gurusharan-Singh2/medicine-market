import { OfferSlider, type OfferSlide } from "@/components/client/offer-slider";
import { ProductRail } from "@/components/shop/product-card";
import { CategoryGrid } from "@/components/shop/category-tile";
import { ArticleCard, DoctorCard, LabTestCard, PackageCard } from "@/components/shop/health-cards";
import { RecentlyViewed } from "@/components/shop/recently-viewed";
import { ServiceTiles } from "@/components/shop/service-tiles";
import { ThemeSection } from "@/components/shop/theme-section";
import { Card, SectionTitle } from "@/components/ui";
import { currentUser } from "@/lib/api";
import { deliveryEta, getLocation, servingVendorIds } from "@/lib/location";
import { getActiveTheme, getImages } from "@/lib/storefront";
import { BRAND, inr } from "@/lib/utils";
import { bannerImage, categoryTree, getSetting, imageFor, listLabTests, listPosts, listProducts, searchDoctors, topSellingIds, type HomeSection, type HomeSectionType } from "@medical/core";
import { banners, coupons, db, orderItems, orders } from "@medical/database";
import { and, desc, eq } from "drizzle-orm";
import { FileUp, ShieldCheck, Truck } from "lucide-react";
import { Fragment, type ReactNode } from "react";

type Coupon = typeof coupons.$inferSelect;
interface Ctx {
  loc: Awaited<ReturnType<typeof getLocation>>;
  vendorIds: number[] | undefined;
  eta: number | undefined;
  offers: Coupon[];
}

const RAIL = "no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 py-1 md:scroll-px-0";

function Titled({ s, href, children }: { s: HomeSection; href?: string; children: ReactNode }) {
  return (
    <section>
      {s.title && <SectionTitle title={s.title} sub={s.sub || undefined} href={href} />}
      {children}
    </section>
  );
}

async function slides(offers: Coupon[]): Promise<OfferSlide[]> {
  const [rows, images] = await Promise.all([db.select().from(banners).where(eq(banners.active, true)).orderBy(banners.sortOrder), getImages()]);
  return [
    ...rows.map((b) => ({ key: `b${b.id}`, title: b.title, subtitle: b.subtitle, cta: b.cta, href: b.href, tone: b.tone, image: bannerImage(images, b) })),
    ...offers.map((c, i) => ({
      key: `c${c.id}`,
      title: c.type === "percent" ? `${Number(c.value)}% off` : `Flat ${inr(c.value)} off`,
      subtitle: `${c.description}${Number(c.minOrder) > 0 ? ` · Min order ${inr(c.minOrder)}` : ""}`,
      cta: "Use code",
      code: c.code,
      href: "/medicines",
      tone: ["amber", "blue", "teal"][i % 3]!,
      image: imageFor(images, `offer:${c.type}`) ?? "/banners/offer-flat.svg",
    })),
  ];
}

/** Products from the customer's delivered orders. */
async function reorderItems(ctx: Ctx, limit: number) {
  const user = await currentUser();
  if (!user) return [];
  const rows = await db
    .selectDistinct({ productId: orderItems.productId })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(and(eq(orders.userId, user.id), eq(orders.status, "delivered")))
    .orderBy(desc(orderItems.productId))
    .limit(limit);
  return rows.length ? (await listProducts({ ids: rows.map((r) => r.productId), vendorIds: ctx.vendorIds, pageSize: limit })).items : [];
}

/** Most units sold in the last 30 days; popular products on a fresh database. */
async function topSelling(ctx: Ctx, limit: number) {
  const ids = await topSellingIds(limit);
  const best = ids.length ? (await listProducts({ ids, vendorIds: ctx.vendorIds, pageSize: limit })).items.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)) : [];
  return best.length >= 4 ? best : (await listProducts({ vendorIds: ctx.vendorIds, pageSize: limit, sort: "popular" })).items;
}

/** One renderer per section type. The order, titles and on/off switches come from Admin → Home page & themes. */
const SECTIONS: Record<HomeSectionType, (s: HomeSection, ctx: Ctx) => Promise<ReactNode> | ReactNode> = {
  slider: async (_s, ctx) => <OfferSlider slides={await slides(ctx.offers)} />,
  services: async () => <ServiceTiles services={(await getSetting("home")).services.filter((x) => x.enabled)} />,
  categories: async (s) => <Titled s={s}><CategoryGrid categories={(await categoryTree()).top} limit={s.limit} /></Titled>,
  topSelling: async (s, ctx) => <Titled s={s} href="/medicines?sort=popular"><ProductRail items={await topSelling(ctx, s.limit)} eta={ctx.eta} /></Titled>,
  products: async (s, ctx) => {
    const { items } = await listProducts({ category: s.category, vendorIds: ctx.vendorIds, pageSize: s.limit });
    return items.length > 0 && <Titled s={s} href={`/medicines/category/${s.category}`}><ProductRail items={items} eta={ctx.eta} /></Titled>;
  },
  deals: async (s, ctx) => {
    const items = (await listProducts({ vendorIds: ctx.vendorIds, pageSize: 24, sort: "discount" })).items.filter((p) => p.available && p.discountPct > 0).slice(0, s.limit);
    return items.length > 0 && <Titled s={s} href="/medicines?sort=discount"><ProductRail items={items} eta={ctx.eta} /></Titled>;
  },
  reorder: async (s, ctx) => {
    const items = await reorderItems(ctx, s.limit);
    return items.length > 0 && <Titled s={s} href="/account/orders"><ProductRail items={items} eta={ctx.eta} /></Titled>;
  },
  frequent: async (s, ctx) => <Titled s={s} href="/medicines"><ProductRail items={(await listProducts({ vendorIds: ctx.vendorIds, pageSize: s.limit, sort: "popular" })).items} eta={ctx.eta} /></Titled>,
  trust: () => (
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
  ),
  labTests: async (s) => {
    const tests = (await listLabTests({ packages: false })).filter((t) => t.popular).slice(0, s.limit);
    return tests.length > 0 && <Titled s={s} href="/lab-tests"><div className={RAIL}>{tests.map((t) => <LabTestCard key={t.id} test={t} />)}</div></Titled>;
  },
  packages: async (s) => {
    const packs = (await listLabTests({ packages: true })).slice(0, s.limit);
    return packs.length > 0 && <Titled s={s} href="/health-packages"><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{packs.map((t) => <PackageCard key={t.id} pack={t} />)}</div></Titled>;
  },
  doctors: async (s, ctx) => {
    const list = (await searchDoctors({ point: ctx.loc })).slice(0, s.limit);
    return list.length > 0 && <Titled s={s} href="/doctors"><div className={RAIL}>{list.map((d) => <DoctorCard key={d.id} doctor={d} />)}</div></Titled>;
  },
  articles: async (s) => {
    const posts = await listPosts({ limit: s.limit });
    return posts.length > 0 && <Titled s={s} href="/wellness"><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{posts.map((p) => <ArticleCard key={p.id} post={p} />)}</div></Titled>;
  },
  recent: () => <RecentlyViewed />,
};

export default async function Home() {
  const loc = await getLocation();
  const [vendorIds, eta, home, { theme }, offers] = await Promise.all([servingVendorIds(loc), deliveryEta(), getSetting("home"), getActiveTheme(), db.select().from(coupons).where(eq(coupons.active, true)).limit(4)]);
  const ctx: Ctx = { loc, vendorIds, eta, offers };
  const enabled = home.sections.filter((s) => s.enabled);
  const blocks = await Promise.all(enabled.map((s) => SECTIONS[s.type](s, ctx)));

  return (
    <div className="space-y-8">
      {theme && <ThemeSection theme={theme} vendorIds={vendorIds} offers={offers} />}
      {!loc && (
        <Card className="flex items-center justify-between gap-3 border-brand-200 bg-brand-50 p-3 text-sm">
          <span>Set your delivery location to see prices and availability from pharmacies near you.</span>
        </Card>
      )}
      {enabled.map((s, i) => <Fragment key={s.id}>{blocks[i]}</Fragment>)}
      <p className="text-center text-xs text-ink-3">{BRAND} is a temporary brand name. All businesses, people and products shown are fictional demo data.</p>
    </div>
  );
}
