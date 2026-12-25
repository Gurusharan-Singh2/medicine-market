import { Snow } from "@/components/shop/snow";
import { getImages } from "@/lib/storefront";
import { cn } from "@/lib/utils";
import { categoryTree, imageFor, listProducts, themeLook, type StoreTheme } from "@medical/core";
import Link from "next/link";
import type { CSSProperties } from "react";

const categoryOf = (href: string) => href.match(/^\/medicines\/category\/([a-z0-9-]+)/)?.[1];

/** Best discount (%) actually on sale nearby. 0 when it is too small to mention. */
async function bestOffer(category: string, vendorIds: number[] | undefined) {
  const { items } = await listProducts({ category, vendorIds, pageSize: 24, sort: "discount" });
  const best = Math.max(0, ...items.filter((p) => p.available).map((p) => p.discountPct));
  return best >= 5 ? best : 0;
}

/** The tags hang a little crooked, at two heights. */
const HANG = ["pt-2.5 -rotate-[2.5deg]", "pt-[18px] rotate-2", "pt-2.5 -rotate-[1.5deg]", "pt-[18px] rotate-[2.5deg]"];
const TINT = ["#fff3d9", "#e6f3fa", "#ffe9ee", "#e7f5e8"];
const MAX_TAGS = HANG.length;

/**
 * Festival block at the top of the home page, full-bleed under the matching header: a title and category tags hanging from a string.
 * Phones only, and kept short (about 200px) so that the shop itself starts on the first screen.
 */
export async function ThemeSection({ theme: t, vendorIds }: { theme: StoreTheme; vendorIds: number[] | undefined }) {
  const { layout, snow } = themeLook(t);
  const [images, tree] = await Promise.all([getImages(), categoryTree()]);
  // Categories without products are left out; the next one takes the place.
  const shown = new Set([...tree.top, ...tree.top.flatMap((c) => tree.childrenOf(c.id))].map((c) => c.slug));
  const tags = await Promise.all(
    t.tiles.filter((x) => shown.has(categoryOf(x.href) ?? "") || !categoryOf(x.href)).slice(0, MAX_TAGS).map(async (x) => {
      const cat = categoryOf(x.href);
      const pct = cat ? await bestOffer(cat, vendorIds) : 0;
      return { ...x, image: x.image || (cat && imageFor(images, `category:${cat}`)) || "/health/services/medicines.svg", pct, tag: x.tag || (pct ? `Up to ${pct}%` : "") };
    }),
  );
  const best = Math.max(0, ...tags.map((x) => x.pct));
  const withPicture = layout === "picture";
  const line = best ? `Up to ${best}% off` : t.subtitle;
  const vars = { "--theme-from": t.colors.from, "--theme-to": t.colors.to, "--theme-accent": t.colors.accent } as CSSProperties;
  return (
    <section aria-label={t.name} style={vars} className="relative isolate -mx-4 -mt-[18px] overflow-hidden rounded-b-[22px] bg-gradient-to-b from-[var(--theme-from)] to-[var(--theme-to)] pb-3.5 pt-0.5 text-white md:hidden">
      {snow && <Snow />}
      <Link href={t.href} className={cn("block border-b-2 border-[var(--theme-accent)]", withPicture ? "flex min-h-[78px] items-center justify-between gap-3 pl-4 pr-3" : "px-4 pb-2 pt-1 text-center")}>
        <span className={cn("block min-w-0", withPicture && "pb-2")}>
          <h2 className="text-[23px] font-extrabold leading-[1.1] tracking-tight text-[var(--theme-accent)]">{t.title}</h2>
          {withPicture && line && <span className="mt-0.5 block text-sm font-semibold leading-snug">{line}</span>}
        </span>
        {/* eslint-disable-next-line @next/next/no-img-element -- static SVG or an admin upload already sized for this spot */}
        {withPicture && t.art && <img src={t.art} alt="" width={112} height={80} className="h-[78px] w-[112px] shrink-0 self-end object-contain object-bottom" />}
      </Link>

      <ul className="flex justify-center gap-2 px-3">
        {tags.map((x, i) => (
          <li key={i} className={cn("relative w-[calc((100%-24px)/4)] origin-top", HANG[i])}>
            <span className={cn("absolute left-1/2 top-0 w-[1.5px] -translate-x-1/2 bg-[var(--theme-accent)]", i % 2 ? "h-7" : "h-5")} aria-hidden />
            <Link href={x.href} className="relative flex flex-col items-center overflow-hidden rounded-b-xl rounded-t-[26px] pt-[18px] text-center text-ink transition-transform duration-200 active:scale-95" style={{ background: withPicture ? TINT[i] : "#fff" }}>
              <span className="absolute left-1/2 top-1.5 size-2 -translate-x-1/2 rounded-full bg-[var(--theme-from)]" aria-hidden />
              {/* eslint-disable-next-line @next/next/no-img-element -- static SVG or an admin upload */}
              <img src={x.image} alt="" width={120} height={120} className="size-12 object-contain" />
              <span className={cn("line-clamp-2 w-full px-0.5 pt-0.5 text-xs font-bold leading-[14px] tracking-tight", withPicture || !x.tag ? "pb-2" : "pb-1")}>{x.title}</span>
              {!withPicture && x.tag && <span className="w-full truncate bg-[var(--theme-accent)] px-1 py-[3px] text-[11px] font-extrabold leading-[14px]">{x.tag}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
