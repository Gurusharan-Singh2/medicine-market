import { Card, MoneyList, Stat } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { fmtDate, inr, statusLabel } from "@/lib/utils";
import { decrypt, mask, partyBalance } from "@medical/core";
import { db, ledgerEntries, settlements, vendors } from "@medical/database";
import { and, desc, eq } from "drizzle-orm";

export default async function Settlements() {
  const u = await requireUser({ roles: ["vendor"] });
  const [v] = await db.select().from(vendors).where(eq(vendors.userId, u.id)).limit(1);
  if (!v) return null;
  const [bal, rows, entries] = await Promise.all([
    partyBalance("vendor_payable", "vendor", v.id),
    db.select().from(settlements).where(and(eq(settlements.partyType, "vendor"), eq(settlements.partyId, v.id))).orderBy(desc(settlements.id)).limit(20),
    db.select().from(ledgerEntries).where(and(eq(ledgerEntries.partyType, "vendor"), eq(ledgerEntries.partyId, v.id))).orderBy(desc(ledgerEntries.id)).limit(30),
  ]);
  let bank = "—";
  try { bank = v.bankAccountEnc ? mask(decrypt(v.bankAccountEnc).split("|")[0]!) : "—"; } catch { /* key changed */ }
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold">Payments</h1>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Stat label="Waiting to be paid" value={inr(bal)} tone="green" />
        <Stat label="Payout account" value={bank} hint="Stored encrypted" />
        <Stat label="Commission" value={v.commissionPct ? `${v.commissionPct}%` : "Standard"} />
      </div>
      <Card className="px-4 pb-1 pt-4">
        <h2 className="font-bold">Paid to you</h2>
        <MoneyList empty="No payments yet." rows={rows.map((x) => ({ id: x.id, title: statusLabel(x.status), sub: [fmtDate(x.createdAt), x.reference].filter(Boolean).join(", "), amount: inr(x.amount) }))} />
      </Card>
      <Card className="px-4 pb-1 pt-4">
        <h2 className="font-bold">All entries</h2>
        <MoneyList empty="No entries yet." rows={entries.map((e) => { const plus = Number(e.credit) > 0; return { id: e.id, title: e.memo ?? e.refType, sub: `${fmtDate(e.createdAt)}, ${e.refType} #${e.refId}`, amount: `${plus ? "+" : "−"} ${inr(plus ? e.credit : e.debit)}`, tone: plus ? ("in" as const) : ("out" as const) }; })} />
      </Card>
    </div>
  );
}
