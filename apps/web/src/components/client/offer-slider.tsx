"use client";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export interface OfferSlide {
  key: string;
  title: string;
  subtitle?: string | null;
  cta?: string | null;
  href: string;
  tone: string;
  image: string;
  customImage?: boolean;
  code?: string;
}

/** Card background, picture panel, and the dark shade used for the title and button. */
const TONES: Record<string, { card: string; panel: string; text: string; button: string }> = {
  green: { card: "bg-[#eef8f2]", panel: "bg-[#c9e8d6]", text: "text-[#0d4a2b]", button: "bg-[#0d4a2b]" },
  teal: { card: "bg-[#eaf6f6]", panel: "bg-[#bfe3e3]", text: "text-[#0a4a4c]", button: "bg-[#0a4a4c]" },
  blue: { card: "bg-[#ecf3fc]", panel: "bg-[#c8dcf6]", text: "text-[#173f73]", button: "bg-[#173f73]" },
  pink: { card: "bg-[#fdeff4]", panel: "bg-[#f8cfdd]", text: "text-[#7c1f45]", button: "bg-[#7c1f45]" },
  amber: { card: "bg-[#fff8e8]", panel: "bg-[#ffe3a0]", text: "text-[#5f3a05]", button: "bg-[#5f3a05]" },
};

function Banner({ b, eager }: { b: OfferSlide; eager: boolean }) {
  const tone = TONES[b.tone] ?? TONES.green!;
  const offer = !!b.code;
  const blankText = !b.title?.trim() || /^[.\-—_\s]+$/.test(b.title);
  const fullBleed = !!b.customImage && blankText;

  if (fullBleed) {
    return (
      <Link
        href={b.href}
        aria-label={b.subtitle?.trim() || b.cta?.trim() || "Offer"}
        className={cn(
          "group relative block h-48 w-[92%] shrink-0 snap-start overflow-hidden rounded-2xl border border-black/5 transition-transform duration-150 active:scale-[0.985] md:h-52 md:w-[calc(50%-6px)] xl:h-56",
          tone.card,
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- admin-uploaded full banner image */}
        <img
          src={b.image}
          alt={b.subtitle?.trim() || "Offer banner"}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          className="size-full object-contain object-center transition-transform duration-300 group-hover:scale-[1.02]"
        />
      </Link>
    );
  }

  return (
    <Link
      href={b.href}
      className={cn(
        "group relative flex h-48 w-[92%] shrink-0 snap-start overflow-hidden rounded-2xl border transition-transform duration-150 active:scale-[0.985] md:h-52 md:w-[calc(50%-6px)] xl:h-56",
        "border-black/5",
        tone.card,
        tone.text,
      )}
    >
      {b.customImage ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- admin-uploaded banner image */}
          <img src={b.image} alt="" loading={eager ? "eager" : "lazy"} decoding="async" className="absolute inset-0 size-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.02]" />
          <span className="absolute inset-0 bg-gradient-to-r from-white/90 via-white/55 to-transparent" aria-hidden />
        </>
      ) : (
        <>
          <span className={cn("absolute inset-y-0 right-0 w-[46%] rounded-tl-[45%_100%]", tone.panel)} aria-hidden />
          {/* eslint-disable-next-line @next/next/no-img-element -- static SVG */}
          <img src={b.image} alt="" width={320} height={220} loading={eager ? "eager" : "lazy"} decoding="async" className="absolute bottom-1 right-1 h-auto max-h-[94%] w-[46%] object-contain object-bottom transition-transform duration-300 group-hover:scale-[1.03] md:right-2" />
        </>
      )}
      <div className="relative flex w-[56%] flex-col items-start justify-between p-4 md:p-6">
        <div>
          <h2 className="text-lg font-extrabold leading-tight tracking-tight md:text-xl xl:text-2xl">
            {offer ? <span className="box-decoration-clone bg-[#ffe04d] px-1">{b.title}</span> : b.title}
          </h2>
          {b.subtitle && <p className={"mt-1.5 line-clamp-2 text-[13px] leading-snug opacity-85 md:text-sm"}>{b.subtitle}</p>}
          {b.code && <span className="mt-2 inline-block rounded-md border border-dashed border-current bg-white/70 px-2 py-0.5 text-xs font-bold tracking-wide md:text-sm">{b.code}</span>}
        </div>
        <span className={cn("rounded-full px-4 py-2 text-[13px] font-semibold text-white md:px-5 md:py-2.5 md:text-sm", tone.button)}>{b.cta ?? "Shop now"}</span>
      </div>
    </Link>
  );
}

