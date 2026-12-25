"use client";
import { FlaskConical, Home, LayoutGrid, ShoppingCart, User } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCart } from "./cart-context";
import { openCart } from "./cart-panel";
import { cn, inr } from "@/lib/utils";

const tabs = [
  { href: "/", label: "Home", icon: Home, match: (p: string) => p === "/" },
  { href: "/categories", label: "Categories", icon: LayoutGrid, match: (p: string) => p.startsWith("/categories") || p.startsWith("/medicines") },
  { href: "/lab-tests", label: "Lab Tests", icon: FlaskConical, match: (p: string) => p.startsWith("/lab-tests") || p.startsWith("/health-packages") },
  { href: "/cart", label: "Cart", icon: ShoppingCart, match: (p: string) => p.startsWith("/cart") || p.startsWith("/checkout") },
  { href: "/account", label: "Account", icon: User, match: (p: string) => p.startsWith("/account") || p.startsWith("/login") },
];

export function BottomNav() {
  const path = usePathname();
  const { count } = useCart();
  if (path.startsWith("/cart")) return null; // the cart page has its own sticky checkout bar
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 backdrop-blur md:hidden" aria-label="Primary">
      <ul className="grid grid-cols-5">
        {tabs.map((t) => {
          const active = t.match(path);
          return (
            <li key={t.href}>
              <Link href={t.href} className={cn("relative flex flex-col items-center gap-0.5 pt-2 text-[11px] font-medium", active ? "text-brand-600" : "text-ink-3")}>
                <t.icon className={cn("size-[22px]", active && "stroke-[2.4]")} />
                {t.label}
                {t.href === "/cart" && count > 0 && <span className="absolute right-[22%] top-1 grid min-w-4 place-items-center rounded-full bg-brand-500 px-1 text-[10px] font-bold text-white">{count}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function CartPill({ total }: { total?: string }) {
  const { count } = useCart();
  const path = usePathname();
  if (!count || path.startsWith("/cart") || path.startsWith("/checkout") || path.startsWith("/pay") || path.startsWith("/medicine/")) return null;
  return (
    <Link href="/cart" onClick={(e) => { e.preventDefault(); openCart(); }} className="fixed inset-x-3 bottom-[72px] z-40 flex items-center justify-between rounded-xl bg-brand-500 px-4 py-3 text-white shadow-pop md:bottom-6 md:left-auto md:right-6 md:w-80">
      <span className="flex items-center gap-2 text-sm font-semibold">
        <ShoppingCart className="size-5" /> {count} item{count > 1 ? "s" : ""} {total ? `· ${inr(total)}` : ""}
      </span>
      <span className="text-sm font-bold">View cart ›</span>
    </Link>
  );
}

export function HeaderCart() {
  const { count } = useCart();
  return (
    <Link href="/cart" onClick={(e) => { e.preventDefault(); openCart(); }} className="hidden h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-brand-600 px-4 text-sm font-semibold text-white transition hover:bg-brand-700 active:scale-95 md:flex lg:px-5">
      <ShoppingCart className="size-[18px]" aria-hidden /> {count ? `${count} item${count > 1 ? "s" : ""}` : "My Cart"}
    </Link>
  );
}

const SECTIONS = [
  { href: "/medicines", label: "Medicines", art: "/health/services/medicines.svg", match: ["/medicines", "/medicine/", "/categories"] },
  { href: "/lab-tests", label: "Lab Tests", art: "/health/labs/blood.svg", match: ["/lab-tests"] },
  { href: "/health-packages", label: "Health Packages", art: "/categories/heart-care.svg", match: ["/health-packages"] },
  { href: "/doctors", label: "Find Doctors", art: "/health/doctors/general-physician.svg", match: ["/doctor"] },
  { href: "/wellness", label: "Wellness", art: "/categories/ayurveda.svg", match: ["/wellness"] },
  { href: "/prescriptions/upload", label: "Upload Prescription", art: "/health/services/upload-rx.svg", match: ["/prescriptions"] },
];

/** Second header row on tablets and desktops: one link per section, with the current one highlighted. */
export function HeaderNav() {
  const path = usePathname();
  return (
    <nav className="hidden bg-[#edf8f1] md:block" aria-label="Services">
      <ul className="site-container no-scrollbar flex h-10 items-center gap-0.5 overflow-x-auto lg:gap-2">
        {SECTIONS.map((s) => {
          const active = s.match.some((m) => path.startsWith(m));
          return (
            <li key={s.href} className="shrink-0">
              <Link href={s.href} aria-current={active ? "page" : undefined} className={cn("flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-2 text-[13px] font-semibold transition-colors lg:px-3 lg:text-sm", active ? "bg-brand-600 text-white" : "text-ink-2 hover:bg-white hover:text-ink")}>
                {/* eslint-disable-next-line @next/next/no-img-element -- static SVG, nothing to optimise */}
                <img src={s.art} alt="" width={24} height={24} className={cn("hidden size-6 lg:block", active && "rounded-full bg-white p-0.5")} />
                {s.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
