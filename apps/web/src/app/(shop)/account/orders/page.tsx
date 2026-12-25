import { ProductThumb } from "@/components/shop/product-card";
import { Card, EmptyState, LinkButton } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { fmtDate, inr, statusLabel } from "@/lib/utils";
import { db, orderItems, orders, products } from "@medical/database";
import { desc, eq, inArray } from "drizzle-orm";
import { Check, ChevronRight, Clock, Package, X } from "lucide-react";
import Link from "next/link";
import { ReorderButton } from "./reorder-button";

export const metadata = { title: "My orders" };

function headline(o: { status: string; createdAt: Date; deliveredAt: Date | null; etaMins: number | null }) {
  if (o.status === "delivered" && o.deliveredAt) {
    const m = Math.max(1, Math.round((o.deliveredAt.getTime() - o.createdAt.getTime()) / 60000));
    return `Arrived in ${m} minute${m === 1 ? "" : "s"}`;
  }
  if (o.status === "cancelled") return "Order cancelled";
  if (o.status === "returned_to_vendor") return "Returned to pharmacy";
  if (o.status === "rx_review") return "Prescription under review";
  if (o.status === "pending_payment") return "Payment pending";
  if (["picked_up", "out_for_delivery", "arrived_at_customer"].includes(o.status)) return "On the way";
  return statusLabel(o.status);
}

export default async function Orders() {
  const u = await requireUser({ next: "/account/orders" });
  const rows = await db.select().from(orders).where(eq(orders.userId, u.id)).orderBy(desc(orders.id)).limit(50);
  const items = rows.length ? await db.select({ orderId: orderItems.orderId, name: orderItems.name, qty: orderItems.qty, form: products.form, slug: products.slug }).from(orderItems).innerJoin(products, eq(products.id, orderItems.productId)).where(inArray(orderItems.orderId, rows.map((r) => r.id))) : [];
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-bold md:text-2xl">My orders</h1>
      {!rows.length && <EmptyState icon={<Package className="size-6" />} title="No orders yet" body="Your medicine orders will appear here." action={<LinkButton href="/medicines">Start shopping</LinkButton>} />}
      {rows.map((o) => {
        const its = items.filter((i) => i.orderId === o.id);
        const done = o.status === "delivered";
        const bad = ["cancelled", "returned_to_vendor", "delivery_failed"].includes(o.status);
        const Icon = done ? Check : bad ? X : Clock;
        return (
          <Card key={o.id} className="overflow-hidden">
            <Link href={`/account/orders/${o.code}`} className="flex items-center gap-3 border-b border-line p-4 hover:bg-bg-2/60">
              <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${done ? "bg-brand-50 text-brand-600" : bad ? "bg-danger-bg text-danger" : "bg-warn-bg text-warn"}`}><Icon className="size-5 stroke-[2.5]" /></span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold sm:text-lg">{headline(o)}</span>
                <span className="block text-sm text-ink-3">{inr(o.total)} • {fmtDate(o.createdAt)} • #{o.code}</span>
              </span>
              <ChevronRight className="size-5 text-ink-3" />
            </Link>
            <div className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="no-scrollbar flex gap-2 overflow-x-auto">
                {its.slice(0, 5).map((i, k) => (
                  <div key={k} className="relative w-16 shrink-0 rounded-xl border border-line bg-white p-1" title={`${i.qty} × ${i.name}`}>
                    <ProductThumb name={i.name} form={i.form} className="h-14" />
                    {i.qty > 1 && <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-ink text-[10px] font-bold text-white">{i.qty}</span>}
                  </div>
                ))}
                {its.length > 5 && <span className="grid w-16 place-items-center rounded-xl border border-line text-sm font-semibold text-ink-3">+{its.length - 5}</span>}
              </div>
              <div className="flex gap-2">
                {(done || bad) && <ReorderButton code={o.code} />}
                <Link href={`/account/orders/${o.code}#help`} className="rounded-[10px] px-3 py-2 text-sm font-semibold text-ink-2 hover:bg-bg-2">Get help</Link>
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
