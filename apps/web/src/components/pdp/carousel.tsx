"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

/** Horizontal product row with prev/next arrows (arrows hide at the ends; swipe on phones). */
export function Carousel({ title, href, children }: { title: string; href?: string; children: ReactNode }) {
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
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold md:text-2xl">{title}</h2>
        <div className="flex items-center gap-2">
          {href && <a href={href} className="mr-1 text-sm font-semibold text-brand-600">See all</a>}
          <button onClick={() => go(-1)} disabled={edge.start} className="hidden size-11 place-items-center rounded-full bg-bg-2 transition hover:bg-line disabled:opacity-40 md:grid" aria-label="Previous"><ChevronLeft className="size-5" /></button>
          <button onClick={() => go(1)} disabled={edge.end} className="hidden size-11 place-items-center rounded-full bg-bg-2 transition hover:bg-line disabled:opacity-40 md:grid" aria-label="Next"><ChevronRight className="size-5" /></button>
        </div>
      </div>
      <div ref={ref} onScroll={update} className="no-scrollbar -mx-4 flex snap-x scroll-px-4 gap-4 overflow-x-auto scroll-smooth px-4 pb-1 md:mx-0 md:scroll-px-0 md:px-0">
        {children}
      </div>
    </section>
  );
}
