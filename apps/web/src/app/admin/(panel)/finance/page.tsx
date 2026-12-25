import { ActionButton } from "@/components/portal/action-button";
import { Card, Stat, Table, Td } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { fmtDate, inr } from "@/lib/utils";
import { can } from "@medical/core";
import { db, deliveryPartners, ledgerEntries, refunds, settlements, vendors } from "@medical/database";
import { desc, eq, sql } from "drizzle-orm";

const A = "/api/v1/admin/actions";

export default async function Finance() {
  const u = await requireUser({ roles: ["admin"], permission: "finance.view" });
  const [byAccount, vendorBal, partnerBal, sets, refs] = await Promise.all([
    db.select({ account: ledgerEntries.account, debit: sql<string>`SUM(${ledgerEntries.debit})`, credit: sql<string>`SUM(${ledgerEntries.credit})` }).from(ledgerEntries).groupBy(ledgerEntries.account),
    db.select({ id: vendors.id, name: vendors.businessName, bal: sql<string>`COALESCE((SELECT SUM(l.credit) - SUM(l.debit) FROM ${ledgerEntries} l WHERE l.account = 'vendor_payable' AND l.party_type = 'vendor' AND l.party_id = ${vendors.id}), 0)` }).from(vendors),
    db.select({ id: deliveryPartners.id, name: deliveryPartners.name, bal: sql<string>`COALESCE((SELECT SUM(l.credit) - SUM(l.debit) FROM ${ledgerEntries} l WHERE l.account = 'delivery_partner_payable' AND l.party_type = 'delivery' AND l.party_id = ${deliveryPartners.id}), 0)` }).from(deliveryPartners),
    db.select().from(settlements).orderBy(desc(settlements.id)).limit(20),
    db.select().from(refunds).orderBy(desc(refunds.id)).limit(20),
  ]);
  const settle = can(u.role, "finance.settle");
  const totals = byAccount.reduce((acc, r) => ({ d: acc.d + Number(r.debit), c: acc.c + Number(r.credit) }), { d: 0, c: 0 });
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Finance & ledger</h1>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Ledger debits" value={inr(totals.d)} />
        <Stat label="Ledger credits" value={inr(totals.c)} />
        <Stat label="Balanced" value={Math.abs(totals.d - totals.c) < 0.01 ? "Yes" : "NO"} tone={Math.abs(totals.d - totals.c) < 0.01 ? "green" : "red"} />
        <Stat label="Payment mode" value="Sandbox" hint="Mock gateway — no real money" />
      </div>
      <Card className="p-4">
        <h2 className="mb-2 text-sm font-bold">Accounts</h2>
        <Table head={["Account", "Debit", "Credit", "Net"]}>{byAccount.map((r) => <tr key={r.account}><Td>{r.account}</Td><Td>{inr(r.debit)}</Td><Td>{inr(r.credit)}</Td><Td>{inr(Number(r.credit) - Number(r.debit))}</Td></tr>)}</Table>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-2 text-sm font-bold">Vendor settlements due</h2>
          <ul className="divide-y divide-line text-sm">{vendorBal.filter((v) => Number(v.bal) > 0).map((v) => <li key={v.id} className="flex items-center justify-between py-2"><span>{v.name}</span><span className="flex items-center gap-2"><b>{inr(v.bal)}</b>{settle && <ActionButton url={A} body={{ action: "settle", partyType: "vendor", partyId: v.id }} done="Settled (mock transfer)">Settle</ActionButton>}</span></li>)}</ul>
        </Card>
        <Card className="p-4">
          <h2 className="mb-2 text-sm font-bold">Delivery partner payouts due</h2>
          <ul className="divide-y divide-line text-sm">{partnerBal.filter((v) => Number(v.bal) > 0).map((v) => <li key={v.id} className="flex items-center justify-between py-2"><span>{v.name}</span><span className="flex items-center gap-2"><b>{inr(v.bal)}</b>{settle && <ActionButton url={A} body={{ action: "settle", partyType: "delivery", partyId: v.id }} done="Paid out (mock)">Pay out</ActionButton>}</span></li>)}</ul>
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-2 text-sm font-bold">Recent settlements</h2>
          <Table head={["Party", "Amount", "Ref", "Date"]} empty={!sets.length}>{sets.map((s) => <tr key={s.id}><Td>{s.partyType} #{s.partyId}</Td><Td>{inr(s.amount)}</Td><Td>{s.reference}</Td><Td>{fmtDate(s.createdAt)}</Td></tr>)}</Table>
        </Card>
        <Card className="p-4">
          <h2 className="mb-2 text-sm font-bold">Refunds</h2>
          <Table head={["Payment", "Amount", "Reason", "Date"]} empty={!refs.length}>{refs.map((r) => <tr key={r.id}><Td>#{r.paymentId}</Td><Td>{inr(r.amount)}</Td><Td>{r.reason}</Td><Td>{fmtDate(r.createdAt)}</Td></tr>)}</Table>
        </Card>
      </div>
    </div>
  );
}
