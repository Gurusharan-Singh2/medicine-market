import { ActionButton } from "@/components/portal/action-button";
import { Card, Stat, Table, Td, Badge, statusTone } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { fmtDate, inr, statusLabel } from "@/lib/utils";
import { businessReport, can, currentOperations, liveRiders, type Permission } from "@medical/core";
import { db, deliveryPartners, doctors, laboratories, orders, prescriptions, refunds, supportTickets, vendors } from "@medical/database";
import { desc, eq, sql } from "drizzle-orm";
import { Search } from "lucide-react";
import Link from "next/link";

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const u = await requireUser({ roles: ["admin", "support"] });
  const days = Math.min(365, Math.max(1, Number((await searchParams).days ?? 30)));
  const from = new Date(Date.now() - days * 86400000);
  const [r, [counts], recent, ops, riders] = await Promise.all([
    can(u.role, "finance.view") ? businessReport(from, new Date(Date.now() + 60000)) : null,
    db.select({
      vendorsPending: sql<number>`(SELECT COUNT(*) FROM ${vendors} WHERE kyc_status = 'pending')`,
      partnersPending: sql<number>`(SELECT COUNT(*) FROM ${deliveryPartners} WHERE kyc_status = 'pending')`,
      rxPending: sql<number>`(SELECT COUNT(*) FROM ${prescriptions} p WHERE (p.status = 'pending' AND (p.storage_key <> 'consult' OR EXISTS (SELECT 1 FROM ${orders} o WHERE o.prescription_id = p.id AND o.status = 'rx_review'))) OR (p.status = 'approved' AND EXISTS (SELECT 1 FROM ${orders} o WHERE o.prescription_id = p.id AND o.status = 'rx_review')))`,
      labsPending: sql<number>`(SELECT COUNT(*) FROM ${laboratories} WHERE kyc_status = 'pending')`,
      doctorsPending: sql<number>`(SELECT COUNT(*) FROM ${doctors} WHERE verification_status = 'pending')`,
      openTickets: sql<number>`(SELECT COUNT(*) FROM ${supportTickets} WHERE status IN ('open','in_progress'))`,
      refundsDue: sql<number>`(SELECT COUNT(*) FROM ${refunds} WHERE status = 'requested')`,
      noPharmacy: sql<number>`(SELECT COUNT(*) FROM ${orders} WHERE status = 'awaiting_vendor')`,
      liveOrders: sql<number>`(SELECT COUNT(*) FROM ${orders} WHERE status NOT IN ('delivered','cancelled','returned_to_vendor','pending_payment'))`,
    }).from(sql`DUAL`),
    db.select().from(orders).orderBy(desc(orders.id)).limit(10),
    currentOperations(),
    liveRiders(),
  ]);
  const c = Object.fromEntries(Object.entries(counts ?? {}).map(([k, v]) => [k, Number(v)]));
  const waiting = [
    { n: c.noPharmacy, one: "order waits for a pharmacy", many: "orders wait for a pharmacy", href: "/admin/orders?status=awaiting_vendor", perm: "orders.view_all", red: true },
    { n: c.refundsDue, one: "refund to send", many: "refunds to send", href: "/admin/orders?status=refund_pending", perm: "orders.view_all", red: true },
    { n: c.rxPending, one: "prescription to check", many: "prescriptions to check", href: "/admin/prescriptions", perm: "prescriptions.review", red: true },
    { n: c.openTickets, one: "open support ticket", many: "open support tickets", href: "/admin/support", perm: "support.handle" },
    { n: c.vendorsPending, one: "pharmacy to approve", many: "pharmacies to approve", href: "/admin/vendors", perm: "vendors.verify" },
    { n: c.partnersPending, one: "delivery partner to approve", many: "delivery partners to approve", href: "/admin/partners", perm: "partners.verify" },
    { n: (c.labsPending ?? 0) + (c.doctorsPending ?? 0), one: "lab or doctor to approve", many: "labs and doctors to approve", href: "/admin/labs-doctors", perm: "labs.verify" },
  ].filter((w) => w.n && can(u.role, w.perm as Permission));
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-extrabold">Dashboard</h1>
        <form action="/admin/orders" className="flex h-10 w-full max-w-xs items-center gap-2 rounded-xl border border-line bg-white px-3 focus-within:border-brand-500 md:ml-auto"><Search className="size-4 shrink-0 text-ink-3" aria-hidden /><input name="code" required placeholder="Find an order by its number" aria-label="Order number" className="min-w-0 flex-1 bg-transparent text-sm outline-none!" /></form>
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
      <section>
        <h2 className="mb-2.5 font-bold">Needs you now</h2>
        {waiting.length ? (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {waiting.map((w) => <Link key={w.href} href={w.href} className={`rounded-card border p-4 transition-shadow hover:shadow-pop ${w.red ? "border-danger/25 bg-danger-bg text-danger" : "border-line bg-white"}`}><b className="block text-3xl font-extrabold leading-none">{w.n}</b><span className={`mt-1.5 block text-sm ${w.red ? "font-semibold" : "text-ink-2"}`}>{w.n === 1 ? w.one : w.many}</span></Link>)}
          </div>
        ) : <Card className="p-4 text-sm text-ink-3">Nothing is waiting for you.</Card>}
        <p className="mt-3 text-sm text-ink-2"><b>{c.liveOrders}</b> live {c.liveOrders === 1 ? "order" : "orders"}, <b>{riders.length}</b> delivery {riders.length === 1 ? "partner" : "partners"} online</p>
      </section>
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
