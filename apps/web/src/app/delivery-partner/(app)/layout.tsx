import { DeliveryShell } from "@/components/portal/shells";
import { requireUser } from "@/lib/session";

export const metadata = { title: "Delivery partner", robots: { index: false } };
export const viewport = { themeColor: "#1c4fd6" };

export default async function L({ children }: { children: React.ReactNode }) {
  await requireUser({ roles: ["delivery"], next: "/delivery-partner" });
  return <DeliveryShell>{children}</DeliveryShell>;
}
