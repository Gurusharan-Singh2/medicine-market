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

/** Uploaded picture with a title: banner colour, words, button, and the colour that fades into the picture. */
const TONES: Record<string, { card: string; text: string; button: string; fade: string }> = {
  green: { card: "bg-[#0f7a43]", text: "text-white", button: "bg-white text-[#0b4f2c]", fade: "from-[#0f7a43]" },
  teal: { card: "bg-[#0b6b74]", text: "text-white", button: "bg-white text-[#07474d]", fade: "from-[#0b6b74]" },
  blue: { card: "bg-[#1f4f9a]", text: "text-white", button: "bg-white text-[#173c76]", fade: "from-[#1f4f9a]" },
  pink: { card: "bg-[#a02f5f]", text: "text-white", button: "bg-white text-[#7a1f45]", fade: "from-[#a02f5f]" },
  amber: { card: "bg-[#ffd53d]", text: "text-[#2b2100]", button: "bg-[#2b2100] text-white", fade: "from-[#ffd53d]" },
};

/** Built-in photos: products on a stand. The card has the colour of the photo's left edge, so it runs on under the words. */
const PHOTO_CARD: Record<string, string> = {
  bestsellers: "bg-[#085c34]", "lab-tests": "bg-[#08544e]", "upload-rx": "bg-[#2c287c]", "sexual-wellness": "bg-[#70143a]", doctors: "bg-[#103882]", "vitamins-supplements": "bg-[#ac4204]", "monitoring-devices": "bg-[#064a68]",
  medicines: "bg-[#9c0e1e]", ayurveda: "bg-[#38520e]", "bone-joint-muscle-care": "bg-[#143e88]", "cardiac-care": "bg-[#8e1026]", "food-nutrition": "bg-[#7a4208]", homeopathy: "bg-[#42287a]", "skin-care": "bg-[#92284e]",
};

const FRAME = "group relative block h-[212px] w-full shrink-0 snap-start overflow-hidden rounded-[22px] sm:h-56 md:h-60 md:rounded-[26px] xl:h-[260px]";

function Banner({ b, eager, first }: { b: OfferSlide; eager: boolean; first: boolean }) {
  const card = b.customImage ? undefined : PHOTO_CARD[/\/([\w-]+)\.webp$/.exec(b.image)?.[1] ?? ""];
  const own = TONES[b.tone] ?? TONES.green!;
  const tone = b.customImage ? own : card ? { card, text: "text-white", button: "bg-[#ffd53d] text-[#2b2100]", fade: "" } : { card: "bg-[#d3e8dc]", text: "text-[#0b3f26]", button: "bg-[#0f6b3c] text-white", fade: "" };
  const loading = eager ? "eager" : "lazy";
  // A picture uploaded without a title is a finished banner: it is shown whole, and its own edges run on to fill the frame.
  if (b.customImage && (!b.title?.trim() || /^[.\-—_\s]+$/.test(b.title))) {
    const edge = (backgroundPosition: string, backgroundSize: string) => ({ backgroundImage: `url("${b.image}")`, backgroundPosition, backgroundSize });
    return (
      <Link href={b.href} aria-label={b.subtitle?.trim() || b.cta?.trim() || "Offer"} className={cn(FRAME, tone.card)}>
        <span aria-hidden className="absolute inset-x-0 top-0 h-1/2 -scale-y-100" style={edge("top", "100% 6000%")} />
        <span aria-hidden className="absolute inset-x-0 bottom-0 h-1/2 -scale-y-100" style={edge("bottom", "100% 6000%")} />
        <span className="relative flex size-full justify-center">
          <span aria-hidden className="-mr-px h-full flex-1 -scale-x-100" style={edge("left", "6000% 100%")} />
          {/* eslint-disable-next-line @next/next/no-img-element -- admin-uploaded full banner image */}
          <img src={b.image} alt={b.subtitle?.trim() || "Offer banner"} loading={loading} decoding="async" className="relative h-full w-auto max-w-full object-contain" />
          <span aria-hidden className="-ml-px h-full flex-1 -scale-x-100" style={edge("right", "6000% 100%")} />
        </span>
      </Link>
    );
  }
  return (
    <Link href={b.href} className={cn(FRAME, tone.card, tone.text)}>
      {b.customImage ? (
        <span className="absolute inset-y-0 right-0 w-3/5" aria-hidden>
          {/* eslint-disable-next-line @next/next/no-img-element -- admin-uploaded banner image */}
          <img src={b.image} alt="" loading={loading} decoding="async" className="size-full object-cover" />
          <span className={cn("absolute inset-0 bg-gradient-to-r to-transparent to-60%", tone.fade)} />
        </span>
      ) : (
        <picture>
          <source media="(max-width: 639px)" srcSet={b.image.replace(/\.webp$/, "-phone.webp")} />
          {card && <source media="(max-width: 1279px)" srcSet={b.image.replace(/\.webp$/, "-tablet.webp")} />}
          {/* eslint-disable-next-line @next/next/no-img-element -- built-in photo, already sized for phones and wide screens */}
          <img src={b.image} alt="" loading={loading} fetchPriority={first ? "high" : undefined} decoding="async" className={cn("absolute inset-0 size-full object-cover object-right transition-transform duration-500 group-hover:scale-[1.02]", card && "min-[1440px]:object-contain")} />
        </picture>
      )}
      <div className="relative flex h-full max-w-[82%] flex-col items-start p-5 sm:max-w-[60%] md:max-w-[52%] md:justify-center md:p-10 xl:max-w-[38%] xl:pr-0 min-[1440px]:max-w-[45%]">
        <h2 className="line-clamp-2 shrink-0 text-balance pb-1 text-[22px] max-[380px]:text-[19px] font-extrabold leading-[1.1] tracking-tight md:text-[28px] lg:text-[34px] min-[1440px]:text-[42px]">{b.title}</h2>
        {b.subtitle && <p className="mt-0.5 line-clamp-2 shrink-0 text-sm leading-snug max-sm:max-w-[72%] md:mt-1 md:text-base xl:text-lg">{b.subtitle}</p>}
        <div className="mt-auto flex gap-2 max-sm:flex-col sm:items-center md:mt-5 md:gap-3">
          <span className={cn("w-fit rounded-xl px-4 py-2.5 text-sm font-bold md:px-6 md:py-3 md:text-base", tone.button)}>{b.cta ?? "Shop now"}</span>
          {b.code && <span className="w-fit rounded-xl border-2 border-dashed border-current px-3 py-1.5 text-[13px] font-bold tracking-wide max-sm:order-first md:py-2.5 md:text-base">{b.code}</span>}
        </div>
      </div>
    </Link>
  );
}

/** Auto-playing offer banners, one at a time. Pauses on hover/touch and resumes 5s later. */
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
        {slides.map((b, i) => <Banner key={b.key} b={b} eager={i < 2} first={i === 0} />)}
      </div>
      {pages > 1 && (
        <div className="mt-1.5 flex justify-center">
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
