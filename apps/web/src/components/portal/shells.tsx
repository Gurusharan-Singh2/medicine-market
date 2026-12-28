import { NavProgress } from "@/components/client/nav-progress";
import { Providers } from "@/components/client/providers";
import { BRAND } from "@/lib/utils";
import { HeartPulse } from "lucide-react";
import { Suspense, type CSSProperties, type ReactNode } from "react";
import { AdminMobileMenu } from "./admin-menu";
import { PortalLogout } from "./logout";
import { GroupNav, TabNav, type NavItem } from "./nav";

type Vars = CSSProperties & Record<`--${string}`, string>;
/** The brand colour names keep working inside a portal, only their values change. */
export const BLUE: Vars = { "--brand-50": "#e8efff", "--brand-100": "#d3dfff", "--brand-200": "#a9c0ff", "--brand-500": "#1c4fd6", "--brand-600": "#1c4fd6", "--brand-700": "#12338f", "--bg-2": "#f1f4fa", "--line": "#dde4ef" };
export const TEAL: Vars = { "--brand-50": "#e0f3f1", "--brand-100": "#c5e8e5", "--brand-200": "#93d1cc", "--brand-500": "#0b7a75", "--brand-600": "#0b7a75", "--brand-700": "#075450" };

/** Delivery partner: a phone app, also when it is opened on a computer. */
export function DeliveryShell({ children }: { children: ReactNode }) {
  return (
    <Providers cart={false} toastTop>
      <Suspense><NavProgress /></Suspense>
      <div style={BLUE} className="min-h-dvh bg-[#dfe6f3]">
        <div className="relative mx-auto flex min-h-dvh flex-col md:max-w-md bg-bg-2 pb-[calc(64px+var(--safe-bottom))]">
          {children}
          <TabNav className="fixed inset-x-0 bottom-0 z-40 mx-auto md:max-w-md" items={[{ href: "/delivery-partner", label: "Home", icon: "Bike" }, { href: "/delivery-partner/earnings", label: "Earnings", icon: "Wallet" }, { href: "/delivery-partner/profile", label: "Profile", icon: "User" }]} />
        </div>
      </div>
    </Providers>
  );
}

const VENDOR_NAV: NavItem[] = [
  { href: "/vendor", label: "Orders", icon: "ClipboardList" },
  { href: "/vendor/inventory", label: "Stock", icon: "Boxes" },
  { href: "/vendor/settlements", label: "Payments", icon: "Wallet" },
];

/** Pharmacy: a counter screen with a slim menu that leaves the room to the orders. */
export function VendorShell({ children }: { children: ReactNode }) {
  return (
    <Providers cart={false}>
      <Suspense><NavProgress /></Suspense>
      <div style={TEAL} className="min-h-dvh md:grid md:grid-cols-[96px_minmax(0,1fr)]">
        <aside className="sticky top-0 hidden h-dvh flex-col items-center bg-brand-600 px-2 py-5 text-white md:flex">
          <span className="grid size-11 place-items-center rounded-xl bg-white text-brand-600" title={BRAND}><HeartPulse className="size-6" aria-hidden /></span>
          <TabNav vertical items={VENDOR_NAV} className="mt-6 w-full" />
          <PortalLogout className="mt-auto flex w-full flex-col items-center gap-1 rounded-xl py-3 text-xs font-semibold hover:bg-white/15 focus-visible:outline-white" />
        </aside>
        <div className="min-w-0">
          <header className="sticky top-0 z-30 flex items-center justify-between bg-brand-600 px-4 py-2.5 text-white md:hidden" style={{ paddingTop: "calc(var(--safe-top) + 0.625rem)" }}>
            <span className="font-bold">{BRAND} <span className="font-normal text-white/85">Pharmacy</span></span>
            <PortalLogout iconOnly className="grid size-9 place-items-center rounded-full hover:bg-white/15" />
          </header>
          <main className="mx-auto max-w-[1500px] p-4 pb-24 md:p-6">{children}</main>
          <TabNav className="fixed inset-x-0 bottom-0 z-40 md:hidden" items={VENDOR_NAV} />
        </div>
      </div>
    </Providers>
  );
}

export interface NavGroup { title?: string; items: NavItem[] }

/** Admin: a dark menu in groups. On a phone the four daily pages are tabs and the whole menu opens as a sheet. */
export function AdminShell({ groups, title, name, children }: { groups: NavGroup[]; title: string; name: string; children: ReactNode }) {
  const daily = groups.flatMap((g) => g.items).slice(0, 4);
  return (
    <Providers cart={false}>
      <Suspense><NavProgress /></Suspense>
      <div className="min-h-dvh md:grid md:grid-cols-[236px_minmax(0,1fr)]">
        <aside className="sticky top-0 hidden h-dvh flex-col bg-[#1d2b45] text-white md:flex">
          <div className="px-5 pb-3 pt-5 leading-tight"><span className="text-lg font-extrabold">{BRAND}</span><span className="block text-xs text-white/70">{title}</span></div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4 [scrollbar-color:#ffffff40_transparent]"><GroupNav groups={groups} dark /></div>
          <div className="flex items-center justify-between gap-2 border-t border-white/15 px-5 py-3 text-sm"><span className="truncate font-semibold">{name}</span><PortalLogout iconOnly className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-white/15 focus-visible:outline-white" /></div>
        </aside>
        <div className="min-w-0">
          <header className="sticky top-0 z-30 flex items-center justify-between bg-[#1d2b45] px-4 py-3 text-white md:hidden" style={{ paddingTop: "calc(var(--safe-top) + 0.75rem)" }}>
            <span className="font-bold">{BRAND} <span className="font-normal text-white/80">{title}</span></span>
          </header>
          <main className="mx-auto max-w-6xl p-4 pb-24 md:p-6">{children}</main>
          <div className="pb-safe fixed inset-x-0 bottom-0 z-40 grid grid-cols-[1fr_72px] border-t border-line bg-white md:hidden">
            <TabNav bare items={daily} />
            <AdminMobileMenu groups={groups} />
          </div>
        </div>
      </div>
    </Providers>
  );
}
