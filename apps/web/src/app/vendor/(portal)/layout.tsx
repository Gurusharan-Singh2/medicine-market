import { PortalShell } from "@/components/portal/shell";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Pharmacy portal", robots: { index: false } };

export default async function VendorLayout({ children }: { children: React.ReactNode }) {
  const u = await requireUser({ roles: ["vendor"], next: "/vendor" });
  return (
    <PortalShell title="Pharmacy portal" user={u} accent="bg-teal-500" nav={[
      { href: "/vendor", label: "Orders", icon: "ClipboardList" },
      { href: "/vendor/inventory", label: "Inventory", icon: "Boxes" },
      { href: "/vendor/settlements", label: "Payments", icon: "Wallet" },
    ]}>
      {children}
    </PortalShell>
  );
}
