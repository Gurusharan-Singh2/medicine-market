import { CategoryArt, type TileCategory } from "@/components/shop/category-tile";
import { cn } from "@/lib/utils";
import { LayoutGrid } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

/**
 * Layout of the pages that list products: title on top, categories in a sticky rail on the left, products next to it.
 * `active` is the slug of the open category (null: all medicines), `showAll` puts "All" on top of the rail.
 */
export function CategoryLayout({ title, crumbs, rail, active, showAll, children }: { title: string; crumbs?: ReactNode; rail: (TileCategory & { id: number })[]; active: string | null; showAll?: boolean; children: ReactNode }) {
  const item = (key: string | number, href: string, on: boolean, art: ReactNode, name: string) => (
    <li key={key}>
      <Link href={href} aria-current={on ? "page" : undefined} className={cn("group relative flex flex-col items-center gap-1.5 px-1.5 py-3 text-center", on ? "bg-brand-50/60" : "hover:bg-bg-2")}>
        {on && <span className="absolute inset-y-2 right-0 w-1 rounded-l bg-brand-600" />}
        {art}
        <span className={cn("line-clamp-3 text-[11px] leading-tight md:text-xs", on ? "font-bold text-ink" : "text-ink-2")}>{name}</span>
      </Link>
    </li>
  );
  return (
    <div className="border-y border-line bg-white md:rounded-card md:border">
      <div className="flex items-center justify-between rounded-t-card border-b border-line px-4 py-3">
        <h1 className="text-base font-bold sm:text-lg">{title}</h1>
        {crumbs && <nav className="hidden text-xs text-ink-3 sm:block" aria-label="Breadcrumb">{crumbs}</nav>}
      </div>
      <div className="grid grid-cols-[84px_1fr] md:grid-cols-[150px_1fr]">
        <nav aria-label="Categories" className="no-scrollbar sticky top-[118px] max-h-[calc(100dvh-118px)] self-start overflow-y-auto border-r border-line md:top-[106px] md:max-h-[calc(100dvh-106px)]">
          <ul>
            {showAll && item("all", "/medicines", active === null, <span className="grid size-14 place-items-center rounded-xl bg-brand-100 text-brand-700 md:size-16"><LayoutGrid className="size-6 md:size-7" aria-hidden /></span>, "All medicines")}
            {rail.map((r) => item(r.id, `/medicines/category/${r.slug}`, r.slug === active, <CategoryArt category={r} className="size-14 rounded-xl md:size-16" />, r.name))}
          </ul>
        </nav>
        <div className="min-w-0 bg-bg-2/60 p-2.5 md:p-4">{children}</div>
      </div>
    </div>
  );
}
