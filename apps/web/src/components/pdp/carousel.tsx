"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { useEffect, useRef, useState, type ReactNode } from "react";

/** Horizontal product row with prev/next arrows (arrows hide at the ends; swipe on phones). */
export function Carousel({ title, href, note, children }: { title: string; href?: string; note?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  const update = () => {
    const el = ref.current;
    if (el) setEdge({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 8 });
  };
  useEffect(update, []);
  const go = (d: number) => ref.current?.scrollBy({ left: d * ref.current.clientWidth * 0.85, behavior: "smooth" });
  return (
    <section aria-label={title}>
      <div className={cn("flex items-baseline justify-between gap-4 md:items-center", !note && "mb-4")}>
        <h2 className="min-w-0 text-balance text-xl font-bold md:text-2xl">{title}</h2>
        <div className="flex shrink-0 items-center gap-2">
          {href && <a href={href} className="whitespace-nowrap text-sm font-semibold text-brand-600 md:mr-1">See all</a>}
          <button onClick={() => go(-1)} disabled={edge.start} className="hidden size-11 place-items-center rounded-full bg-bg-2 transition hover:bg-line disabled:opacity-40 md:grid" aria-label="Previous"><ChevronLeft className="size-5" /></button>
          <button onClick={() => go(1)} disabled={edge.end} className="hidden size-11 place-items-center rounded-full bg-bg-2 transition hover:bg-line disabled:opacity-40 md:grid" aria-label="Next"><ChevronRight className="size-5" /></button>
        </div>
      </div>
      {note && <p className="mb-4 mt-1 text-xs text-ink-3">{note}</p>}
      <div ref={ref} onScroll={update} className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-4 overflow-x-auto scroll-smooth px-4 pb-1 md:mx-0 md:scroll-px-0 md:px-0">
        {children}
      </div>
    </section>
  );
}
