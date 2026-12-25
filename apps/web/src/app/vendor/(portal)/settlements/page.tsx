import { Card, Stat, Table, Td } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { fmtDate, inr } from "@/lib/utils";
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
      <h1 className="text-xl font-bold">Payments & settlements</h1>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Stat label="Pending settlement" value={inr(bal)} tone="green" />
        <Stat label="Payout account" value={bank} hint="Stored encrypted" />
        <Stat label="Commission" value={v.commissionPct ? `${v.commissionPct}%` : "Category / default"} />
      </div>
      <Card className="p-4">
        <h2 className="mb-2 text-sm font-bold">Settlements</h2>
        <Table head={["Date", "Amount", "Status", "Reference"]} empty={!rows.length}>
          {rows.map((s) => <tr key={s.id}><Td>{fmtDate(s.createdAt)}</Td><Td>{inr(s.amount)}</Td><Td>{s.status}</Td><Td>{s.reference}</Td></tr>)}
        </Table>
      </Card>
      <Card className="p-4">
        <h2 className="mb-2 text-sm font-bold">Ledger</h2>
        <Table head={["Date", "Entry", "Credit", "Debit"]} empty={!entries.length}>
          {entries.map((e) => <tr key={e.id}><Td>{fmtDate(e.createdAt)}</Td><Td>{e.memo} <span className="text-xs text-ink-3">({e.refType} #{e.refId})</span></Td><Td>{Number(e.credit) ? inr(e.credit) : ""}</Td><Td>{Number(e.debit) ? inr(e.debit) : ""}</Td></tr>)}
        </Table>
      </Card>
    </div>
  );
}
