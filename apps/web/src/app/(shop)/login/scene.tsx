import { LoginBack } from "./back";
import { LottieArt } from "@/components/portal/lottie-art";
import { PORTALS } from "@/lib/portals";
import { BRAND, cn } from "@/lib/utils";
import Link from "next/link";
import type { ReactNode } from "react";

/** [top %, width, opacity, seconds for one crossing, start (0–1), only on wide screens] */
const CLOUDS: [number, string, number, number, number, boolean?][] = [
  [4, "8.500rem", 0.65, 90, 0.2],
  [9, "15rem", 0.6, 150, 0.8, true],
  [14, "7rem", 0.5, 70, 0.62],
  [27, "8rem", 0.45, 95, 0.33, true],
  [35, "9.500rem", 0.4, 110, 0.1, true],
];

/** What looks out of the bag: [picture, left %, how far up (of its size), turn, size, behind the others]. */
const PRODUCTS: [string, number, number, number, number, boolean?][] = [
  ["ayurveda", 0, 1, -7, 0.93, true],
  ["cold-cough", 38, 1.06, 3, 1.04, true],
  ["first-aid", 74, 1, 8, 0.99, true],
  ["vitamins-supplements", 5, 0.82, -8, 1.18],
  ["skin-care", 27, 0.84, 6, 1.14],
  ["baby-mother-care", 50, 0.82, -5, 1.14],
  ["oral-care", 70, 0.82, 9, 1.14],
];

function Tree({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 80 130" className={cn("absolute bottom-full", className)}>
      <path d="M36 80h8v50h-8z" fill="#8a5a3b" />
      <circle cx="40" cy="48" r="34" fill="#5fbf86" />
      <circle cx="26" cy="66" r="24" fill="#4cae75" />
      <circle cx="56" cy="68" r="22" fill="#4cae75" />
    </svg>
  );
}

function House({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 210 190" className={cn("absolute bottom-full", className)}>
      <path d="M20 190V84L105 18l85 66v106z" fill="#fff6e3" />
      <path d="M4 92 105 10l101 82-12 14L105 34 16 106z" fill="#e2834a" />
      <rect x="84" y="118" width="42" height="72" rx="6" fill="#10663a" />
      <circle cx="117" cy="156" r="3" fill="#ffd25e" />
      <path d="M44 106h20a6 6 0 0 1 6 6v20a6 6 0 0 1-6 6H44a6 6 0 0 1-6-6v-20a6 6 0 0 1 6-6zm102 0h20a6 6 0 0 1 6 6v20a6 6 0 0 1-6 6h-20a6 6 0 0 1-6-6v-20a6 6 0 0 1 6-6z" fill="#bfe3f2" />
      <path d="M54 106v32M38 122h32M156 106v32M140 122h32" stroke="#fff" strokeWidth="3" />
    </svg>
  );
}

