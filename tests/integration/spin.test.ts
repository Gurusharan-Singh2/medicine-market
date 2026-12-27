import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as core from "../../packages/core/src";
import { closeDb, db, orders, spinGifts } from "../../packages/database/src";
import { makeCustomer, order, otcProducts, partnersOnline } from "./helpers";

const POINT = { lat: 26.852, lng: 80.947, pincode: "226001" };
let items: { productId: number; qty: number }[];
type C = Awaited<ReturnType<typeof makeCustomer>>;
type Gift = core.SpinSettings["gifts"][number];

const FREE: Gift = { id: "free", kind: "free_delivery", type: "flat", value: 0, maxDiscount: 0, minOrder: 0, chance: 100, monthlyLimit: null };
const FLAT: Gift = { ...FREE, id: "flat", kind: "cart", value: 10, minOrder: 10 };
const CODE: Gift = { ...FLAT, id: "code", kind: "coupon", value: 15, minOrder: 15 };
const wheel = (gifts: Gift[], more: Partial<core.SpinSettings> = {}) => core.setSetting("spin", { ...core.DEFAULT_SPIN, enabled: true, since: new Date(Date.now() - 60_000).toISOString(), monthlyBudget: 1_000_000, gifts, ...more });
const cod = (c: C, more: Partial<core.PlaceOrderInput> = {}) => core.placeOrder({ ...c, items, paymentMethod: "cod", ...more });
const deliver = (id: number) => db.update(orders).set({ status: "delivered", deliveredAt: new Date() }).where(eq(orders.id, id));
const gift = async (orderId: number) => (await db.select().from(spinGifts).where(eq(spinGifts.orderId, orderId)))[0]!;

/** A customer with a gift that has started. */
async function winner(g: Gift) {
  await wheel([g]);
  const c = await makeCustomer();
  const first = await cod(c);
  await core.spinWheel(await order(first.orderId));
  await deliver(first.orderId);
  return { c, won: await gift(first.orderId) };
}

beforeAll(async () => {
  await partnersOnline();
  items = [{ productId: (await otcProducts(1))[0]!, qty: 1 }];
  // Delivery has to cost something for the free delivery gift.
  const checkout = await core.getSetting("checkout");
  await core.setSetting("checkout", { ...checkout, deliveryFee: { ...checkout.deliveryFee, freeAbove: 0 } });
});
afterAll(async () => {
  await core.setSetting("spin", core.DEFAULT_SPIN);
  await core.setSetting("checkout", core.DEFAULT_SETTINGS.checkout);
  core.getRedis()?.disconnect();
  await closeDb();
});

