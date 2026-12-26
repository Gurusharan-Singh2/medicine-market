import { PortalShell } from "@/components/portal/shell";
import type { NavItem } from "@/components/portal/nav";
import { requireUser } from "@/lib/session";
import { can, type Permission } from "@medical/core";

export const metadata = { title: "Admin", robots: { index: false } };

const NAV: (NavItem & { perm?: Permission })[] = [
  { href: "/admin", label: "Dashboard", icon: "LayoutDashboard" },
  { href: "/admin/orders", label: "Orders", icon: "Package", perm: "orders.view_all" },
  { href: "/admin/operations", label: "Surge & orders", icon: "Zap", perm: "orders.manage" },
  { href: "/admin/prescriptions", label: "Prescriptions", icon: "FileText", perm: "prescriptions.review" },
  { href: "/admin/fleet", label: "Live fleet", icon: "Map", perm: "orders.view_all" },
  { href: "/admin/support", label: "Support", icon: "LifeBuoy", perm: "support.handle" },
  { href: "/admin/vendors", label: "Pharmacies", icon: "Store", perm: "vendors.verify" },
  { href: "/admin/partners", label: "Delivery partners", icon: "Bike", perm: "partners.verify" },
  { href: "/admin/labs-doctors", label: "Labs & doctors", icon: "Stethoscope", perm: "labs.verify" },
  { href: "/admin/catalogue", label: "Catalogue", icon: "Boxes", perm: "catalog.manage" },
  { href: "/admin/payouts", label: "Payout rules", icon: "Banknote", perm: "payouts.configure" },
  { href: "/admin/finance", label: "Finance", icon: "Wallet", perm: "finance.view" },
  { href: "/admin/marketing", label: "Coupons", icon: "Megaphone", perm: "coupons.manage" },
  { href: "/admin/refills", label: "Refill reminders", icon: "CalendarClock", perm: "coupons.manage" },
  { href: "/admin/storefront", label: "Home page & themes", icon: "Palette", perm: "coupons.manage" },
  { href: "/admin/cms", label: "Wellness CMS", icon: "BookOpen", perm: "cms.write" },
  { href: "/admin/areas", label: "Delivery areas", icon: "MapPin", perm: "settings.manage" },
  { href: "/admin/settings", label: "Settings", icon: "Settings", perm: "settings.manage" },
  { href: "/admin/users", label: "Users & roles", icon: "Users", perm: "users.manage" },
  { href: "/admin/audit", label: "Audit log", icon: "ShieldCheck", perm: "audit.view" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await requireUser({ roles: ["admin", "support"], next: "/admin" });
  const nav = NAV.filter((n) => !n.perm || can(u.role, n.perm)).map(({ perm: _p, ...n }) => n);
  return <PortalShell title={u.role === "admin" ? "Super admin" : "Operations & support"} user={u} accent="bg-ink" nav={nav}>{children}</PortalShell>;
}