/** Customer login: the form is the label of a striped delivery bag that stands in the street between the pharmacy and home. */
export function LoginScene({ children }: { children: ReactNode }) {
  return (
    <div data-login className="relative isolate flex min-h-dvh flex-col items-center justify-end overflow-hidden bg-[linear-gradient(180deg,#ffd44d,#ffe28a_75%)] pt-[calc(var(--safe-top)+1rem)] md:min-h-[calc(100dvh-106px)]">
      <LoginBack />
      <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden>
        {CLOUDS.map(([top, width, opacity, secs, at, wide], i) => (
          <svg key={i} viewBox="0 0 200 92" fill="#fff" className={cn("cloud", wide && "max-md:hidden")} style={{ top: `${top}%`, width, opacity, animationDuration: `${secs}s`, animationDelay: `${-secs * at}s`, ["--at" as string]: `${100 - at * 130}vw` }}>
            <path d="M34 90a28 28 0 0 1-3-55.800A34 34 0 0 1 92 20a27 27 0 0 1 41 13 22 22 0 0 1 28 14 21.600 21.600 0 0 1 6 43Z" />
          </svg>
        ))}
        <div className="absolute inset-x-0 bottom-0 h-[calc(76px+var(--safe-bottom))] bg-[#5a4a1c] md:h-28">
          <svg viewBox="0 0 1440 320" preserveAspectRatio="none" className="absolute inset-x-0 bottom-[calc(100%-1px)] h-44 w-full md:h-[270px]">
            <path d="M0 150Q220 20 520 130T1040 90T1440 130V320H0z" fill="#ffc93a" />
            <path d="M0 230Q300 130 700 220T1440 190V320H0z" fill="#fbbd22" />
          </svg>
          <Tree className="left-[25%] w-[86px] max-lg:hidden" />
          <Tree className="right-[4%] w-24 max-md:hidden" />
          {/* eslint-disable-next-line @next/next/no-img-element -- static SVG */}
          <img src="/health/partners/pharmacy.svg" alt="" className="absolute bottom-[calc(100%-7px)] left-[3.500%] w-[min(23vw,330px)] max-md:hidden" />
          <House className="right-[9%] w-[min(17vw,250px)] max-md:hidden" />
          <i className="absolute inset-x-0 top-[36%] border-t-4 border-dashed border-[#ffe9a8]/75" />
          <div className="login-ride absolute bottom-9 left-0 aspect-[312/178] w-[210px] max-md:hidden">
            <LottieArt src="/animations/delivery-scooter.json" poster="/health/partners/delivery.svg#svgView(viewBox(-46,-2,312,178))" className="h-full w-full" />
          </div>
        </div>
      </div>

      {/* --p: the size of one product; smaller on short screens, so that the form stays in view. */}
      <div className="w-full max-w-[480px] pl-3 pr-9 [--p:min(27vw,150px,17dvh)] md:max-w-[602px] md:pl-9 md:pr-[74px] md:[--p:min(148px,16dvh)]" style={{ paddingTop: "calc(var(--p) * 1.05)" }}>
        <div className="login-bag relative">
          <div aria-hidden className="pointer-events-none">
            <i className="absolute -bottom-2.5 left-0 h-6 w-[calc(100%+34px)] rounded-full bg-black/25 blur-md" />
            <i className="absolute left-0 h-14 w-[calc(100%+24px)] bg-[#cdd8d1] [clip-path:polygon(0_100%,4%_0,99%_0,100%_100%)] -top-3.5 md:-top-5 md:w-[calc(100%+46px)]" />
            <svg viewBox="0 0 187 170" className="absolute left-[32%] w-[36%]" style={{ bottom: "calc(100% - 14px)", height: "calc(var(--p) * 1.12)" }} preserveAspectRatio="none">
              <path d="M6 170V60Q6 8 93 8T181 60V170" fill="none" stroke="#168048" strokeWidth="8" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </svg>
            {PRODUCTS.map(([name, left, up, turn, size], i) => (
              // eslint-disable-next-line @next/next/no-img-element -- static SVG
              <img key={name} src={`/categories/${name}.svg`} alt="" className="login-drop absolute" style={{ left: `${left}%`, top: `calc(var(--p) * ${-up + 0.12})`, width: `calc(var(--p) * ${size})`, rotate: `${turn}deg`, animationDelay: `${120 + i * 90}ms` }} />
            ))}
            {/* Side and striped front of the bag */}
            <i className="absolute -top-3 bottom-0 left-[calc(100%-1px)] w-6 bg-[linear-gradient(90deg,#dfe7e2_55%,#cfdad3_55%)] [clip-path:polygon(0_16px,55%_0,100%_12px,100%_calc(100%-10px),0_100%)] md:-top-[18px] md:w-[46px]" />
            <i className="login-stripes absolute inset-0" />
          </div>
          <div className="relative px-3 pb-3 pt-6 md:px-7 md:pb-3.5 md:pt-8">
            <div className="rounded-3xl bg-white px-4 pb-4 pt-5 shadow-[0_6px_18px_rgb(80_50_15/0.18)] md:rounded-[26px] md:px-9 md:pb-6 md:pt-7">{children}</div>
            <div className="mt-3 text-center md:mt-3.5"><span className="inline-block rounded-full bg-brand-600 px-6 py-1 text-[17px] font-extrabold tracking-tight text-white md:text-xl">{BRAND}</span></div>
          </div>
        </div>
      </div>

      <nav aria-label="Partner logins" className="flex min-h-[46px] flex-wrap items-center justify-center gap-x-3 px-3 pb-[var(--safe-bottom)] text-[13px] text-white md:min-h-14 md:gap-x-4 md:text-[15px]">
        Work with us?
        {([["Delivery", "delivery"], ["Pharmacy", "vendor"], ["Lab", "lab"], ["Doctor", "doctor"]] as const).map(([label, portal]) => <Link key={portal} href={PORTALS[portal].login} className="py-2 font-semibold underline underline-offset-[3px]">{label}</Link>)}
      </nav>
    </div>
  );
}
