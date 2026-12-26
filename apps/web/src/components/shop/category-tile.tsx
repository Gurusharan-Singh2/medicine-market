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

/** First 11 categories plus "Show all": 3 rows of 4 on phones, 2 rows of 6 on tablets, a single row of 12 on desktop. */
export function CategoryGrid({ categories, limit = 11 }: { categories: (TileCategory & { id: number })[]; limit?: number }) {
  return (
    <div className="grid grid-cols-4 gap-x-2.5 gap-y-4 sm:grid-cols-6 sm:gap-x-3 xl:grid-cols-12">
      {categories.slice(0, limit).map((c) => <CategoryTile key={c.id} category={c} />)}
      <Link href="/categories" className="group flex min-w-0 transition-transform duration-150 active:scale-95 flex-col items-center gap-2 text-center">
        <span className="grid aspect-square w-full max-w-[104px] place-items-center">
          <span className="grid size-14 place-items-center rounded-full bg-ink text-white transition-transform duration-200 group-hover:scale-105">
            <ArrowRight className="size-6" aria-hidden />
          </span>
        </span>
        <span className="text-xs font-semibold leading-tight sm:text-[13px]">
          Show all
          <span className="block font-normal text-ink-3">{categories.length} categories</span>
        </span>
      </Link>
    </div>
  );
}
