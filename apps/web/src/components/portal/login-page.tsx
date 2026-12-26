import { currentUser } from "@/lib/api";
import { PORTALS, safeNext, type Portal } from "@/lib/portals";
import { BRAND } from "@/lib/utils";
import { HeartPulse } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { PortalLoginForm } from "./login-form";

const link = "font-bold text-white underline underline-offset-2";

function AdminArt() {
  return (
    <svg viewBox="0 0 240 170" className="w-full" aria-hidden>
      <g fill="none" stroke="#fff" strokeOpacity=".4" strokeWidth="2"><rect x="10" y="12" width="134" height="88" rx="10" /><rect x="156" y="12" width="74" height="40" rx="10" /><rect x="156" y="60" width="74" height="40" rx="10" /><rect x="10" y="112" width="220" height="46" rx="10" /></g>
      <path d="M26 82 50 62l20 10 28-34 30 18" fill="none" stroke="#ffc64d" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="176" cy="32" r="7" fill="#4fd18b" /><circle cx="176" cy="80" r="7" fill="#ffc64d" />
      <path d="M194 32h22M194 80h22M28 135h70M118 135h40" stroke="#fff" strokeOpacity=".7" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

const LOOK: Record<Exclude<Portal, "shop">, { color: string; name: string; title: string; text: string; login: string; art?: string; footer?: ReactNode }> = {
  delivery: { color: "#12338f", name: "Delivery partner", title: "Ready to ride?", text: "Sign in to go online and get delivery requests.", login: "Mobile number or email", art: "/health/partners/delivery.svg", footer: <>New here? <Link className={link} href="/delivery-partner/register">Become a delivery partner</Link></> },
  vendor: { color: "#075450", name: "Pharmacy", title: "Open your counter", text: "Sign in to see new orders, stock and payments.", login: "Email or mobile number", art: "/health/partners/pharmacy.svg", footer: <>Own a pharmacy? <Link className={link} href="/vendor/register">Register your store</Link></> },
  admin: { color: "#101a2c", name: "Admin", title: "Control room", text: `For ${BRAND} staff only.`, login: "Email" },
  lab: { color: "#4a2a7d", name: "Lab partner", title: "Today's samples", text: "Sign in to see bookings and upload reports.", login: "Email or mobile number", art: "/health/labs/blood.svg" },
  doctor: { color: "#6b2342", name: "Doctor", title: "Your patients today", text: "Sign in to see your appointments.", login: "Email or mobile number", art: "/health/doctors/general-physician.svg" },
};

/** Login page of one portal: its own colour, words and picture, so that people see at once where they are. */
export async function PortalLoginPage({ portal, searchParams }: { portal: Exclude<Portal, "shop">; searchParams: Promise<{ next?: string }> }) {
  const next = safeNext(portal, (await searchParams).next);
  if (await currentUser(portal)) redirect(next ?? PORTALS[portal].home);
  const l = LOOK[portal];
  const art = l.art ? <img src={l.art} alt="" className="w-full" /> : <AdminArt />; // eslint-disable-line @next/next/no-img-element -- small SVG
  return (
    <main className="flex min-h-dvh flex-col px-6 pb-6 text-white md:grid md:grid-cols-[1.1fr_1fr] md:px-0 md:pb-0" style={{ background: l.color, paddingTop: "var(--safe-top)" }}>
      <div className="flex flex-col md:p-[clamp(2rem,5vw,4.5rem)]">
        <div className="flex items-center gap-3 pt-7 md:pt-0">
          <span className="grid size-10 place-items-center rounded-xl bg-white" style={{ color: l.color }}><HeartPulse className="size-5" aria-hidden /></span>
          <span className="leading-tight"><b className="block text-lg">{BRAND}</b><span className="text-sm text-white/80">{l.name}</span></span>
        </div>
        <h1 className="mt-10 max-w-[9ch] text-[42px] font-extrabold leading-[1.02] tracking-tight text-balance md:mt-[9vh] md:text-[clamp(3.25rem,6.2vw,5.5rem)]">{l.title}</h1>
        <p className="mt-3 max-w-xs text-base text-white/85 md:mt-5 md:text-lg">{l.text}</p>
        <div className="mt-auto hidden w-56 pt-10 md:block">{art}</div>
      </div>
      <div className="mt-7 md:mt-0 md:flex md:items-center md:pr-[clamp(2rem,6vw,6rem)]">
        <div className="w-full max-w-md"><PortalLoginForm portal={portal} next={next} loginLabel={l.login} color={l.color} footer={l.footer} /></div>
      </div>
      <div className="mt-auto flex justify-end pt-8 md:hidden"><div className="w-32">{art}</div></div>
    </main>
  );
}
