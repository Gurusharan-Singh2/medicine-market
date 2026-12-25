import { HeaderCart } from "@/components/client/nav";
import { LocationButton } from "@/components/client/location-picker";
import { SearchBar } from "@/components/client/search-bar";
import { currentUser } from "@/lib/api";
import { getLocation } from "@/lib/location";
import { BRAND } from "@/lib/utils";
import { checkServiceability } from "@medical/core";
import { HeartPulse, User } from "lucide-react";
import Link from "next/link";

export async function SiteHeader() {
  const [loc, user] = await Promise.all([getLocation(), currentUser()]);
  const svc = loc ? await checkServiceability(loc).catch(() => null) : null;
  const state = loc ? { label: loc.label, serviceable: !!svc?.serviceable, etaMins: svc?.etaMins, reason: svc?.reason, blocked: svc?.code === "pincode" } : null;
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white/95 backdrop-blur" style={{ paddingTop: "var(--safe-top)" }}>
      <div className="site-container flex items-center gap-3 py-2.5 md:gap-6">
        <Link href="/" className="hidden items-center gap-1.5 md:flex" aria-label={`${BRAND} home`}>
          <span className="grid size-9 place-items-center rounded-xl bg-brand-500 text-white">
            <HeartPulse className="size-5" />
          </span>
          <span className="text-lg font-extrabold tracking-tight text-brand-700">{BRAND}</span>
        </Link>
        <div className="min-w-0 flex-1 md:flex-none md:border-l md:border-line md:pl-6">
          <LocationButton initial={state} loggedIn={!!user} />
        </div>
        <div className="hidden flex-1 md:block">
          <SearchBar />
        </div>
        <Link href={user ? "/account" : "/login"} className="grid size-10 place-items-center rounded-full bg-bg-2 md:size-auto md:bg-transparent md:px-2 md:text-sm md:font-medium" aria-label="Account">
          <User className="size-5 md:hidden" />
          <span className="hidden md:inline">{user ? (user.name?.split(" ")[0] ?? "Account") : "Login"}</span>
        </Link>
        <HeaderCart />
      </div>
      <nav className="site-container hidden gap-6 pb-2 text-sm font-medium text-ink-2 md:flex" aria-label="Services">
        <Link href="/medicines" className="hover:text-brand-600">Medicines</Link>
        <Link href="/lab-tests" className="hover:text-brand-600">Lab Tests</Link>
        <Link href="/health-packages" className="hover:text-brand-600">Health Packages</Link>
        <Link href="/doctors" className="hover:text-brand-600">Find Doctors</Link>
        <Link href="/wellness" className="hover:text-brand-600">Wellness</Link>
        <Link href="/prescriptions/upload" className="hover:text-brand-600">Upload Prescription</Link>
      </nav>
      <div className="px-4 pb-2.5 md:hidden">
        <SearchBar />
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-10 border-t border-line bg-white pb-24 md:pb-6">
      <div className="site-container grid gap-6 py-8 text-sm text-ink-2 sm:grid-cols-4">
        <div>
          <div className="font-extrabold text-brand-700">{BRAND}</div>
          <p className="mt-2 text-xs text-ink-3">Development build with fictional demo data. Medicines are dispensed only by licensed retail pharmacies; prescription medicines require a verified prescription.</p>
        </div>
        <div className="space-y-1.5">
          <div className="font-semibold text-ink">Services</div>
          <Link className="block" href="/medicines">Medicines</Link>
          <Link className="block" href="/lab-tests">Lab tests</Link>
          <Link className="block" href="/doctors">Doctors</Link>
          <Link className="block" href="/wellness">Wellness</Link>
        </div>
        <div className="space-y-1.5">
          <div className="font-semibold text-ink">Partners</div>
          <Link className="block" href="/vendor/register">Register your pharmacy</Link>
          <Link className="block" href="/delivery-partner/register">Become a delivery partner</Link>
          <Link className="block" href="/lab-partner">Lab partner login</Link>
          <Link className="block" href="/doctor">Doctor login</Link>
        </div>
        <div className="space-y-1.5">
          <div className="font-semibold text-ink">Policies (drafts)</div>
          <Link className="block" href="/legal/privacy-policy">Privacy policy</Link>
          <Link className="block" href="/legal/terms">Terms</Link>
          <Link className="block" href="/legal/refund-policy">Refunds & cancellation</Link>
          <Link className="block" href="/legal/prescription-policy">Prescription policy</Link>
          <Link className="block" href="/legal/grievance">Grievance redressal</Link>
        </div>
      </div>
    </footer>
  );
}
