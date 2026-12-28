import { CategoryIcon } from "@/components/shop/icons";
import { getImages } from "@/lib/storefront";
import { cn } from "@/lib/utils";
import { imageFor } from "@medical/core";
import { ArrowRight } from "lucide-react";
import Link from "next/link";

export interface TileCategory {
  slug: string;
  name: string;
  icon: string;
  color: string;
}

/** Square category picture on the category's own light colour (categories.color). The picture and colour are edited in
 * Admin → Catalogue; a category without a picture shows its line icon. */
export async function CategoryArt({ category: c, className }: { category: TileCategory; className?: string }) {
  const src = imageFor(await getImages(), `category:${c.slug}`);
  if (!src) {
    return (
      <span className={cn("grid aspect-square place-items-center rounded-2xl", className)} style={{ background: c.color }}>
        <CategoryIcon name={c.icon} className="size-2/5 text-ink-2" />
      </span>
    );
  }
  const isSvg = src.endsWith(".svg");
  return (
    <span className={cn("grid aspect-square place-items-center overflow-hidden rounded-2xl border border-black/5", className)} style={{ background: c.color }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- static artwork or admin upload */}
      <img src={src} alt="" width={120} height={120} decoding="async" className={cn("transition-transform duration-200 group-hover:scale-105", isSvg ? "size-[92%] object-contain" : "size-full object-cover")} />
    </span>
  );
}

export function CategoryTile({ category: c }: { category: TileCategory }) {
  return (
    <Link href={`/medicines/category/${c.slug}`} className="group flex min-w-0 transition-transform duration-150 active:scale-95 flex-col items-center gap-2 text-center">
      <CategoryArt category={c} className="w-full max-w-[104px]" />
      <span className="line-clamp-2 text-xs font-semibold leading-tight group-hover:underline sm:text-[13px]">{c.name}</span>
    </Link>
  );
}

/** On phones and tablets 11 categories and "Show all" fill three or two rows; wide screens show them all, ten in a row. */
const SMALL = 11;

export async function CategoryGrid({ categories, limit = SMALL }: { categories: (TileCategory & { id: number })[]; limit?: number }) {
  const images = await getImages();
  const card = "group relative flex h-[116px] min-w-0 flex-col items-center overflow-hidden rounded-2xl px-1 pt-2.5 text-center transition-transform duration-150 active:scale-95 sm:h-32 xl:h-[158px] xl:rounded-[18px]";
  const name = "line-clamp-2 text-xs font-bold leading-tight sm:text-[13px] xl:text-sm";
  return (
    <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 sm:gap-3 lg:grid-cols-10 xl:gap-3.5">
      {categories.slice(0, limit).map((c, i) => {
        const src = imageFor(images, `category:${c.slug}`);
        return (
          <Link key={c.id} href={`/medicines/category/${c.slug}`} className={cn(card, i >= SMALL && "max-lg:hidden")} style={{ background: c.color }}>
            <span className={name}>{c.name}</span>
            <span className="absolute inset-x-0 bottom-1 grid place-items-center">
              {src ? (
                // eslint-disable-next-line @next/next/no-img-element -- static artwork or admin upload
                <img src={src} alt="" width={104} height={104} decoding="async" className={cn("size-[72px] transition-transform duration-200 group-hover:scale-105 sm:size-20 xl:size-[100px]", src.endsWith(".svg") ? "object-contain" : "mb-1 size-16! rounded-xl object-cover xl:size-[88px]!")} />
              ) : (
                <CategoryIcon name={c.icon} className="my-3 size-10 text-ink-2 xl:size-14" />
              )}
            </span>
          </Link>
        );
      })}
      <Link href="/categories" className={cn(card, "bg-ink text-white")}>
        <span className={name}>Show all</span>
        <span className="mt-0.5 text-[11px] text-white/80 xl:text-xs">{categories.length} categories</span>
        <span className="absolute bottom-3 grid size-10 place-items-center rounded-full bg-white text-ink xl:bottom-5 xl:size-14"><ArrowRight className="size-5 xl:size-6" aria-hidden /></span>
      </Link>
    </div>
  );
}
