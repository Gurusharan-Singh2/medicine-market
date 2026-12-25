import { afterAll, describe, expect, it } from "vitest";
import * as core from "../../packages/core/src";
import { closeDb, db, ledgerEntries, vendors, deliveryPartners } from "../../packages/database/src";

afterAll(() => closeDb());

describe("per-row amounts on list pages", () => {
  it("lists for each vendor and delivery partner exactly what settling would pay them", async () => {
    const line = { refType: "test", refId: 1, txnId: "test-balances" };
    const vs = await db.select({ id: vendors.id }).from(vendors);
    const ps = await db.select({ id: deliveryPartners.id }).from(deliveryPartners);
    await db.insert(ledgerEntries).values([
      ...vs.map((v, i) => ({ ...line, account: "vendor_payable" as const, partyType: "vendor", partyId: v.id, credit: `${100 + i * 10}.50` })),
      { ...line, account: "vendor_payable" as const, partyType: "vendor", partyId: vs[0]!.id, debit: "40.25" },
      ...ps.map((p, i) => ({ ...line, account: "delivery_partner_payable" as const, partyType: "delivery", partyId: p.id, credit: `${20 + i}.00` })),
    ]);
    const vendorList = await core.partyBalances("vendor_payable", "vendor");
    for (const v of vs) expect(vendorList.get(v.id)).toBe(await core.partyBalance("vendor_payable", "vendor", v.id));
    const partnerList = await core.partyBalances("delivery_partner_payable", "delivery");
    for (const p of ps) expect(partnerList.get(p.id)).toBe(await core.partyBalance("delivery_partner_payable", "delivery", p.id));
    expect(new Set(vendorList.values()).size).toBeGreaterThan(1);
  });

  it("shows each lab test at its own cheapest lab price", async () => {
    for (const t of await core.listLabTests()) {
      const labs = await core.labsForTest(t.id);
      expect(Number(t.minPrice)).toBe(Math.min(...labs.map((l) => Number(l.price))));
    }
  });
});
