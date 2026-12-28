"use client";
import { cn } from "@/lib/utils";
import {
  Banknote, BarChart3, Bell, Bike, BookOpen, Boxes, Building2, Calendar, CalendarClock, ClipboardList, FileText, FlaskConical, Gauge, Gift, LayoutDashboard, LifeBuoy, Map, MapPin, Megaphone,
  Package, Palette, Phone, Settings, ShieldCheck, Stethoscope, Store, User, Users, Wallet, Zap, type LucideIcon,
} from "lucide-react";

const Icons = { Banknote, BarChart3, Bell, Bike, BookOpen, Boxes, Building2, Calendar, CalendarClock, ClipboardList, FileText, FlaskConical, Gauge, Gift, LayoutDashboard, LifeBuoy, Map, MapPin, Megaphone, Package, Palette, Phone, Settings, ShieldCheck, Stethoscope, Store, User, Users, Wallet, Zap } satisfies Record<string, LucideIcon>;
import Link from "next/link";
import { usePathname } from "next/navigation";

export interface NavItem {
  href: string;
  label: string;
  icon: keyof typeof Icons;
}

export function PortalNav({ items, variant }: { items: NavItem[]; variant: "side" | "bottom" }) {
  const path = usePathname();
  const active = (h: string) => path === h || (h.split("/").length > 2 && path.startsWith(h));
  if (variant === "side")
    return (
      <nav className="flex flex-col gap-0.5 px-2" aria-label="Portal">
        {items.map((i) => {
          const I = Icons[i.icon] as LucideIcon;
          return (
            <Link key={i.href} href={i.href} className={cn("flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium", active(i.href) ? "bg-brand-50 text-brand-700" : "text-ink-2 hover:bg-bg-2")}>
              <I className="size-4" /> {i.label}
            </Link>
          );
        })}
      </nav>
    );
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white md:hidden" aria-label="Portal">
      <ul className="grid" style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
        {items.map((i) => {
          const I = Icons[i.icon] as LucideIcon;
          return (
            <li key={i.href}>
              <Link href={i.href} className={cn("flex flex-col items-center gap-0.5 pt-2 text-[10px] font-medium", active(i.href) ? "text-brand-600" : "text-ink-3")}>
                <I className="size-5" /> {i.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Tabs with an icon and a word: at the bottom of a phone, or as a slim vertical menu on a coloured background. */
export function TabNav({ items, className, vertical, bare }: { items: NavItem[]; className?: string; vertical?: boolean; bare?: boolean }) {
  const path = usePathname();
  const root = items[0]?.href ?? "";
  const active = (h: string) => path === h || (h !== root && path.startsWith(`${h}/`));
  return (
    <nav aria-label="Main" className={cn(vertical ? "flex flex-col gap-1.5" : "grid", !vertical && !bare && "pb-safe border-t border-line bg-white", className)} style={vertical ? undefined : { gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
      {items.map((i) => {
        const I = Icons[i.icon] as LucideIcon;
        const on = active(i.href);
        return (
          <Link key={i.href} href={i.href} aria-current={on ? "page" : undefined} className={vertical ? cn("flex flex-col items-center gap-1 rounded-xl py-3 text-xs font-semibold focus-visible:outline-white", on ? "bg-white/20" : "hover:bg-white/10") : cn("flex flex-col items-center gap-0.5 pt-2 text-[11px] font-medium", !bare && "pb-2", on ? "font-bold text-brand-600" : "text-ink-3")}>
            <I className={vertical ? "size-6" : "size-5"} aria-hidden /> <span className="max-w-full truncate">{i.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/** A long menu under short group titles. */
export function GroupNav({ groups, dark, onPick }: { groups: { title?: string; items: NavItem[] }[]; dark?: boolean; onPick?: () => void }) {
  const path = usePathname();
  const active = (h: string) => path === h || (h !== "/admin" && path.startsWith(`${h}/`));
  return (
    <nav aria-label="Main" className={dark ? "space-y-4" : "space-y-3"}>
      {groups.map((g) => (
        <div key={g.title ?? "top"}>
          {g.title && <div className={cn("px-3 pb-1 text-xs font-semibold", dark ? "text-white/60" : "text-ink-3")}>{g.title}</div>}
          <div className={dark ? "space-y-0.5" : "grid grid-cols-2 gap-1"}>
            {g.items.map((i) => {
              const I = Icons[i.icon] as LucideIcon;
              const on = active(i.href);
              return (
                <Link key={i.href} href={i.href} onClick={onPick} aria-current={on ? "page" : undefined} className={cn("flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium", dark ? cn("focus-visible:outline-white", on ? "bg-white/18 font-semibold text-white" : "text-white/85 hover:bg-white/10") : on ? "bg-brand-50 text-brand-700" : "bg-bg-2 text-ink-2")}>
                  <I className="size-[18px] shrink-0" aria-hidden /> {i.label}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}
