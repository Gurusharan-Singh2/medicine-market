import { VendorShell } from "@/components/portal/shells";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Pharmacy", robots: { index: false } };
export const viewport = { themeColor: "#0b7a75" };

export default async function VendorLayout({ children }: { children: React.ReactNode }) {
  await requireUser({ roles: ["vendor"], next: "/vendor" });
  return <VendorShell>{children}</VendorShell>;
}
