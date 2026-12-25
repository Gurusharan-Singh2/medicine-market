import { CategoryIcon } from "@/components/shop/icons";
import { getImages } from "@/lib/storefront";
import { cn, inr } from "@/lib/utils";
import { categoryTree, imageFor, listProducts, type StoreTheme } from "@medical/core";
import type { coupons } from "@medical/database";
import { ChevronRight, LayoutGrid, TicketPercent } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";

const categoryOf = (href: string) => href.match(/^\/medicines\/category\/([a-z0-9-]+)/)?.[1];

/** "Up to N% off", from the best discount actually on sale nearby. Nothing when it is too small to mention. */
async function bestOffer(category: string, vendorIds: number[] | undefined) {
  const { items } = await listProducts({ category, vendorIds, pageSize: 24, sort: "discount" });
  const best = Math.max(0, ...items.filter((p) => p.available).map((p) => p.discountPct));
  return best >= 5 ? `Up to ${best}% off` : "";
}

/** Festival block at the top of the home page: full-bleed under the matching header on phones, a rounded panel on desktop. */
export async function ThemeSection({ theme: t, vendorIds, offers }: { theme: StoreTheme; vendorIds: number[] | undefined; offers: (typeof coupons.$inferSelect)[] }) {
  const [images, tree] = await Promise.all([getImages(), categoryTree()]);
  const tiles = await Promise.all(
    t.tiles.map(async (x) => {
      const cat = categoryOf(x.href);
      return { ...x, image: x.image || (cat && imageFor(images, `category:${cat}`)) || "/health/services/medicines.svg", tag: x.tag || (cat ? await bestOffer(cat, vendorIds) : "") };
    }),
  );
  const vars = { "--theme-from": t.colors.from, "--theme-to": t.colors.to, "--theme-card": t.colors.card, "--theme-accent": t.colors.accent } as CSSProperties;
  return (
    <section aria-label={t.name} style={vars} className="-mx-4 -mt-4 overflow-hidden rounded-b-3xl bg-gradient-to-b from-[var(--theme-from)] to-[var(--theme-to)] pb-5 text-white md:mx-0 md:mt-0 md:rounded-3xl md:p-5">
      <nav aria-label="Categories" className="no-scrollbar flex gap-1 overflow-x-auto px-2 md:hidden">
        <span className="flex shrink-0 flex-col items-center gap-1 border-b-[3px] border-white px-3 pb-2 pt-1 text-xs font-bold" aria-current="page"><LayoutGrid className="size-6" aria-hidden /> All</span>
        {tree.top.map((c) => (
          <Link key={c.id} href={`/medicines/category/${c.slug}`} className="flex shrink-0 flex-col items-center gap-1 whitespace-nowrap border-b-[3px] border-transparent px-3 pb-2 pt-1 text-xs font-semibold">
            <CategoryIcon name={c.icon} className="size-6" /> {c.name}
          </Link>
        ))}
      </nav>

      <Link href={t.href} className="group relative block overflow-hidden border-y-2 border-[var(--theme-accent)] bg-[var(--theme-card)] md:rounded-2xl md:border-2">
        {t.art && (
          <>
            {/* eslint-disable @next/next/no-img-element -- static SVG or an admin upload already sized for this spot */}
            <img src={t.art} alt="" width={280} height={200} className="absolute bottom-0 left-0 h-full w-[25%] md:w-[31%] object-contain object-left-bottom" />
            <img src={t.art} alt="" width={280} height={200} className="absolute bottom-0 right-0 h-full w-[25%] md:w-[31%] -scale-x-100 object-contain object-left-bottom" />
            {/* eslint-enable @next/next/no-img-element */}
          </>
        )}
        <div className="relative mx-auto flex min-h-36 w-[54%] md:w-[52%] flex-col items-center justify-center py-3 text-center md:min-h-48">
          <h2 className="font-serif text-[26px] font-bold leading-[1.05] text-[var(--theme-accent)] drop-shadow-[0_2px_3px_rgb(0_0_0/0.35)] md:text-5xl">{t.title}</h2>
          {t.subtitle && <p className="mt-1.5 max-w-[170px] text-xs leading-snug md:mt-2 md:max-w-none md:text-base">{t.subtitle}</p>}
          {t.cta && <span className="mt-2.5 hidden rounded-full bg-white px-5 py-2.5 text-sm font-bold text-ink transition-transform group-hover:scale-105 md:inline-block">{t.cta}</span>}
        </div>
      </Link>

      {t.showCoupons && offers.length > 0 && (
        <ul aria-label="Offers" className="no-scrollbar mt-3.5 flex gap-2.5 overflow-x-auto px-4 md:mt-4 md:justify-center md:px-0">
          {offers.map((c) => (
            <li key={c.id} className="flex shrink-0 items-center gap-2 rounded-full border border-[var(--theme-accent)] bg-black/20 py-1.5 pl-2.5 pr-4 text-[13px] md:text-sm">
              <TicketPercent className="size-5 text-[var(--theme-accent)]" aria-hidden />
              <span><b>{c.type === "percent" ? `${Number(c.value)}% off` : `${inr(c.value)} off`}</b> with code <b className="tracking-wide text-[var(--theme-accent)]">{c.code}</b></span>
            </li>
          ))}
        </ul>
      )}

      {tiles.length > 0 && (
        <div className="mt-3.5 grid grid-cols-3 gap-2.5 px-4 md:mt-4 md:grid-cols-5 md:gap-3 md:px-0">
          {tiles.map((x, i) => {
            const tall = i === 0 && tiles.length === 5;
            return (
              <Link key={i} href={x.href} className={cn("group flex flex-col items-center overflow-hidden rounded-2xl bg-black/25 text-center transition duration-200 hover:bg-black/35 active:scale-[0.97]", tall && "row-span-2 md:row-span-1")}>
                {x.tag ? <span className="rounded-b-lg bg-[var(--theme-accent)] px-2 py-0.5 text-[11px] font-extrabold text-ink md:text-xs">{x.tag}</span> : <span className="h-[20px]" />}
                <span className="mt-1.5 line-clamp-2 min-h-8 px-1.5 text-[13px] font-bold leading-4 md:min-h-0 md:text-base md:leading-5">{x.title}</span>
                <span className={cn("mt-auto flex w-full items-end justify-center px-2 pb-2 pt-1.5", tall && "flex-1 items-center md:items-end")}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- static SVG or an admin upload */}
                  <img src={x.image} alt="" width={120} height={120} className={cn("size-[76px] object-contain transition-transform duration-300 group-hover:scale-105 md:size-28", tall && "size-[104px]")} />
                </span>
              </Link>
            );
          })}
        </div>
      )}

      {t.promo.enabled && (
        <Link href={t.promo.href} className="mx-4 mt-2.5 flex items-center gap-3 rounded-2xl bg-[var(--theme-card)] p-3 transition active:scale-[0.985] md:mx-0 md:mt-3 md:px-5">
          {/* eslint-disable-next-line @next/next/no-img-element -- static SVG or an admin upload */}
          {t.promo.image && <img src={t.promo.image} alt="" width={56} height={56} className="size-12 shrink-0 object-contain md:size-14" />}
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-bold leading-tight md:text-lg">{t.promo.title}</span>
            {t.promo.text && <span className="mt-0.5 block text-xs leading-snug opacity-90 md:text-sm">{t.promo.text}</span>}
          </span>
          <span className="flex shrink-0 items-center gap-0.5 rounded-full bg-white py-2 pl-4 pr-2.5 text-[13px] font-bold text-ink">{t.promo.cta || "Open"} <ChevronRight className="size-4" aria-hidden /></span>
        </Link>
      )}
    </section>
  );
}
