import { cn } from "@/lib/utils";
import type { HomeService, Tone } from "@medical/core";
import Link from "next/link";

/** Card, words, button. */
const TONES: Record<Tone, [string, string, string]> = {
  green: ["bg-[#e0f3e7]", "text-[#0d4a2b]", "bg-[#0d4a2b]"],
  teal: ["bg-[#dff1f3]", "text-[#0a4a55]", "bg-[#0b5563]"],
  blue: ["bg-[#e5effd]", "text-[#173f73]", "bg-[#1c3f75]"],
  pink: ["bg-[#fdebf1]", "text-[#7c1f45]", "bg-[#7c1f45]"],
  amber: ["bg-[#fdeccb]", "text-[#5f3a05]", "bg-[#6b4410]"],
};

/** The built-in pictures, drawn or photographed, are shown as photos that fill the card. */
const PHOTOS: Record<string, string> = {
  "/health/services/medicines.svg": "medicines",
  "/real/services/medicines.webp": "medicines",
  "/health/labs/blood.svg": "lab-tests",
  "/real/services/lab-tests.webp": "lab-tests",
  "/health/doctors/general-physician.svg": "doctors",
  "/real/services/doctors.webp": "doctors",
  "/health/services/upload-rx.svg": "upload-rx",
  "/real/services/upload-rx.webp": "upload-rx",
};

const action = (href: string) => (href.startsWith("/prescriptions") ? "Upload" : /^\/(lab-tests|health-packages|doctors)/.test(href) ? "Book now" : "Order now");

/** Main services, edited in Admin → Home page & themes. Phones: name above the picture, all in one row. */
export function ServiceTiles({ services }: { services: HomeService[] }) {
  if (!services.length) return null;
  const n = services.length;
  return (
    <section className={cn("grid gap-2 md:gap-4", n === 1 ? "grid-cols-1" : n === 2 ? "grid-cols-2" : n === 3 ? "grid-cols-3" : "grid-cols-4", n > 4 && "max-md:grid-cols-3")} aria-label="Services">
      {services.map((s) => {
        const [card, text, button] = TONES[s.tone];
        const photo = PHOTOS[s.image];
        return (
          <Link key={s.href} href={s.href} className={cn("group relative flex h-[122px] flex-col overflow-hidden rounded-2xl px-1 py-2 text-center transition-transform duration-150 active:scale-[0.97] md:h-44 md:rounded-[22px] md:p-5 md:text-left", card, text)}>
            {photo ? (
              <picture>
                <source media="(max-width: 767px)" srcSet={`/real/services/${photo}.webp`} />
                {/* eslint-disable-next-line @next/next/no-img-element -- built-in photo, already sized */}
                <img src={`/banners/photo/card-${photo}.webp`} alt="" decoding="async" className="absolute inset-0 size-full object-cover object-bottom transition-transform duration-500 group-hover:scale-[1.03] md:object-right-bottom" />
              </picture>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element -- admin upload
              <img src={s.image} alt="" width={130} height={130} decoding="async" className={cn("absolute bottom-1.5 left-1/2 size-[70px] -translate-x-1/2 md:bottom-2 md:left-auto md:right-2 md:size-20 md:translate-x-0 lg:size-24 xl:size-[118px]", s.image.endsWith(".svg") ? "object-contain" : "rounded-xl object-cover")} />
            )}
            <b className="relative text-balance text-[12.5px] font-bold leading-tight tracking-tight md:text-lg md:font-extrabold md:tracking-tight xl:text-[23px]">{s.label === "Upload Rx" ? "Upload prescription" : s.label}</b>
            <span className="relative mt-1 hidden max-w-[64%] text-[15px] leading-snug xl:block">{s.sub}</span>
            <span className={cn("relative mt-auto hidden self-start rounded-[10px] px-3.5 py-2 text-sm font-bold text-white xl:block", button)}>{action(s.href)}</span>
          </Link>
        );
      })}
    </section>
  );
}
