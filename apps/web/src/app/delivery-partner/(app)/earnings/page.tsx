import { Card, MoneyList, Stat } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { fmtDate, inr, statusLabel } from "@/lib/utils";
import { partnerEarningsSummary, type PayoutBreakdown } from "@medical/core";
import { db, deliveryEarnings, deliveryPartners, orders, settlements } from "@medical/database";
import { and, desc, eq } from "drizzle-orm";
import { ChevronDown } from "lucide-react";

export default async function Earnings() {
  const u = await requireUser({ roles: ["delivery"] });
  const [p] = await db.select().from(deliveryPartners).where(eq(deliveryPartners.userId, u.id)).limit(1);
  if (!p) return null;
  const [sum, rows, payouts] = await Promise.all([
    partnerEarningsSummary(p.id),
    db.select({ e: deliveryEarnings, code: orders.code }).from(deliveryEarnings).innerJoin(orders, eq(orders.id, deliveryEarnings.orderId)).where(eq(deliveryEarnings.partnerId, p.id)).orderBy(desc(deliveryEarnings.id)).limit(50),
    db.select().from(settlements).where(and(eq(settlements.partyType, "delivery"), eq(settlements.partyId, p.id))).orderBy(desc(settlements.id)).limit(20),
  ]);
  return (
    <div className="space-y-4 p-4" style={{ paddingTop: "calc(var(--safe-top) + 1.25rem)" }}>
      <h1 className="text-2xl font-extrabold">Earnings</h1>
      <div className="grid grid-cols-2 gap-3">
        <Stat label="Today" value={inr(sum.today)} />
        <Stat label="This week" value={inr(sum.week)} />
        <Stat label={`This month (${sum.monthCount})`} value={inr(sum.month)} />
        <Stat label="Pending payout" value={inr(sum.pending)} tone="green" />
      </div>
      <Card className="p-4">
        <h2 className="mb-1 font-bold">Your deliveries</h2>
        {!rows.length && <p className="py-3 text-sm text-ink-3">No deliveries yet.</p>}
        <div className="divide-y divide-line">
          {rows.map(({ e, code }) => {
            const b = e.breakdown as unknown as Partial<PayoutBreakdown>;
            return (
              <details key={e.id} className="group py-3 text-[15px]">
                <summary className="flex cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden"><span className="min-w-0 flex-1"><span className="block truncate font-medium">#{code}{e.kind === "delivery" ? "" : ` (${statusLabel(e.kind)})`}</span><span className="block text-sm text-ink-3">{fmtDate(e.createdAt)}</span></span><b className="text-brand-600">{inr(Number(e.amount) + Number(e.tip))}</b><ChevronDown className="size-4 shrink-0 text-ink-3 transition-transform group-open:rotate-180" aria-hidden /></summary>
                <ul className="mt-2 space-y-1.5 rounded-xl bg-bg-2 p-3 text-sm text-ink-2">
                  {(b.lines ?? []).map((l, i) => <li key={i} className="flex justify-between"><span>{l.label}</span><span>{inr(l.amount)}</span></li>)}
                  {Number(e.tip) > 0 && <li className="flex justify-between"><span>Customer tip</span><span>{inr(e.tip)}</span></li>}
                  {b.ruleName && <li className="text-ink-3">Rule: {b.ruleName} v{b.ruleVersion} · {b.totalKm} km · status {e.status}</li>}
                </ul>
              </details>
            );
          })}
        </div>
      </Card>
      <Card className="px-4 pb-1 pt-4">
        <h2 className="font-bold">Paid to you</h2>
        <MoneyList empty="No payments yet." rows={payouts.map((x) => ({ id: x.id, title: statusLabel(x.status), sub: [fmtDate(x.createdAt), x.reference].filter(Boolean).join(", "), amount: inr(x.amount) }))} />
      </Card>
    </div>
  );
}
