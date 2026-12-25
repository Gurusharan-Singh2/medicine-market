import { PortalShell } from "@/components/portal/shell";
import { requireUser } from "@/lib/session";
export const metadata = { title: "Lab partner", robots: { index: false } };
export default async function L({ children }: { children: React.ReactNode }) {
  const u = await requireUser({ roles: ["lab"], next: "/lab-partner" });
  return <PortalShell title="Lab partner" user={u} accent="bg-teal-500" nav={[{ href: "/lab-partner", label: "Bookings", icon: "Calendar" }, { href: "/lab-partner/catalogue", label: "Tests & prices", icon: "FlaskConical" }]}>{children}</PortalShell>;
}