/** Auto-playing offer banners: 1 per view on phones, 2 from tablets up. Pauses on hover/touch and resumes 5s later. */
export function OfferSlider({ slides }: { slides: OfferSlide[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [page, setPage] = useState(0);
  const [pages, setPages] = useState(1);
  const paused = useRef(false);
  const resume = useRef<ReturnType<typeof setTimeout>>(undefined);

  /** Cards per view and the distance between two cards, read from the DOM so they always match the CSS breakpoints. */
  const layout = () => {
    const el = ref.current;
    const first = el?.children[0] as HTMLElement | undefined;
    if (!el || !first) return null;
    const second = el.children[1] as HTMLElement | undefined;
    const step = second ? second.offsetLeft - first.offsetLeft : first.offsetWidth;
    const perView = Math.max(1, Math.round(el.clientWidth / step));
    const count = Math.ceil(el.children.length / perView);
    const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2;
    const current = atEnd ? count - 1 : Math.min(count - 1, Math.round(el.scrollLeft / (step * perView)));
    return { el, span: step * perView, count, current };
  };
  const measure = () => {
    const l = layout();
    if (!l) return;
    setPages(l.count);
    setPage(l.current);
  };
  const goTo = (p: number) => {
    const l = layout();
    if (l) l.el.scrollTo({ left: ((p + l.count) % l.count) * l.span, behavior: "smooth" });
  };
  const pause = () => {
    clearTimeout(resume.current);
    paused.current = true;
  };
  const resumeSoon = () => {
    clearTimeout(resume.current);
    resume.current = setTimeout(() => (paused.current = false), 5000);
  };
  useEffect(() => {
    // Fires once on observe, then whenever the row changes size.
    const size = new ResizeObserver(measure);
    if (ref.current) size.observe(ref.current);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    const t = setInterval(() => {
      const l = layout();
      if (l && l.count > 1 && !paused.current && !document.hidden && !still.matches) goTo(l.current + 1);
    }, 4500);
    return () => {
      clearInterval(t);
      clearTimeout(resume.current);
      size.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- helpers only read refs and the DOM
  }, []);

  if (!slides.length) return null;
  return (
    <section aria-label="Top offers" className="relative" onPointerEnter={(e) => e.pointerType === "mouse" && pause()} onPointerLeave={(e) => e.pointerType === "mouse" && resumeSoon()} onTouchStart={pause} onTouchEnd={resumeSoon} onTouchCancel={resumeSoon}>
      <div ref={ref} onScroll={measure} className="no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto scroll-smooth px-4 md:mx-0 md:scroll-px-0 md:px-0">
        {slides.map((b, i) => <Banner key={b.key} b={b} eager={i < 2} />)}
      </div>
      {pages > 1 && (
        <div className="mt-1 flex justify-center">
          {Array.from({ length: pages }, (_, n) => (
            <button key={n} onClick={() => goTo(n)} className="grid h-7 min-w-6 place-items-center px-1" aria-label={`Offers page ${n + 1}`} aria-current={n === page}>
              <span className={cn("h-1.5 rounded-full transition-all", n === page ? "w-6 bg-brand-600" : "w-1.5 bg-[#c3ccc7]")} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
