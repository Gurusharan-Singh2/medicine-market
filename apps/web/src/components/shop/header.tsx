import { SocialLinks } from "@/components/shop/social-links";
import { HeaderCart, HeaderNav } from "@/components/client/nav";
import { HeaderShell, type HeaderNotice } from "@/components/client/header-shell";
import { LoginLink } from "@/components/client/login-link";
import { LocationButton } from "@/components/client/location-picker";
import { SearchBar } from "@/components/client/search-bar";
import { currentUser } from "@/lib/api";
import { getLocation } from "@/lib/location";
import { getActiveTheme } from "@/lib/storefront";
import { trendingSearches } from "@/lib/trending";
import { BRAND, cn, inr, etaText } from "@/lib/utils";
import { checkServiceability, currentOperations, getSetting, themeLook } from "@medical/core";
import { ArrowRight, HeartPulse, User } from "lucide-react";
import Link from "next/link";

function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("grid size-10 shrink-0 place-items-center rounded-[14px] bg-gradient-to-br from-[#2bb26d] to-brand-700 text-white", className)}>
      <HeartPulse className="size-[22px]" aria-hidden />
    </span>
  );
}

const ACCOUNT = "flex size-10 shrink-0 items-center justify-center gap-2 rounded-full bg-white text-sm font-semibold transition-colors md:size-11 md:bg-bg-2 md:hover:bg-brand-50 lg:w-auto lg:bg-transparent lg:pl-1 lg:pr-3";

const pickText = ({ title, text }: { title: string; text: string }) => ({ title, text });

/**
 * Height matters: the category sidebar and filter bar stick just below this header
 * (top-[118px] on phones, top-[106px] from tablets up), so keep it within those values.
 */
export async function SiteHeader() {
  const [loc, user, { theme, preview }, checkout, ops, hints] = await Promise.all([getLocation(), currentUser(), getActiveTheme(), getSetting("checkout"), currentOperations(), trendingSearches()]);
  const svc = loc ? await checkServiceability(loc).catch(() => null) : null;
  const state = loc ? { label: loc.label, serviceable: !!svc?.serviceable, eta: svc ? etaText(svc) : undefined, reason: svc?.reason, blocked: svc?.code === "pincode", closed: !!ops.paused, addressId: user && loc.keptFor === user.id ? loc.addressId : undefined } : null;
  const name = user?.name?.split(" ")[0];
  const freeAbove = checkout.deliveryFee.freeAbove;
  const auto = freeAbove > 0 ? { title: `Free delivery on orders above ${inr(freeAbove)}`, text: "" } : null;
  const promo = theme?.notice.enabled ? (theme.notice.title ? theme.notice : auto) : null;
  // The most important message wins: orders stopped, then surge, then the theme's own strip.
  const notice: HeaderNotice | null = ops.paused ? { kind: "paused", ...pickText(ops.paused) } : ops.surge ? { kind: "surge", ...pickText(ops.surge) } : promo ? { kind: "theme", ...pickText(promo) } : null;
  const face = (
    <>
      <span className="grid place-items-center rounded-full lg:size-9 lg:bg-brand-50 lg:text-brand-700">
        {name ? <span className="text-[15px] font-bold uppercase text-brand-700">{name[0]}</span> : <User className="size-5" aria-hidden />}
      </span>
      <span className="hidden max-w-24 truncate lg:inline">{user ? (name ?? "Account") : "Login"}</span>
    </>
  );
  return (
    <HeaderShell theme={theme && { from: theme.colors.from, snow: themeLook(theme).snow }} notice={notice}>
      {preview && theme && (
        <div className="flex items-center justify-center gap-3 bg-ink px-4 py-1.5 text-xs font-semibold text-white">
          Preview: {theme.name} (only you can see this)
          <span className="hidden md:inline">Themes show on phones: make this window narrow to see it.</span>
          <a href="/api/v1/admin/theme-preview" className="underline">Stop</a>
        </div>
      )}
      <div className="site-container flex items-center gap-2.5 py-2 md:h-16 md:gap-3 md:py-0 lg:gap-5">
        <Link href="/" className="flex shrink-0 items-center gap-2" aria-label={`${BRAND} home`}>
          <Logo />
          <span className="hidden text-xl font-extrabold tracking-tight text-brand-700 lg:inline">{BRAND}</span>
        </Link>
        <div className="min-w-0 flex-1 md:max-w-[210px] md:flex-none md:rounded-2xl md:bg-bg-2 md:px-3.5 md:py-2 md:transition-colors md:hover:bg-brand-50 xl:max-w-[260px]">
          <LocationButton initial={state} loggedIn={!!user} />
        </div>
        <div className="hidden min-w-0 flex-1 md:block">
          <SearchBar hints={hints} />
        </div>
        {user ? <Link href="/account" className={ACCOUNT} aria-label="Account">{face}</Link> : <LoginLink className={ACCOUNT} aria-label="Login">{face}</LoginLink>}
        <HeaderCart />
      </div>
      <HeaderNav />
      <div className="px-4 pb-2.5 md:hidden">
        <SearchBar hints={hints} />
      </div>
    </HeaderShell>
  );
}

