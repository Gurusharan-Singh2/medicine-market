"use client";
import { cn } from "@/lib/utils";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export interface OfferSlide {
  key: string;
  title: string;
  subtitle?: string | null;
  cta?: string | null;
  href: string;
  tone: string;
  code?: string;
}

const TONES: Record<string, string> = {
  green: "from-brand-500 to-brand-700",
  teal: "from-teal-500 to-teal-700",
  blue: "from-[#2a74c9] to-[#1d4f8f]",
  pink: "from-[#d9467a] to-[#a62a5a]",
  amber: "from-[#f0a21b] to-[#d2730a]",
};

/** Auto-playing offer banners: 1 per view on phones, 2 on tablets, 3 on desktop. Pauses on hover/touch. */
export function OfferSlider({ slides }: { slides: OfferSlide[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const [pages, setPages] = useState(1);
  const paused = useRef(false);

  const measure = () => {
    const el = ref.current;
    if (!el) return;
    setPages(Math.max(1, Math.round(el.scrollWidth / el.clientWidth)));
    setPage(Math.round(el.scrollLeft / el.clientWidth));
  };
  const goTo = (p: number) => {
    const el = ref.current;
    if (el) el.scrollTo({ left: p * el.clientWidth, behavior: "smooth" });
  };
  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    const t = setInterval(() => {
      const el = ref.current;
      if (!el || paused.current || document.hidden) return;
      const n = Math.max(1, Math.round(el.scrollWidth / el.clientWidth));
      const cur = Math.round(el.scrollLeft / el.clientWidth);
      goTo(cur + 1 >= n ? 0 : cur + 1);
    }, 4500);
    return () => {
      clearInterval(t);
      window.removeEventListener("resize", measure);
    };
  }, []);

  if (!slides.length) return null;
  return (
    <section aria-label="Top offers" className="relative" onMouseEnter={() => (paused.current = true)} onMouseLeave={() => (paused.current = false)} onTouchStart={() => (paused.current = true)}>
      <div ref={ref} onScroll={measure} className="no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto scroll-smooth px-4 md:mx-0 md:scroll-px-0 md:px-0">
        {slides.map((b) => (
          <Link key={b.key} href={b.href} className={cn("relative flex h-40 w-[88%] shrink-0 snap-start flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br p-5 text-white sm:w-[calc(50%-6px)] lg:w-[calc(33.333%-8px)] md:h-44", TONES[b.tone] ?? TONES.green)}>
            <span className="pointer-events-none absolute -right-8 -top-8 size-36 rounded-full bg-white/10" aria-hidden />
            <span className="pointer-events-none absolute -bottom-10 right-10 size-28 rounded-full bg-white/10" aria-hidden />
            <div className="relative">
              <h2 className="text-xl font-extrabold leading-tight">{b.title}</h2>
              {b.subtitle && <p className="mt-1 line-clamp-2 text-sm opacity-90">{b.subtitle}</p>}
            </div>
            <div className="relative flex items-center gap-2">
              {b.code && <span className="rounded-lg border border-dashed border-white/70 px-2.5 py-1 text-sm font-bold tracking-wide">{b.code}</span>}
              <span className="w-fit rounded-lg bg-white/20 px-3 py-1 text-sm font-semibold">{b.cta ?? "Shop now"} →</span>
            </div>
          </Link>
        ))}
      </div>
      {pages > 1 && (
        <>
          <button onClick={() => goTo(page - 1 < 0 ? pages - 1 : page - 1)} className="absolute -left-4 top-[72px] hidden size-10 place-items-center rounded-full bg-white shadow-pop md:grid" aria-label="Previous offers"><ChevronLeft className="size-5" /></button>
          <button onClick={() => goTo(page + 1 >= pages ? 0 : page + 1)} className="absolute -right-4 top-[72px] hidden size-10 place-items-center rounded-full bg-white shadow-pop md:grid" aria-label="Next offers"><ChevronRight className="size-5" /></button>
          <div className="mt-3 flex justify-center gap-1.5">
            {Array.from({ length: pages }, (_, n) => (
              <button key={n} onClick={() => goTo(n)} className={cn("h-1.5 rounded-full transition-all", n === page ? "w-6 bg-brand-600" : "w-1.5 bg-line")} aria-label={`Offers page ${n + 1}`} aria-current={n === page} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
