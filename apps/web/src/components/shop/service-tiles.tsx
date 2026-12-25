import { cn } from "@/lib/utils";
import type { HomeService, Tone } from "@medical/core";
import { ArrowRight } from "lucide-react";
import Link from "next/link";

const TONES: Record<Tone, string[]> = {
  green: ["bg-[#e6f5ec]", "bg-[#c9e8d6]", "text-[#0d4a2b]"],
  teal: ["bg-[#e3f3f3]", "bg-[#bfe3e3]", "text-[#0a4a4c]"],
  blue: ["bg-[#e6effb]", "bg-[#c8dcf6]", "text-[#173f73]"],
  pink: ["bg-[#fdebf1]", "bg-[#f8cfdd]", "text-[#7c1f45]"],
  amber: ["bg-[#fff3d9]", "bg-[#ffe3a0]", "text-[#5f3a05]"],
};

/** Four main services. Phones: picture above the label, four in a row. From tablets up: text on the left, picture on a curved panel. */
export function ServiceTiles({ services }: { services: HomeService[] }) {
  if (!services.length) return null;
  return (
    <section className="grid grid-cols-4 gap-2 md:gap-3" aria-label="Services">
      {services.map((s) => {
        const [card, panel, text] = TONES[s.tone];
        return (
        <Link
          key={s.href}
          href={s.href}
          className={cn("group relative flex flex-col items-center overflow-hidden rounded-2xl border border-black/5 pt-2 transition duration-200 hover:-translate-y-0.5 hover:shadow-pop active:scale-[0.97] md:h-32 md:flex-row md:pt-0", card, text)}
        >
          <span className={cn("absolute inset-y-0 right-0 hidden w-[46%] rounded-tl-[45%_100%] md:block", panel)} aria-hidden />
          {/* eslint-disable-next-line @next/next/no-img-element -- static SVG, nothing to optimise */}
          <img src={s.image} alt="" width={120} height={120} decoding="async" className="relative size-16 object-contain transition-transform duration-300 group-hover:scale-105 md:absolute md:bottom-2 md:right-2 md:size-20 lg:size-24 xl:size-28" />
          <span className="relative px-1 pb-2.5 pt-1 text-center md:w-[58%] md:p-3 md:text-left lg:p-4 xl:p-5">
            <span className="block text-xs font-bold leading-tight md:text-sm lg:text-base xl:text-lg">{s.label}</span>
            <span className="mt-1 hidden min-h-9 text-[13px] leading-snug opacity-80 xl:block">{s.sub}</span>
            <span className="mt-2.5 hidden size-7 place-items-center rounded-full bg-white md:grid">
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </span>
          </span>
        </Link>
        );
      })}
    </section>
  );
}
