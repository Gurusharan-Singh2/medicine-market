import { PortalShell } from "@/components/portal/shell";
import { requireUser } from "@/lib/session";
export const metadata = { title: "Doctor portal", robots: { index: false } };
export default async function L({ children }: { children: React.ReactNode }) {
  const u = await requireUser({ roles: ["doctor"], next: "/doctor" });
  return <PortalShell title="Doctor portal" user={u} accent="bg-info" nav={[{ href: "/doctor", label: "Appointments", icon: "Calendar" }, { href: "/doctor/calls", label: "Calls", icon: "Phone" }]}>{children}</PortalShell>;
}
