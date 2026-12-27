import { requireUser } from "@/lib/session";
import { OrderTracker } from "./tracker";

export const metadata = { title: "Order details", robots: { index: false } };

export default async function OrderPage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ placed?: string }> }) {
  await requireUser({ next: "/account/orders" });
  const { code } = await params;
  return <OrderTracker code={code} justPlaced={(await searchParams).placed === "1"} />;
}
