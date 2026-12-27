import { currentUser } from "@/lib/api";
import { LOGIN_COLOR, PORTALS, safeNext, type Portal } from "@/lib/portals";
import { BRAND } from "@/lib/utils";
import { HeartPulse } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { PortalLoginForm } from "./login-form";
import { LottieArt } from "./lottie-art";
import { RidingTitle, Sky } from "./sky";

const link = "font-bold text-white underline underline-offset-2";

function AdminArt() {
  return (
    <svg viewBox="0 0 240 170" className="h-full w-full" aria-hidden>
      <g fill="none" stroke="#fff" strokeOpacity=".4" strokeWidth="2"><rect x="10" y="12" width="134" height="88" rx="10" /><rect x="156" y="12" width="74" height="40" rx="10" /><rect x="156" y="60" width="74" height="40" rx="10" /><rect x="10" y="112" width="220" height="46" rx="10" /></g>
      <path d="M26 82 50 62l20 10 28-34 30 18" fill="none" stroke="#ffc64d" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="176" cy="32" r="7" fill="#4fd18b" /><circle cx="176" cy="80" r="7" fill="#ffc64d" />
      <path d="M194 32h22M194 80h22M28 135h70M118 135h40" stroke="#fff" strokeOpacity=".7" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

export const LOOK: Record<Exclude<Portal, "shop">, { name: string; title: string; text: string; login: string; art?: string; /** Lottie file: the page gets a sky with clouds and moving art. */ lottie?: string; footer?: ReactNode }> = {
  delivery: { name: "Delivery partner", title: "Ready to ride?", text: "Sign in to go online and get delivery requests.", login: "Mobile number or email", art: "/health/partners/delivery.svg", lottie: "/animations/delivery-scooter.json", footer: <>New here? <Link className={link} href="/delivery-partner/register">Become a delivery partner</Link></> },
  vendor: { name: "Pharmacy", title: "Open your counter", text: "Sign in to see new orders, stock and payments.", login: "Email or mobile number", art: "/health/partners/pharmacy.svg", footer: <>Own a pharmacy? <Link className={link} href="/vendor/register">Register your store</Link></> },
  admin: { name: "Admin", title: "Control room", text: `For ${BRAND} staff only.`, login: "Email" },
  lab: { name: "Lab partner", title: "Today's samples", text: "Sign in to see bookings and upload reports.", login: "Email or mobile number", art: "/health/labs/blood.svg" },
  doctor: { name: "Doctor", title: "Your patients today", text: "Sign in to see your appointments.", login: "Email or mobile number", art: "/health/doctors/general-physician.svg" },
};

/** Login page of one portal: its own colour, words and picture, so that people see at once where they are. */
export async function PortalLoginPage({ portal, searchParams }: { portal: Exclude<Portal, "shop">; searchParams: Promise<{ next?: string }> }) {
  const next = safeNext(portal, (await searchParams).next);
  if (await currentUser(portal)) redirect(next ?? PORTALS[portal].home);
  const l = LOOK[portal];
  const color = LOGIN_COLOR[portal];
  const art = l.lottie && l.art ? <LottieArt src={l.lottie} poster={`${l.art}#svgView(viewBox(-46,-2,312,178))`} className="h-full w-full" /> : l.art ? <img src={l.art} alt="" className="h-full w-full object-contain" /> : <AdminArt />; // eslint-disable-line @next/next/no-img-element -- small SVG
  return (
    <main className="relative isolate flex min-h-dvh flex-col overflow-x-clip px-5 text-white sm:px-8 md:grid md:grid-cols-[1.1fr_1fr] md:px-0" style={{ background: l.lottie ? `linear-gradient(180deg, ${color} 0%, #2456c8 34%, ${color} 68%)` : color, paddingTop: "var(--safe-top)" }}>
      {l.lottie && <div className="absolute inset-0 -z-10"><Sky /></div>}
      <div className="flex flex-1 flex-col md:p-[clamp(2rem,5vw,4.5rem)]">
        <PortalMark color={color} name={l.name} className="pt-5 md:pt-0" />
        {/* Phone: the picture takes whatever height the form leaves, so the page is full on every screen size. */}
        <div className="relative my-3 grid min-h-28 flex-1 place-items-center md:hidden">
          {l.lottie ? (
            <div className="ride-in-far absolute inset-0 m-auto h-[min(94%,19rem)] w-full">{art}</div>
          ) : (
            <>
              <div className="absolute aspect-square h-[min(100%,82vw)] rounded-full bg-white/8" />
              <div className="absolute aspect-square h-[min(72%,59vw)] rounded-full bg-white/8" />
              <div className="absolute inset-0 m-auto h-[min(62%,15rem)] w-[min(78%,21rem)]">{art}</div>
            </>
          )}
        </div>
        <h1 className="text-[clamp(2.1rem,9.6vw,3.25rem)] font-extrabold leading-[1.04] tracking-tight text-balance md:mt-[9vh] md:max-w-[9ch] md:text-[clamp(3.25rem,6.2vw,5.5rem)]">{l.lottie ? <RidingTitle text={l.title} /> : l.title}</h1>
        <p className="mt-2 text-base text-white/85 md:mt-5 md:max-w-xs md:text-lg">{l.text}</p>
        <div className={l.lottie ? "ride-in-far mt-auto hidden h-[clamp(13rem,40vh,22rem)] w-full max-w-lg pt-8 md:block" : "mt-auto hidden h-52 w-56 pt-10 md:block"}>{art}</div>
      </div>
      <div className="mt-5 pb-[calc(var(--safe-bottom)+1.5rem)] md:mt-0 md:flex md:items-center md:pb-0 md:pr-[clamp(2rem,6vw,6rem)]">
        <div className="w-full md:max-w-md"><PortalLoginForm portal={portal} next={next} loginLabel={l.login} color={color} footer={l.footer} /></div>
      </div>
    </main>
  );
}

export function PortalMark({ color, name, className = "" }: { color: string; name: string; className?: string }) {
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <span className="grid size-10 place-items-center rounded-xl bg-white" style={{ color }}><HeartPulse className="size-5" aria-hidden /></span>
      <span className="leading-tight"><b className="block text-lg">{BRAND}</b><span className="text-sm text-white/80">{name}</span></span>
    </div>
  );
}
