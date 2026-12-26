"use client";
import { cn } from "@/lib/utils";
import {
  Banknote, BarChart3, Bike, BookOpen, Boxes, Building2, Calendar, CalendarClock, ClipboardList, FileText, FlaskConical, Gauge, LayoutDashboard, LifeBuoy, Map, MapPin, Megaphone,
  Package, Palette, Settings, ShieldCheck, Stethoscope, Store, User, Users, Wallet, Zap, type LucideIcon,
} from "lucide-react";

const Icons = { Banknote, BarChart3, Bike, BookOpen, Boxes, Building2, Calendar, CalendarClock, ClipboardList, FileText, FlaskConical, Gauge, LayoutDashboard, LifeBuoy, Map, MapPin, Megaphone, Package, Palette, Settings, ShieldCheck, Stethoscope, Store, User, Users, Wallet, Zap } satisfies Record<string, LucideIcon>;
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
