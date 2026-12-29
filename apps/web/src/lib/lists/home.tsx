"use server";
import type { Chunk } from "@/components/client/infinite-list";
import { OfferSlider, type OfferSlide } from "@/components/client/offer-slider";
import { ProductGrid, ProductRail } from "@/components/shop/product-card";
import { CategoryGrid } from "@/components/shop/category-tile";
import { ArticleCard, DoctorCard, LabTestCard, PackageCard } from "@/components/shop/health-cards";
import { RecentlyViewed } from "@/components/shop/recently-viewed";
import { ServiceTiles } from "@/components/shop/service-tiles";
import { Card, SectionTitle } from "@/components/ui";
import { currentUser } from "@/lib/api";
import { deliveryEta, getLocation, servingVendorIds } from "@/lib/location";
import { getImages } from "@/lib/storefront";
import { inr } from "@/lib/utils";
import { bannerImage, bannerPhoto, cached, categoryTree, getSetting, homeSections, imageFor, listLabTests, listPosts, listProducts, searchDoctors, topSellingIds, type HomeSection, type HomeSectionType, type ProductCard } from "@medical/core";
import { banners, coupons, db, orderItems, orders } from "@medical/database";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { FileUp, ShieldCheck, Truck } from "lucide-react";
import type { ReactNode } from "react";

type Coupon = typeof coupons.$inferSelect;
interface Ctx {
  loc: Awaited<ReturnType<typeof getLocation>>;
  vendorIds: number[] | undefined;
  eta: string | undefined;
  offers: Coupon[];
  /** Products of the "top selling", "products" and "frequent" rows, by section id. */
  rows: Map<string, ProductCard[]>;
}

/** Phones show these in an order of their own: `[data-sec]` in globals.css. */
const PLACED: HomeSectionType[] = ["slider", "services", "categories"];

/** Sections sent with the page, and with each batch after it. */
const FIRST = 5;
const NEXT = 3;

/** Positions from here on are pages of the product feed, which follows the last section. 30 products fill whole rows of 2, 3, 5 and 6. */
const FEED = 1000;
const FEED_SIZE = 30;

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
  const [rows, images] = await Promise.all([
    cached("banners:active", 120, () => db.select().from(banners).where(eq(banners.active, true)).orderBy(banners.sortOrder)),
    getImages(),
  ]);
  return [
    ...rows.map((b) => ({ key: `b${b.id}`, title: b.title, subtitle: b.subtitle, cta: b.cta, href: b.href, tone: b.tone, image: bannerImage(images, b), customImage: !!images[`banner:${b.id}`] })),
    ...offers.map((c, i) => {
      const tone = ["amber", "blue", "teal", "pink"][i % 4]!;
      const own = images[`offer:${c.type}`];
      return {
        key: `c${c.id}`,
        title: c.type === "percent" ? `${Number(c.value)}% off` : `Flat ${inr(c.value)} off`,
        subtitle: `${c.description}${Number(c.minOrder) > 0 && !c.description.includes(String(Number(c.minOrder))) ? ` · Min order ${inr(c.minOrder)}` : ""}`,
        cta: "Use code",
        code: c.code,
        href: "/medicines",
        tone,
        image: own || bannerPhoto("/", tone),
        customImage: !!own,
      };
    }),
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
async function topSelling(ctx: Pick<Ctx, "vendorIds">, limit: number) {
  const ids = await topSellingIds(limit);
  const best = ids.length ? (await listProducts({ ids, vendorIds: ctx.vendorIds, pageSize: limit })).items.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)) : [];
  return best.length >= 4 ? best : (await listProducts({ vendorIds: ctx.vendorIds, pageSize: limit, sort: "popular" })).items;
}

const ROWS: HomeSectionType[] = ["topSelling", "products", "frequent"];

/**
 * The product rows up to the last of `sections`, where each product is shown once: a product of an earlier row is skipped in the later ones.
 * The rows come in batches while the customer scrolls, so each batch works out the rows before it again (the lists are cached).
 */
async function productRows(sections: HomeSection[], vendorIds: number[] | undefined) {
  const wanted = sections.filter((s) => ROWS.includes(s.type));
  const lists = await Promise.all(
    wanted.map((s) =>
      s.type === "topSelling" ? topSelling({ vendorIds }, s.limit) : listProducts({ category: s.type === "products" ? s.category : undefined, vendorIds, pageSize: 48, sort: "popular" }).then((r) => r.items),
    ),
  );
  const shown = new Set<number>();
  return new Map(
    wanted.map((s, i) => {
      const fresh = lists[i]!.filter((p) => !shown.has(p.id)).slice(0, s.limit);
      for (const p of fresh) shown.add(p.id);
      return [s.id, fresh];
    }),
  );
}

