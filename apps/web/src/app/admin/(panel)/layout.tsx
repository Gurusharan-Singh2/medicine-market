import type { NavItem } from "@/components/portal/nav";
import { AdminShell } from "@/components/portal/shells";
import { requireUser } from "@/lib/session";
import { can, type Permission } from "@medical/core";

export const metadata = { title: "Admin", robots: { index: false } };
export const viewport = { themeColor: "#1d2b45" };

const NAV: { title?: string; items: (NavItem & { perm?: Permission })[] }[] = [
  { items: [
    { href: "/admin", label: "Dashboard", icon: "LayoutDashboard" },
  ] },
  { title: "Every day", items: [
    { href: "/admin/orders", label: "Orders", icon: "Package", perm: "orders.view_all" },
    { href: "/admin/prescriptions", label: "Prescriptions", icon: "FileText", perm: "prescriptions.review" },
    { href: "/admin/support", label: "Support", icon: "LifeBuoy", perm: "support.handle" },
    { href: "/admin/fleet", label: "Live fleet", icon: "Map", perm: "orders.view_all" },
    { href: "/admin/operations", label: "Surge & orders", icon: "Zap", perm: "orders.manage" },
  ] },
  { title: "Partners", items: [
    { href: "/admin/vendors", label: "Stores", icon: "Store", perm: "vendors.verify" },
    { href: "/admin/partners", label: "Delivery partners", icon: "Bike", perm: "partners.verify" },
    { href: "/admin/labs-doctors", label: "Labs & doctors", icon: "Stethoscope", perm: "labs.verify" },
    { href: "/admin/areas", label: "Delivery areas", icon: "MapPin", perm: "settings.manage" },
    { href: "/admin/delivery-rules", label: "Delivery rules", icon: "Gauge", perm: "settings.manage" },
  ] },
  { title: "Shop", items: [
    { href: "/admin/catalogue", label: "Catalogue", icon: "Boxes", perm: "catalog.manage" },
    { href: "/admin/storefront", label: "Home page & themes", icon: "Palette", perm: "coupons.manage" },
    { href: "/admin/marketing", label: "Coupons", icon: "Megaphone", perm: "coupons.manage" },
    { href: "/admin/spin", label: "Spin the wheel", icon: "Gift", perm: "coupons.manage" },
    { href: "/admin/refills", label: "Refill reminders", icon: "CalendarClock", perm: "coupons.manage" },
    { href: "/admin/notifications", label: "Notifications", icon: "Bell", perm: "settings.manage" },
    { href: "/admin/cms", label: "Wellness CMS", icon: "BookOpen", perm: "cms.write" },
  ] },
  { title: "Money", items: [
    { href: "/admin/finance", label: "Finance", icon: "Wallet", perm: "finance.view" },
    { href: "/admin/payouts", label: "Payout rules", icon: "Banknote", perm: "payouts.configure" },
  ] },
  { title: "System", items: [
    { href: "/admin/settings", label: "Settings", icon: "Settings", perm: "settings.manage" },
    { href: "/admin/users", label: "Users & roles", icon: "Users", perm: "users.manage" },
    { href: "/admin/audit", label: "Audit log", icon: "ShieldCheck", perm: "audit.view" },
  ] },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await requireUser({ roles: ["admin", "support"], next: "/admin" });
  const groups = NAV.map((g) => ({ title: g.title, items: g.items.filter((i) => !i.perm || can(u.role, i.perm)).map(({ href, label, icon }) => ({ href, label, icon })) })).filter((g) => g.items.length);
  return <AdminShell groups={groups} title={u.role === "admin" ? "Admin" : "Support"} name={u.name ?? u.email ?? ""}>{children}</AdminShell>;
}
