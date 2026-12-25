import { PortalShell } from "@/components/portal/shell";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Delivery partner", robots: { index: false } };

export default async function L({ children }: { children: React.ReactNode }) {
  const u = await requireUser({ roles: ["delivery"], next: "/delivery-partner" });
  return (
    <PortalShell title="Delivery partner" user={u} accent="bg-info" nav={[{ href: "/delivery-partner", label: "Deliveries", icon: "Bike" }, { href: "/delivery-partner/earnings", label: "Earnings", icon: "Wallet" }]}>
      {children}
    </PortalShell>
  );
}
