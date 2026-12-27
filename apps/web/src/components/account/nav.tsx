"use client";
import { api } from "@/components/client/fetcher";
import { disablePush } from "@/components/client/push";
import { cn } from "@/lib/utils";
import { ArrowLeft, Bell, Calendar, CalendarClock, ChevronRight, FileText, FlaskConical, Heart, LifeBuoy, LogOut, MapPin, Package, ShieldCheck, User } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

export const ACCOUNT_NAV = [
  { href: "/account", label: "Profile details", icon: User, exact: true },
  { href: "/account/orders", label: "My orders", icon: Package },
  { href: "/account/refills", label: "Refill reminders", icon: CalendarClock },
  { href: "/account/addresses", label: "My addresses", icon: MapPin },
  { href: "/account/prescriptions", label: "My prescriptions", icon: FileText },
  { href: "/account/lab-bookings", label: "Lab tests & reports", icon: FlaskConical },
  { href: "/account/appointments", label: "Doctor appointments", icon: Calendar },
  { href: "/account/wishlist", label: "Wishlist", icon: Heart },
  { href: "/account/notifications", label: "Notifications", icon: Bell },
  { href: "/account/privacy", label: "Account privacy", icon: ShieldCheck },
  { href: "/help", label: "Help & support", icon: LifeBuoy },
];

function useActive() {
  const path = usePathname();
  return (href: string, exact?: boolean) => (exact ? path === href || path === `${href}/profile` : path === href || path.startsWith(`${href}/`));
}

function Logout({ className }: { className?: string }) {
  const router = useRouter();
  return (
    <button
      onClick={async () => {
        await disablePush();
        await api("/api/v1/auth/logout", { method: "POST" });
        router.push("/");
        router.refresh();
      }}
      className={className}
    >
      <LogOut className="size-5 text-ink-3" /> <span className="flex-1 text-left">Log out</span>
    </button>
  );
}

/** Desktop sidebar (always) — on mobile it is the account home menu, hidden on sub-pages. */
export function AccountNav({ name, contact }: { name: string | null; contact: string }) {
  const path = usePathname();
  const active = useActive();
  const home = path === "/account";
  return (
    <aside className={cn("md:block", home ? "block" : "hidden")}>
      <div className="overflow-hidden rounded-card border border-line bg-white md:sticky md:top-32">
        <div className="flex items-center gap-3 border-b border-line px-4 py-5">
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-brand-50 text-lg font-bold text-brand-700">{(name ?? contact).replace(/[^A-Za-z0-9]/g, "").slice(0, 1).toUpperCase() || "U"}</span>
          <div className="min-w-0">
            <div className="truncate font-bold">{name ?? "Hello!"}</div>
            <div className="truncate text-sm text-ink-3">{contact}</div>
          </div>
        </div>
        <nav aria-label="Account">
          <ul className="divide-y divide-line">
            {ACCOUNT_NAV.map((i) => {
              const on = active(i.href, i.exact);
              return (
                <li key={i.href}>
                  {/* On phones the account page is this menu, so the profile has a page of its own. */}
                  {i.exact && <Link href="/account/profile" className="flex items-center gap-3 px-4 py-3.5 text-[15px] text-ink-2 md:hidden"><i.icon className="size-5 text-ink-3" /><span className="flex-1">{i.label}</span><ChevronRight className="size-4 text-ink-3" /></Link>}
                  <Link href={i.href} aria-current={on ? "page" : undefined} className={cn("relative flex items-center gap-3 px-4 py-3.5 text-[15px]", i.exact && "max-md:hidden", on ? "bg-brand-50/70 font-semibold text-ink" : "text-ink-2 hover:bg-bg-2")}>
                    {on && <span className="absolute inset-y-0 left-0 w-1 bg-brand-600" />}
                    <i.icon className={cn("size-5", on ? "text-brand-600" : "text-ink-3")} />
                    <span className="flex-1">{i.label}</span>
                    <ChevronRight className="size-4 text-ink-3 md:hidden" />
                  </Link>
                </li>
              );
            })}
            <li className="flex flex-wrap gap-x-5 px-4 py-2 text-[13px] text-ink-3 md:hidden">
              {[["Privacy", "privacy-policy"], ["Terms", "terms"], ["Refunds", "refund-policy"], ["Prescriptions", "prescription-policy"], ["Complaints", "grievance"]].map(([label, slug]) => <Link key={slug} href={`/legal/${slug}`} className="py-2 underline underline-offset-2">{label}</Link>)}
            </li>
            <li>
              <Logout className="flex w-full items-center gap-3 px-4 py-3.5 text-[15px] text-ink-2 hover:bg-bg-2" />
            </li>
          </ul>
        </nav>
      </div>
    </aside>
  );
}

/** Mobile back bar on account sub-pages. */
export function AccountBack() {
  const path = usePathname();
  if (path === "/account") return null;
  const parent = path.split("/").length > 3 ? path.split("/").slice(0, 3).join("/") : "/account";
  return (
    <Link href={parent} className="mb-3 inline-flex items-center gap-2 text-sm font-semibold text-ink-2 md:hidden">
      <ArrowLeft className="size-4" /> {parent === "/account" ? "Account" : "Back"}
    </Link>
  );
}
