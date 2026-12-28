import { ActionButton } from "@/components/portal/action-button";
import { Badge, Card, statusTone } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { fmtDate, statusLabel } from "@/lib/utils";
import { CONSULT_KEY, rxApprovedFor } from "@medical/core";
import { db, orderItems, orders, prescriptions, users } from "@medical/database";
import { desc, eq, inArray, sql } from "drizzle-orm";

const A = "/api/v1/admin/actions";

export default async function RxQueue() {
  await requireUser({ roles: ["admin", "support"], permission: "prescriptions.review" });
  const waits = sql`EXISTS (SELECT 1 FROM ${orders} o WHERE o.prescription_id = ${prescriptions.id} AND o.status = 'rx_review')`;
  const rows = await db.select({ rx: prescriptions, customer: users.name }).from(prescriptions).innerJoin(users, eq(users.id, prescriptions.userId)).where(sql`${prescriptions.storageKey} <> ${CONSULT_KEY} OR ${prescriptions.status} = 'approved' OR ${waits}`).orderBy(sql`(${prescriptions.status} = 'pending' OR ${waits}) DESC`, desc(prescriptions.id)).limit(60);
  const linked = rows.length ? await db.select({ rx: orders.prescriptionId, code: orders.code, id: orders.id, status: orders.status }).from(orders).where(inArray(orders.prescriptionId, rows.map((r) => r.rx.id))) : [];
  const items = linked.length ? await db.select({ orderId: orderItems.orderId, productId: orderItems.productId, name: orderItems.name, qty: orderItems.qty, rx: orderItems.rxRequired }).from(orderItems).where(inArray(orderItems.orderId, linked.map((l) => l.id))) : [];
  const approved = await rxApprovedFor(rows.map((r) => r.rx.id));
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Prescription verification</h1>
      <p className="text-sm text-ink-3">Only authorised pharmacists should approve. Each view and decision is recorded in the prescription history and the audit log. Orders with prescription medicines stay blocked until approval. An approval counts for the same medicines for 180 days; another medicine is checked again.</p>
      {rows.map(({ rx, customer }) => {
        const os = linked.filter((l) => l.rx === rx.id);
        const waiting = os.filter((o) => o.status === "rx_review");
        const call = rx.storageKey === CONSULT_KEY && rx.status !== "approved";
        const again = rx.status === "approved" && waiting.length > 0;
        const open = rx.status === "pending" || rx.status === "needs_clarity" || again;
        const fresh = [...new Set(items.filter((i) => i.rx && waiting.some((o) => o.id === i.orderId) && !approved.get(rx.id)?.has(i.productId)).map((i) => i.name))];
        return (
          <Card key={rx.id} className="space-y-2 p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2"><span><b>Rx #{rx.id}</b> · {customer ?? "Customer"} · {fmtDate(rx.createdAt)}</span><Badge tone={again || call ? "amber" : statusTone(rx.status)}>{call ? "Waiting for the doctor's call" : again ? "Check again" : statusLabel(rx.status)}</Badge></div>
            <div className="text-ink-2">Patient: {rx.patientName ?? "—"} · Doctor: {rx.doctorName ?? "—"}{rx.wantsAssistance ? " · wants pharmacist assistance" : ""}{rx.customerNote ? ` · “${rx.customerNote}”` : ""}</div>
            {os.map((o) => <div key={o.id} className="text-xs">Order #{o.code} ({statusLabel(o.status)}): {items.filter((i) => i.orderId === o.id).map((i) => `${i.qty}× ${i.name}${i.rx ? " (Rx)" : ""}`).join(", ")}</div>)}
            {again && <p className="rounded-lg bg-warn-bg px-3 py-2 text-warn">Approved before, but not for <b>{fresh.join(", ") || "this order"}</b>. Check that the prescription names it.</p>}
            <div className="flex flex-wrap items-center gap-2">
              {!call && <a className="font-semibold text-brand-600" href={`/api/v1/files/prescription/${rx.id}?portal=admin`} target="_blank">Open prescription</a>}
              {open && (
                <>
                  {call && <span className="text-ink-3">A doctor calls the customer and writes the prescription.</span>}
                  {!call && <ActionButton url={A} body={{ action: "rx.review", prescriptionId: rx.id, decision: "approved" }} variant="primary" done="Approved — order released">Approve</ActionButton>}
                  {!call && <ActionButton url={A} body={{ action: "rx.review", prescriptionId: rx.id, decision: "needs_clarity" }} askReason reasonLabel="What's unclear?" variant="outline" done="Customer asked for a clearer copy">Request clearer copy</ActionButton>}
                  <ActionButton url={A} body={{ action: "rx.review", prescriptionId: rx.id, decision: "rejected" }} askReason reasonLabel="Rejection reason" variant="danger" done={again || call ? "Order cancelled" : "Rejected"}>{again || call ? "Reject this order" : "Reject"}</ActionButton>
                </>
              )}
            </div>
            {rx.reviewReason && <div className="text-xs text-ink-3">Note: {rx.reviewReason}</div>}
          </Card>
        );
      })}
    </div>
  );
}