/** One renderer per section type. The order, titles and on/off switches come from Admin → Home page & themes. */
const SECTIONS: Record<HomeSectionType, (s: HomeSection, ctx: Ctx) => Promise<ReactNode> | ReactNode> = {
  slider: async (_s, ctx) => <OfferSlider slides={await slides(ctx.offers)} />,
  services: async () => <ServiceTiles services={(await getSetting("home")).services.filter((x) => x.enabled)} />,
  categories: async (s) => <Titled s={s}><CategoryGrid categories={(await categoryTree()).top} limit={s.limit} /></Titled>,
  topSelling: (s, ctx) => <Titled s={s} href="/medicines?sort=popular"><ProductRail items={ctx.rows.get(s.id) ?? []} eta={ctx.eta} /></Titled>,
  products: (s, ctx) => {
    const items = ctx.rows.get(s.id) ?? [];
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
  frequent: (s, ctx) => {
    const items = ctx.rows.get(s.id) ?? [];
    return items.length > 0 && <Titled s={s} href="/medicines"><ProductRail items={items} eta={ctx.eta} /></Titled>;
  },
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
    const tests = await listLabTests({ packages: false, popular: true, limit: s.limit });
    return tests.length > 0 && <Titled s={s} href="/lab-tests"><div className={RAIL}>{tests.map((t) => <LabTestCard key={t.id} test={t} />)}</div></Titled>;
  },
  packages: async (s) => {
    const packs = await listLabTests({ packages: true, limit: s.limit });
    return packs.length > 0 && <Titled s={s} href="/health-packages"><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{packs.map((t) => <PackageCard key={t.id} pack={t} />)}</div></Titled>;
  },
  doctors: async (s, ctx) => {
    const list = await searchDoctors({ point: ctx.loc, limit: s.limit });
    return list.length > 0 && <Titled s={s} href="/doctors"><div className={RAIL}>{list.map((d) => <DoctorCard key={d.id} doctor={d} />)}</div></Titled>;
  },
  articles: async (s) => {
    const posts = await listPosts({ limit: s.limit });
    return posts.length > 0 && <Titled s={s} href="/wellness"><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{posts.map((p) => <ArticleCard key={p.id} post={p} />)}</div></Titled>;
  },
  recent: (_s, ctx) => <RecentlyViewed eta={ctx.eta} place={ctx.loc ? `${ctx.loc.lat},${ctx.loc.lng}` : undefined} />,
  feed: () => null, // loaded page by page, see loadHomeSections
};

async function loadFeed(page: number): Promise<Chunk> {
  const [vendorIds, eta, home] = await Promise.all([getLocation().then(servingVendorIds), deliveryEta(), getSetting("home")]);
  const s = homeSections(home).at(-1)!;
  const { items, total } = s.enabled ? await listProducts({ vendorIds, page, pageSize: FEED_SIZE }) : { items: [], total: 0 };
  if (!items.length) return { items: [], next: null };
  const grid = <ProductGrid items={items} eta={eta} className="grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6" />;
  // Pages after the first continue the same grid: same gap between them as between rows.
  const node = page === 1 ? <Titled s={s} href="/medicines">{grid}</Titled> : <div className="!mt-3">{grid}</div>;
  return { items: [{ id: `feed-${page}`, node }], next: page * FEED_SIZE < total ? FEED + page + 1 : null };
}

/** Home page sections from position `at`: the first few with the page, the rest while the customer scrolls, then the product feed. */
export async function loadHomeSections(at: number): Promise<Chunk> {
  const from = z.number().int().min(0).max(100_000).parse(at);
  if (from > FEED) return loadFeed(from - FEED);
  const loc = await getLocation();
  const [vendorIds, eta, home] = await Promise.all([servingVendorIds(loc), deliveryEta(), getSetting("home")]);
  const enabled = homeSections(home).filter((s) => s.enabled && s.type !== "feed");
  const to = from + (from ? NEXT : FIRST);
  const part = enabled.slice(from, to);
  const offers = part.some((s) => s.type === "slider")
    ? await cached("coupons:home", 60, () => db.select().from(coupons).where(eq(coupons.active, true)).limit(4))
    : [];
  const rows = part.some((s) => ROWS.includes(s.type)) ? await productRows(enabled.slice(0, to), vendorIds) : new Map<string, ProductCard[]>();
  const ctx: Ctx = { loc, vendorIds, eta, offers, rows };
  const nodes = await Promise.all(part.map((s) => SECTIONS[s.type](s, ctx)));
  return { items: part.map((s, i) => ({ id: s.id, node: nodes[i] && PLACED.includes(s.type) ? <div data-sec={s.type}>{nodes[i]}</div> : nodes[i] })).filter((x) => x.node), next: to < enabled.length ? to : FEED + 1 };
}
