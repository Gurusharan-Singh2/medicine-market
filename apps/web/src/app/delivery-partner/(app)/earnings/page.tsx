import { Card, Stat, Table, Td } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { fmtDate, inr } from "@/lib/utils";
import { partnerEarningsSummary, type PayoutBreakdown } from "@medical/core";
import { db, deliveryEarnings, deliveryPartners, orders, settlements } from "@medical/database";
import { and, desc, eq } from "drizzle-orm";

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
        <h2 className="mb-2 text-sm font-bold">Per-delivery breakdown</h2>
        <div className="space-y-2">
          {rows.map(({ e, code }) => {
            const b = e.breakdown as unknown as Partial<PayoutBreakdown>;
            return (
              <details key={e.id} className="rounded-lg border border-line p-3 text-sm">
                <summary className="flex cursor-pointer justify-between"><span>#{code} · {e.kind} · {fmtDate(e.createdAt)}</span><b>{inr(Number(e.amount) + Number(e.tip))}</b></summary>
                <ul className="mt-2 space-y-1 text-xs text-ink-2">
                  {(b.lines ?? []).map((l, i) => <li key={i} className="flex justify-between"><span>{l.label}</span><span>{inr(l.amount)}</span></li>)}
                  {Number(e.tip) > 0 && <li className="flex justify-between"><span>Customer tip</span><span>{inr(e.tip)}</span></li>}
                  {b.ruleName && <li className="text-ink-3">Rule: {b.ruleName} v{b.ruleVersion} · {b.totalKm} km · status {e.status}</li>}
                </ul>
              </details>
            );
          })}
        </div>
      </Card>
      <Card className="p-4">
        <h2 className="mb-2 text-sm font-bold">Payout history</h2>
        <Table head={["Date", "Amount", "Status", "Reference"]} empty={!payouts.length}>
          {payouts.map((s) => <tr key={s.id}><Td>{fmtDate(s.createdAt)}</Td><Td>{inr(s.amount)}</Td><Td>{s.status}</Td><Td>{s.reference}</Td></tr>)}
        </Table>
      </Card>
    </div>
  );
}