const PARTNER_CARDS = [
  { title: "Own a pharmacy?", body: "Register your store and take orders from customers near you.", cta: "Register now", href: "/vendor/register", art: "pharmacy", card: "bg-[#d5eee0]", panel: "bg-[#b4dfc6]", text: "text-[#0d4a2b]", button: "bg-[#0d4a2b]" },
  { title: "Deliver with us", body: "Become a delivery partner and deliver medicines in your area.", cta: "Join now", href: "/delivery-partner/register", art: "delivery", card: "bg-[#fff0cc]", panel: "bg-[#ffdf94]", text: "text-[#5f3a05]", button: "bg-[#5f3a05]" },
];

const FOOTER_LINKS: { title: string; links: [label: string, href: string][] }[] = [
  { title: "Services", links: [["Medicines", "/medicines"], ["Lab tests", "/lab-tests"], ["Health packages", "/health-packages"], ["Doctors", "/doctors"], ["Upload prescription", "/prescriptions/upload"], ["Wellness", "/wellness"]] },
  { title: "Your account", links: [["My account", "/account"], ["Help & support", "/help"], ["Orders", "/account/orders"], ["Lab bookings", "/account/lab-bookings"], ["Appointments", "/account/appointments"], ["Prescriptions", "/account/prescriptions"]] },
  { title: "Partners", links: [["Register your pharmacy", "/vendor/register"], ["Become a delivery partner", "/delivery-partner/register"], ["Lab partner login", "/lab-partner"], ["Doctor login", "/doctor"], ["Download Android Apps", "/apps"]] },
  { title: "Policies (drafts)", links: [["Privacy policy", "/legal/privacy-policy"], ["Terms", "/legal/terms"], ["Refunds & cancellation", "/legal/refund-policy"], ["Prescription policy", "/legal/prescription-policy"], ["Grievance redressal", "/legal/grievance"]] },
];

export function SiteFooter() {
  return (
    <footer className="mt-10 rounded-t-3xl bg-[#e3f4ea] pb-44 md:rounded-t-[40px] md:pb-0">
      <div className="site-container pt-6 md:pt-10">
        <div className="grid gap-3 md:grid-cols-2">
          {PARTNER_CARDS.map((p) => (
            <Link key={p.href} href={p.href} className={cn("group relative flex min-h-44 overflow-hidden rounded-2xl transition duration-200 hover:-translate-y-0.5 hover:shadow-pop active:scale-[0.985]", p.card, p.text)}>
              <span className={cn("absolute inset-y-0 right-0 w-[46%] rounded-tl-[45%_100%]", p.panel)} aria-hidden />
              {/* eslint-disable-next-line @next/next/no-img-element -- static SVG, nothing to optimise */}
              <img src={`/health/partners/${p.art}.svg`} alt="" width={250} height={180} loading="lazy" decoding="async" className="absolute bottom-2 right-2 w-[42%] max-w-[230px] transition-transform duration-300 group-hover:scale-105" />
              <div className="relative flex w-[56%] flex-col items-start p-4 md:p-6">
                <h2 className="text-lg font-extrabold leading-tight tracking-tight md:text-xl">{p.title}</h2>
                <p className="mb-3 mt-1.5 text-[13px] leading-snug opacity-85 md:text-sm">{p.body}</p>
                <span className={cn("mt-auto flex items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-[13px] font-semibold text-white", p.button)}>
                  {p.cta} <ArrowRight className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden />
                </span>
              </div>
            </Link>
          ))}
        </div>

        <div className="grid gap-8 py-8 md:py-12 lg:grid-cols-[1.1fr_2.6fr] lg:gap-14">
          <div>
            <Link href="/" className="inline-flex items-center gap-2" aria-label={`${BRAND} home`}>
              <Logo />
              <span className="text-xl font-extrabold tracking-tight text-brand-700">{BRAND}</span>
            </Link>
            <p className="mt-3 max-w-md text-[13px] leading-relaxed text-ink-2">Medicines are dispensed only by licensed retail pharmacies. Prescription medicines require a verified prescription.</p>
            <div className="mt-4 text-xs font-semibold text-ink-2">Ways to pay</div>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {["UPI", "Cards", "Net banking", "Cash on delivery"].map((m) => <li key={m} className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold">{m}</li>)}
            </ul>
            <SocialLinks brand={BRAND} />
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-7 md:grid-cols-4">
            {FOOTER_LINKS.map((c) => (
              <nav key={c.title} aria-label={c.title}>
                <h2 className="mb-1.5 text-sm font-bold">{c.title}</h2>
                <ul className="text-sm text-ink-2">
                  {c.links.map(([label, href]) => <li key={href}><Link href={href} className="block py-1.5 transition-colors hover:text-brand-700 hover:underline">{label}</Link></li>)}
                </ul>
              </nav>
            ))}
          </div>
        </div>
      </div>
      <div className="border-t border-[#c5e2d1]">
        <div className="site-container flex flex-col gap-1 py-4 text-xs text-ink-2 md:flex-row md:justify-between">
          <span>© {new Date().getFullYear()} {BRAND}</span>
          <span>Development build with fictional demo data.</span>
        </div>
      </div>
    </footer>
  );
}
