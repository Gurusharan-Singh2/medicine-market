import { ActionButton } from "@/components/portal/action-button";
import { Card, Stat, Table, Td, Badge, statusTone } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { fmtDate, inr, statusLabel } from "@/lib/utils";
import { businessReport, can, currentOperations } from "@medical/core";
import { db, deliveryPartners, doctors, laboratories, orders, prescriptions, supportTickets, vendors } from "@medical/database";
import { desc, eq, sql } from "drizzle-orm";
import Link from "next/link";

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const u = await requireUser({ roles: ["admin", "support"] });
  const days = Math.min(365, Math.max(1, Number((await searchParams).days ?? 30)));
  const from = new Date(Date.now() - days * 86400000);
  const [r, [counts], recent, ops] = await Promise.all([
    can(u.role, "finance.view") ? businessReport(from, new Date(Date.now() + 60000)) : null,
    db.select({
      vendorsPending: sql<number>`(SELECT COUNT(*) FROM ${vendors} WHERE kyc_status = 'pending')`,
      partnersPending: sql<number>`(SELECT COUNT(*) FROM ${deliveryPartners} WHERE kyc_status = 'pending')`,
      partnersOnline: sql<number>`(SELECT COUNT(*) FROM ${deliveryPartners} WHERE online = 1)`,
      rxPending: sql<number>`(SELECT COUNT(*) FROM ${prescriptions} WHERE status = 'pending')`,
      labsPending: sql<number>`(SELECT COUNT(*) FROM ${laboratories} WHERE kyc_status = 'pending')`,
      doctorsPending: sql<number>`(SELECT COUNT(*) FROM ${doctors} WHERE verification_status = 'pending')`,
      openTickets: sql<number>`(SELECT COUNT(*) FROM ${supportTickets} WHERE status IN ('open','in_progress'))`,
      liveOrders: sql<number>`(SELECT COUNT(*) FROM ${orders} WHERE status NOT IN ('delivered','cancelled','returned_to_vendor','pending_payment'))`,
    }).from(sql`DUAL`),
    db.select().from(orders).orderBy(desc(orders.id)).limit(10),
    currentOperations(),
  ]);
  const c = Object.fromEntries(Object.entries(counts ?? {}).map(([k, v]) => [k, Number(v)]));
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold">Operations dashboard</h1>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {can(u.role, "settings.manage") && (
            <ActionButton url="/api/v1/admin/clear-cache" body={{ prefix: "" }} variant="outline" done="Cache cleared">
              Clear cache
            </ActionButton>
          )}
          <div className="flex gap-1">{[1, 7, 30, 90].map((d) => <Link key={d} href={`/admin?days=${d}`} className={`rounded-full border px-3 py-1 ${d === days ? "border-ink bg-ink text-white" : "border-line bg-white"}`}>{d === 1 ? "Today" : `${d} days`}</Link>)}</div>
        </div>
      </div>
      {(ops.paused || ops.surge) && (
        <Link href="/admin/operations" className={`block rounded-xl px-4 py-3 text-sm font-semibold ${ops.paused ? "bg-danger-bg text-danger" : "bg-warn-bg text-warn"}`}>
          {ops.paused ? "New orders are stopped." : `Surge charge of ${inr(ops.surge!.fee)} is on.`} <span className="underline">Change</span>
        </Link>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Live orders" value={c.liveOrders} />
        <Stat label="Prescriptions to review" value={c.rxPending} tone={c.rxPending ? "amber" : undefined} />
        <Stat label="Partners online" value={c.partnersOnline} />
        <Stat label="Open support tickets" value={c.openTickets} />
        <Stat label="Pharmacies awaiting KYC" value={c.vendorsPending} />
        <Stat label="Partners awaiting KYC" value={c.partnersPending} />
        <Stat label="Labs awaiting verification" value={c.labsPending} />
        <Stat label="Doctors awaiting verification" value={c.doctorsPending} />
      </div>
      {r && (
        <>
          <h2 className="font-bold">Business ({days === 1 ? "last 24h" : `last ${days} days`})</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Gross order value (delivered)" value={inr(r.grossOrderValue)} />
            <Stat label="Net revenue" value={inr(r.netRevenue)} hint={`Commission ${inr(r.commission)} + fees`} tone="green" />
            <Stat label="Vendor commissions" value={inr(r.commission)} />
            <Stat label="Delivery expenses" value={inr(r.deliveryExpense)} />
            <Stat label="Orders / delivered" value={`${r.orders} / ${r.delivered}`} />
            <Stat label="Cancellation rate" value={`${r.cancellationRate}%`} tone={r.cancellationRate > 10 ? "red" : undefined} />
            <Stat label="Avg. delivery time" value={r.avgDeliveryMins !== null ? `${r.avgDeliveryMins} min` : "—"} />
            <Stat label="Contribution margin / order" value={inr(r.contributionPerOrder)} hint={`Total ${inr(r.contributionMargin)} (after discounts & delivery cost)`} />
          </div>
        </>
      )}
      <Card className="p-4">
        <h2 className="mb-2 text-sm font-bold">Latest orders</h2>
        <Table head={["Order", "Status", "Total", "Payment", "Placed"]}>
          {recent.map((o) => <tr key={o.id}><Td><Link className="font-semibold text-brand-600" href={`/admin/orders?code=${o.code}`}>#{o.code}</Link></Td><Td><Badge tone={statusTone(o.status)}>{statusLabel(o.status)}</Badge></Td><Td>{inr(o.total)}</Td><Td>{o.paymentMethod} · {statusLabel(o.paymentStatus)}</Td><Td>{fmtDate(o.createdAt)}</Td></tr>)}
        </Table>
      </Card>
    </div>
  );
}