describe("spin the wheel", () => {
  it("gives one gift per order, also when it is spun many times at once", async () => {
    await wheel([{ ...FREE, chance: 50 }, { ...FLAT, chance: 50 }]);
    const o = await order((await cod(await makeCustomer())).orderId);
    expect((await core.spinState(o))!.gifts.map((g) => g.chance)).toEqual([50, 50]);
    const all = await Promise.all(Array.from({ length: 6 }, () => core.spinWheel(o)));
    expect(new Set(all.map((r) => r.won.code)).size).toBe(1);
    expect(all.filter((r) => r.index >= 0)).toHaveLength(1);
    expect(await core.spinState(o)).toMatchObject({ gifts: [], won: { started: false, used: false } });
  });

  it("gives no spin when it is off, for older orders, small orders and cancelled orders", async () => {
    const o = await order((await cod(await makeCustomer())).orderId);
    await wheel([FREE], { enabled: false });
    expect(await core.spinState(o)).toBeNull();
    await expect(core.spinWheel(o)).rejects.toThrow(/no spin/);
    await wheel([FREE], { since: new Date(Date.now() + 60_000).toISOString() });
    expect(await core.spinState(o)).toBeNull();
    await wheel([FREE], { minOrder: 99_999 });
    expect(await core.spinState(o)).toBeNull();
    await wheel([FREE]);
    expect(await core.spinState(o)).not.toBeNull();
    expect(await core.spinState({ ...o, status: "pending_payment" })).toBeNull();
    expect(await core.spinState({ ...o, status: "cancelled" })).toBeNull();
  });

  it("holds the monthly limit when customers spin together", async () => {
    await wheel([{ ...FLAT, id: "limited", monthlyLimit: 2 }]);
    const list = await Promise.all([1, 2, 3, 4].map(async () => order((await cod(await makeCustomer())).orderId)));
    const r = await Promise.allSettled(list.map((o) => core.spinWheel(o)));
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(2);
  });

  it("starts after delivery, applies by itself once, and comes back when that order is cancelled", async () => {
    await wheel([FLAT]);
    const c = await makeCustomer();
    const first = await cod(c);
    await core.spinWheel(await order(first.orderId));
    expect((await core.quote(POINT, items, { userId: c.userId })).totals!.giftIds).toEqual([]);
    await deliver(first.orderId);
    const id = (await gift(first.orderId)).id;
    const q = await core.quote(POINT, items, { userId: c.userId });
    expect(q).toMatchObject({ totals: { discount: "10.00", discountKind: "gift", giftIds: [id] }, gifts: [{ id, state: "applied" }] });
    expect(await core.quote(POINT, items, { userId: c.userId, laterGiftIds: [id] })).toMatchObject({ totals: { discount: "0.00", giftIds: [] }, gifts: [{ state: "later" }] });
    expect((await core.quote(POINT, items, { userId: (await makeCustomer()).userId })).gifts).toEqual([]);
    const second = await cod(c, { giftIds: [id] });
    const o = await order(second.orderId);
    expect([o.discount, o.total, o.couponCode]).toEqual(["10.00", q.totals!.total, (await gift(first.orderId)).code]);
    expect(await gift(first.orderId)).toMatchObject({ usedOrderId: second.orderId, usedCost: "10.00" });
    await expect(cod(c, { giftIds: [id] })).rejects.toThrow(/gift/);
    await core.cancelOrder({ id: c.userId, role: "customer" }, second.orderId, "test");
    expect(await gift(first.orderId)).toMatchObject({ usedOrderId: null, usedCost: null });
  });

  it("is used by only one of two orders placed together", async () => {
    const { c, won } = await winner(FLAT);
    const r = await Promise.allSettled([cod(c, { giftIds: [won.id] }), cod(c, { giftIds: [won.id] })]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  });

  it("gives free delivery", async () => {
    const { c, won } = await winner(FREE);
    const o = await order((await cod(c)).orderId);
    expect(o.deliveryFee).toBe("0.00");
    expect(Number((await db.select().from(spinGifts).where(eq(spinGifts.id, won.id)))[0]!.usedCost)).toBeGreaterThan(0);
  });

  it("gives a code that works only for the winner, once", async () => {
    const { c, won } = await winner(CODE);
    const other = await makeCustomer();
    expect((await core.quote(POINT, items, { userId: c.userId })).coupons!.some((x) => x.code === won.code)).toBe(true);
    expect((await core.quote(POINT, items, { userId: other.userId })).coupons!.some((x) => x.code === won.code)).toBe(false);
    expect((await core.quote(POINT, items, { userId: other.userId, couponCode: won.code })).couponError).toMatch(/Invalid/);
    await expect(cod(other, { couponCode: won.code })).rejects.toThrow(/Invalid/);
    const o = await order((await cod(c, { couponCode: won.code.toLowerCase() })).orderId);
    expect([o.discount, o.couponCode]).toEqual(["15.00", won.code]);
    await expect(cod(c, { couponCode: won.code })).rejects.toThrow(/Invalid/);
  });

  it("does not work after the last day", async () => {
    const { c, won } = await winner(FLAT);
    await db.update(spinGifts).set({ expiresAt: new Date(Date.now() - 1000) }).where(and(eq(spinGifts.id, won.id)));
    expect((await core.quote(POINT, items, { userId: c.userId })).gifts).toEqual([]);
  });

  it("keeps cart, order page and cancelling working while the table is missing", async () => {
    const c = await makeCustomer();
    const placed = await cod(c);
    await db.execute(sql`RENAME TABLE spin_gifts TO spin_gifts_x`);
    try {
      expect((await core.quote(POINT, items, { userId: c.userId })).totals).not.toBeNull();
      expect(await core.spinState(await order(placed.orderId))).toBeNull();
      expect(await core.spinStats()).toMatchObject({ spins: 0 });
      await core.cancelOrder({ id: c.userId, role: "customer" }, placed.orderId, "test");
      expect((await cod(c)).code).toBeTruthy();
    } finally {
      await db.execute(sql`RENAME TABLE spin_gifts_x TO spin_gifts`);
    }
    expect((await order(placed.orderId)).status).toBe("cancelled");
  });
});
