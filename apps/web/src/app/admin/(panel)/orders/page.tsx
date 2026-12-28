import { ActionButton } from "@/components/portal/action-button";
import { Badge, Card, statusTone } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { fmtDate, inr, statusLabel } from "@/lib/utils";
import { can, refundsOf } from "@medical/core";
import { db, deliveryAssignments, deliveryPartners, orderItems, orders, payments, refunds, users, vendors, ORDER_STATUSES } from "@medical/database";
import { and, desc, eq, inArray, type SQL } from "drizzle-orm";
import Link from "next/link";
import { AssignButton } from "./assign";

const A = "/api/v1/admin/actions";

export default async function AdminOrders({ searchParams }: { searchParams: Promise<{ status?: string; code?: string }> }) {
  const u = await requireUser({ roles: ["admin", "support"], permission: "orders.view_all" });
  const sp = await searchParams;
  const conds: SQL[] = [];
  if (sp.status && (ORDER_STATUSES as readonly string[]).includes(sp.status)) conds.push(eq(orders.status, sp.status as (typeof ORDER_STATUSES)[number]));
  if (sp.status === "refund_pending") conds.push(inArray(orders.id, db.select({ id: payments.refId }).from(refunds).innerJoin(payments, eq(payments.id, refunds.paymentId)).where(and(eq(payments.refType, "order"), eq(refunds.status, "requested")))));
  if (sp.code) conds.push(eq(orders.code, sp.code.trim().replace(/^#/, "").toUpperCase()));
  const rows = await db.select({ o: orders, customer: users.name, phone: users.phone, vendor: vendors.businessName }).from(orders).innerJoin(users, eq(users.id, orders.userId)).leftJoin(vendors, eq(vendors.id, orders.vendorId)).where(conds.length ? and(...conds) : undefined).orderBy(desc(orders.id)).limit(60);
  const ids = rows.map((r) => r.o.id);
  const [items, riders, payRows, refs] = ids.length ? await Promise.all([
    db.select({ orderId: orderItems.orderId, name: orderItems.name, qty: orderItems.qty }).from(orderItems).where(inArray(orderItems.orderId, ids)),
    db.select({ orderId: deliveryAssignments.orderId, name: deliveryPartners.name, status: deliveryAssignments.status }).from(deliveryAssignments).innerJoin(deliveryPartners, eq(deliveryPartners.id, deliveryAssignments.partnerId)).where(and(inArray(deliveryAssignments.orderId, ids), inArray(deliveryAssignments.status, ["offered", "accepted", "completed", "failed"]))),
    db.select({ refId: payments.refId, provider: payments.provider, providerPaymentId: payments.providerPaymentId, status: payments.status }).from(payments).where(and(eq(payments.refType, "order"), inArray(payments.refId, ids))),
    refundsOf(ids),
  ]) : [[], [], [], []];
  const payByOrder = new Map(payRows.map((p) => [p.refId, p]));
  const manage = can(u.role, "orders.manage");
  const filters = ["refund_pending", "pending_payment", "awaiting_vendor", "rx_review", "vendor_accepted", "ready_for_pickup", "searching_partner", "out_for_delivery", "delivered", "cancelled", "delivery_failed"];
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Orders</h1>
      <div className="no-scrollbar flex gap-2 overflow-x-auto text-xs">
        <Link href="/admin/orders" className={`whitespace-nowrap rounded-full border px-3 py-1 ${!sp.status ? "border-ink bg-ink text-white" : "border-line bg-white"}`}>All</Link>
        {filters.map((f) => <Link key={f} href={`/admin/orders?status=${f}`} className={`whitespace-nowrap rounded-full border px-3 py-1 ${sp.status === f ? "border-ink bg-ink text-white" : "border-line bg-white"}`}>{statusLabel(f)}</Link>)}
      </div>
      {rows.map(({ o, customer, phone, vendor }) => {
        const pay = payByOrder.get(o.id);
        const utr = pay?.providerPaymentId?.startsWith("UTR:") ? pay.providerPaymentId.slice(4) : null;
        const back = refs.filter((r) => r.orderId === o.id && r.status !== "failed");
        const cancelled = ["cancelled", "returned_to_vendor"].includes(o.status);
        return (
        <Card key={o.id} className="space-y-2 p-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span><b>#{o.code}</b> · {customer ?? "Customer"} · {fmtDate(o.createdAt)}</span>
            <span className="flex items-center gap-2"><Badge tone={statusTone(o.status)}>{statusLabel(o.status)}</Badge><b>{inr(o.total)}</b></span>
          </div>
          <div className="text-ink-2">{items.filter((i) => i.orderId === o.id).map((i) => `${i.qty}× ${i.name}`).join(", ")}</div>
          <div className="text-xs text-ink-3">Pharmacy: {vendor ?? (o.status === "awaiting_vendor" ? <b className="text-danger">none, please choose one</b> : "—")} · Rider: {riders.filter((r) => r.orderId === o.id).map((r) => `${r.name} (${r.status})`).join(", ") || "—"} · {o.paymentMethod.toUpperCase()} {statusLabel(o.paymentStatus)}{pay?.provider === "upi_direct" ? " (Direct UPI)" : pay?.provider === "mock" ? " (Dev)" : ""}{utr ? ` · UTR ${utr}` : ""} · road {o.roadKm} km · commission {inr(o.commission)}{o.cancelReason ? ` · ${o.cancelReason}` : ""}</div>
          {back.map((r) => (
            <div key={r.id} className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl px-3 py-2 text-xs ${r.status === "processed" ? "bg-brand-50 text-brand-700" : "bg-warn-bg text-warn"}`}>
              <span className="grow basis-60"><b>{r.status === "processed" ? "Refund sent" : "Refund pending"} · {inr(r.amount)}</b>{r.status === "processed" ? ` · ${fmtDate(r.processedAt!)}` : ` · ${pay?.provider === "mock" ? "Dev payment, no real money to send" : `Send it to the customer${phone ? ` (${phone})` : ""} first`}`}</span>
              {manage && r.status === "requested" && <ActionButton url={A} body={{ action: "refund.sent", refundId: r.id }} askReason reasonLabel="UTR / reference" done="Refund marked as sent">I have sent the money</ActionButton>}
            </div>
          ))}
          {manage && (
            <div className="flex flex-wrap gap-2">
              {o.paymentMethod !== "cod" && o.paymentStatus === "pending" && (!cancelled || utr || pay?.provider === "upi_direct") && <ActionButton url={A} body={{ action: "order.mark_paid", orderId: o.id }} done={cancelled ? "Refund added" : "Payment marked paid"}>{cancelled ? "Money received, refund it" : "Mark paid"}{utr ? " (verify UTR)" : ""}</ActionButton>}
              {o.status === "awaiting_vendor" && o.vendorId && <ActionButton url={A} body={{ action: "order.reassign_vendor", orderId: o.id }} done="Asking the next pharmacy">Next pharmacy</ActionButton>}
              {["awaiting_vendor", "vendor_accepted", "preparing", "ready_for_pickup", "searching_partner"].includes(o.status) && !riders.some((r) => r.orderId === o.id && r.status === "accepted") && <AssignButton orderId={o.id} what="pharmacy" />}
              {["vendor_accepted", "preparing", "ready_for_pickup", "searching_partner", "partner_assigned", "going_to_pickup", "arrived_at_pharmacy"].includes(o.status) && <AssignButton orderId={o.id} what="rider" />}
              {["vendor_accepted", "preparing", "ready_for_pickup", "searching_partner"].includes(o.status) && !riders.some((r) => r.orderId === o.id && ["offered", "accepted"].includes(r.status)) && <ActionButton url={A} body={{ action: "order.search_partner", orderId: o.id }} done="Riders nearby were asked">Ask riders again</ActionButton>}
              {!["delivered", "cancelled", "returned_to_vendor"].includes(o.status) && <ActionButton url={A} body={{ action: "order.cancel", orderId: o.id }} askReason variant="outline" done="Cancelled">Cancel</ActionButton>}
              {["paid", "partially_refunded"].includes(o.paymentStatus) && back.reduce((sum, r) => sum + Number(r.amount), 0) < Number(o.total) && <ActionButton url={A} body={{ action: "order.refund", orderId: o.id }} askReason variant="outline" done="Refund added. Send the money, then mark it as sent">Full refund</ActionButton>}
            </div>
          )}
        </Card>
        );
      })}
    </div>
  );
}
