import { db, deliveryEarnings, deliveryPartners, ledgerEntries, orders, settlements, vendors } from "@medical/database";
import { and, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { audit, type Actor } from "./audit";
import { postLedger } from "./ledger";
import { fromPaise, toPaise } from "./money";
import { notify } from "./notifications";

type PayableAccount = "vendor_payable" | "delivery_partner_payable" | "lab_payable";

/** Balance owed to a party = credits − debits on its payable account. */
export async function partyBalance(account: PayableAccount, partyType: string, partyId: number) {
  const [r] = await db
    .select({ bal: sql<string>`COALESCE(SUM(${ledgerEntries.credit}) - SUM(${ledgerEntries.debit}), 0)` })
    .from(ledgerEntries)
    .where(and(eq(ledgerEntries.account, account), eq(ledgerEntries.partyType, partyType), eq(ledgerEntries.partyId, partyId)));
  return String(r?.bal ?? "0");
}

/** Same balance as `partyBalance`, for every party that has ledger entries on the account: party id → amount. */
export async function partyBalances(account: PayableAccount, partyType: string): Promise<Map<number, string>> {
  const rows = await db
    .select({ partyId: ledgerEntries.partyId, bal: sql<string>`COALESCE(SUM(${ledgerEntries.credit}) - SUM(${ledgerEntries.debit}), 0)` })
    .from(ledgerEntries)
    .where(and(eq(ledgerEntries.account, account), eq(ledgerEntries.partyType, partyType)))
    .groupBy(ledgerEntries.partyId);
  return new Map(rows.flatMap((r) => (r.partyId === null ? [] : [[r.partyId, String(r.bal)] as const])));
}

/** Creates (idempotently) and marks paid a settlement for everything owed up to now. Mock bank transfer. */
export async function settleParty(actor: Actor, partyType: "vendor" | "delivery", partyId: number) {
  const account = partyType === "vendor" ? "vendor_payable" : "delivery_partner_payable";
  const balance = toPaise(await partyBalance(account, partyType, partyId));
  if (balance <= 0) return null;
  const now = new Date();
  const key = `settle:${partyType}:${partyId}:${now.toISOString().slice(0, 13)}`;
  const id = await db.transaction(async (tx) => {
    const [res] = await tx.insert(settlements).values({ partyType, partyId, amount: fromPaise(balance), periodStart: new Date(0), periodEnd: now, status: "paid", reference: `MOCKUTR${Date.now()}`, idempotencyKey: key, paidAt: now });
    await postLedger(tx, key, "settlement", "settlement", res.insertId, [
      { account, debit: balance, partyType, partyId, memo: "Settlement payout" },
      { account: "settlements_paid", credit: balance, partyType, partyId, memo: "Bank transfer (mock)" },
    ]);
    if (partyType === "delivery") await tx.update(deliveryEarnings).set({ status: "paid", settlementId: res.insertId }).where(and(eq(deliveryEarnings.partnerId, partyId), eq(deliveryEarnings.status, "pending")));
    return res.insertId;
  });
  await audit(actor, "finance.settle", partyType, partyId, { amount: fromPaise(balance), settlementId: id });
  if (partyType === "delivery") {
    const [p] = await db.select({ userId: deliveryPartners.userId }).from(deliveryPartners).where(eq(deliveryPartners.id, partyId)).limit(1);
    if (p) await notify(p.userId, "payout_processed", { amount: fromPaise(balance) });
  } else {
    const [v] = await db.select({ userId: vendors.userId }).from(vendors).where(eq(vendors.id, partyId)).limit(1);
    if (v) await notify(v.userId, "payout_processed", { amount: fromPaise(balance) });
  }
  return { settlementId: id, amount: fromPaise(balance) };
}

export async function businessReport(from: Date, to: Date) {
  const range = and(gte(orders.createdAt, from), lt(orders.createdAt, to));
  const [agg] = await db
    .select({
      orders: sql<number>`COUNT(*)`,
      delivered: sql<number>`SUM(${orders.status} = 'delivered')`,
      cancelled: sql<number>`SUM(${orders.status} = 'cancelled')`,
      gov: sql<string>`COALESCE(SUM(CASE WHEN ${orders.status} = 'delivered' THEN ${orders.total} END), 0)`,
      commission: sql<string>`COALESCE(SUM(CASE WHEN ${orders.status} = 'delivered' THEN ${orders.commission} END), 0)`,
      deliveryFees: sql<string>`COALESCE(SUM(CASE WHEN ${orders.status} = 'delivered' THEN ${orders.deliveryFee} END), 0)`,
      platformFees: sql<string>`COALESCE(SUM(CASE WHEN ${orders.status} = 'delivered' THEN ${orders.platformFee} END), 0)`,
      discounts: sql<string>`COALESCE(SUM(CASE WHEN ${orders.status} = 'delivered' THEN ${orders.discount} END), 0)`,
      avgDeliveryMins: sql<number | null>`AVG(CASE WHEN ${orders.status} = 'delivered' THEN TIMESTAMPDIFF(MINUTE, ${orders.createdAt}, ${orders.deliveredAt}) END)`,
    })
    .from(orders)
    .where(range);
  const [exp] = await db
    .select({ expense: sql<string>`COALESCE(SUM(${deliveryEarnings.amount}), 0)` })
    .from(deliveryEarnings)
    .innerJoin(orders, eq(orders.id, deliveryEarnings.orderId))
    .where(range);
  const delivered = Number(agg?.delivered ?? 0);
  const revenue = toPaise(agg?.commission ?? 0) + toPaise(agg?.deliveryFees ?? 0) + toPaise(agg?.platformFees ?? 0);
  const contribution = revenue - toPaise(exp?.expense ?? 0) - toPaise(agg?.discounts ?? 0);
  return {
    orders: Number(agg?.orders ?? 0),
    delivered,
    cancelled: Number(agg?.cancelled ?? 0),
    cancellationRate: Number(agg?.orders) ? Math.round((Number(agg?.cancelled) / Number(agg?.orders)) * 1000) / 10 : 0,
    grossOrderValue: String(agg?.gov ?? "0"),
    commission: String(agg?.commission ?? "0"),
    deliveryFees: String(agg?.deliveryFees ?? "0"),
    platformFees: String(agg?.platformFees ?? "0"),
    discounts: String(agg?.discounts ?? "0"),
    netRevenue: fromPaise(revenue),
    deliveryExpense: String(exp?.expense ?? "0"),
    contributionMargin: fromPaise(contribution),
    contributionPerOrder: delivered ? fromPaise(Math.round(contribution / delivered)) : "0.00",
    avgDeliveryMins: agg?.avgDeliveryMins ? Math.round(Number(agg.avgDeliveryMins)) : null,
  };
}

export async function partnerEarningsSummary(partnerId: number) {
  const q = (days: number) =>
    db
      .select({ amt: sql<string>`COALESCE(SUM(${deliveryEarnings.amount} + ${deliveryEarnings.tip}), 0)`, n: sql<number>`SUM(${deliveryEarnings.kind} = 'delivery')` })
      .from(deliveryEarnings)
      .where(and(eq(deliveryEarnings.partnerId, partnerId), gte(deliveryEarnings.createdAt, sql`DATE_SUB(CURRENT_DATE, INTERVAL ${days - 1} DAY)`)));
  const [[today], [week], [month], [pending]] = await Promise.all([
    q(1),
    q(7),
    q(30),
    db
      .select({ amt: sql<string>`COALESCE(SUM(${deliveryEarnings.amount} + ${deliveryEarnings.tip}), 0)` })
      .from(deliveryEarnings)
      .where(and(eq(deliveryEarnings.partnerId, partnerId), inArray(deliveryEarnings.status, ["pending", "in_payout"]))),
  ]);
  return { today: today?.amt ?? "0", todayCount: Number(today?.n ?? 0), week: week?.amt ?? "0", month: month?.amt ?? "0", monthCount: Number(month?.n ?? 0), pending: pending?.amt ?? "0" };
}
