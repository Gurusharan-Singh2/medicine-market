import { requireUser } from "@/lib/session";
import { OrderTracker } from "./tracker";

export const metadata = { title: "Order details", robots: { index: false } };

export default async function OrderPage({ params }: { params: Promise<{ code: string }> }) {
  await requireUser({ next: "/account/orders" });
  const { code } = await params;
  return <OrderTracker code={code} />;
}
