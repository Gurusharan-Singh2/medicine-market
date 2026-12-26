import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as core from "../../packages/core/src";
import { categories, closeDb, coupons, db, notifications, orderItems, orders, products, refillPreferences, users } from "../../packages/database/src";
import { makeCustomer, order, otcProducts, partnersOnline } from "./helpers";

const DAY = 86_400_000;
const POINT = { lat: 26.852, lng: 80.947, pincode: "226001" };
let product: number;
let second: number;

/** A delivered order of one product, some days ago. */
async function bought(c: { userId: number; addressId: number }, productId: number, daysAgo: number, qty = 1, status: "delivered" | "cancelled" | "preparing" = "delivered") {
  const at = new Date(Date.now() - daysAgo * DAY);
  const [p] = await db.select().from(products).where(eq(products.id, productId));
  const [o] = await db.insert(orders).values({ code: `T${core.randomToken(6)}`.slice(0, 20), userId: c.userId, addressId: c.addressId, addressSnapshot: {}, deliveryLat: "26.85", deliveryLng: "80.94", status, itemsTotal: "100", mrpTotal: "100", total: "100", paymentMethod: "cod", pickupOtp: "1111", deliveryOtp: "2222", createdAt: at, deliveredAt: status === "delivered" ? at : null });
  await db.insert(orderItems).values({ orderId: o.insertId, productId, name: p!.name, packSize: p!.packSize, qty, unitPrice: "100", mrp: "100", gstPct: "12" });
}
const inbox = (userId: number, template: string) => db.select().from(notifications).where(and(eq(notifications.userId, userId), eq(notifications.template, template)));

beforeAll(async () => {
  await partnersOnline();
  const ids = await otcProducts(6);
  const rows = (await db.select().from(products)).filter((p) => ids.includes(p.id) && !["Device", "Test Kit", "Condom"].includes(p.form));
  [product, second] = [rows[0]!.id, rows[1]!.id];
});
afterAll(async () => {
  core.getRedis()?.disconnect();
  await closeDb();
});

describe("refill reminders", () => {
  it("finds regular items from past orders, without cancelled ones and private categories", async () => {
    const c = await makeCustomer();
    await bought(c, product, 57);
    await bought(c, product, 27);
    await bought(c, second, 60, 1, "cancelled");
    const [priv] = await db.select({ id: products.id }).from(products).innerJoin(categories, eq(categories.id, products.categoryId)).where(eq(categories.slug, "lubricants-gels")).limit(1);
    await bought(c, priv!.id, 60);
    await bought(c, priv!.id, 30);
    const list = await core.customerRefills(c.userId);
    expect(list.map((r) => r.productId)).toEqual([product]);
    expect(list[0]).toMatchObject({ regular: true, cycleDays: 30, daysLeft: 3, active: false });
  });

  it("reminds only customers who switched it on, once per stage, without naming the medicine", async () => {
    const on = await makeCustomer();
    const off = await makeCustomer();
    for (const c of [on, off]) for (const p of [product, second]) { await bought(c, p, 57); await bought(c, p, 27); }
    await core.setRefill(on.userId, product, { active: true });
    await core.setRefill(on.userId, second, { active: true });
    await core.setRefillChannels(on.userId, { push: false, sms: true, email: false, whatsapp: true });
    await Promise.all([core.runRefillReminders(), core.runRefillReminders()]);
    await core.runRefillReminders();
    const sent = await inbox(on.userId, "refill_due");
    expect(sent.map((n) => n.channel).sort()).toEqual(["in_app", "sms", "whatsapp"]);
    expect(sent.every((n) => n.status === "sent" && n.link === "/account/refills")).toBe(true);
    const names = (await core.customerRefills(on.userId)).map((r) => r.name);
    for (const n of sent) for (const name of names) expect(`${n.title} ${n.body}`).not.toContain(name);
    expect(sent[0]!.body).toContain("in about 3 days");
    expect(await inbox(off.userId, "refill_due")).toHaveLength(0);
    // The last reminder, two days later.
    await core.runRefillReminders(new Date(Date.now() + 2 * DAY));
    expect((await inbox(on.userId, "refill_due")).filter((n) => n.channel === "in_app")).toHaveLength(2);
  });

  it("sends one reminder and one invitation per customer, also when the job runs several times at once", async () => {
    const reminded: number[] = [];
    const invited: number[] = [];
    for (let i = 0; i < 12; i++) {
      const c = await makeCustomer();
      for (const p of [product, second]) { await bought(c, p, 57); await bought(c, p, 27); }
      if (i % 3) for (const p of [product, second]) await core.setRefill(c.userId, p, { active: true });
      (i % 3 ? reminded : invited).push(c.userId);
    }
    await Promise.all(Array.from({ length: 8 }, () => core.runRefillReminders()));
    const count = async (id: number, template: string) => (await inbox(id, template)).filter((n) => n.channel === "in_app").length;
    expect(await Promise.all(reminded.map((id) => count(id, "refill_due")))).toEqual(reminded.map(() => 1));
    expect(await Promise.all(invited.map((id) => count(id, "refill_invite")))).toEqual(invited.map(() => 1));
  });

  it("invites a regular customer once, inside the site only", async () => {
    const c = await makeCustomer();
    await bought(c, product, 50);
    await bought(c, product, 20);
    await core.runRefillReminders();
    await core.runRefillReminders();
    expect((await inbox(c.userId, "refill_invite")).map((n) => n.channel)).toEqual(["in_app"]);
    expect(await inbox(c.userId, "refill_due")).toHaveLength(0);
  });

  it("does not remind about an item that is already on its way, or a closed account", async () => {
    const c = await makeCustomer();
    const closed = await makeCustomer();
    for (const x of [c, closed]) { await bought(x, product, 57); await bought(x, product, 27); await core.setRefill(x.userId, product, { active: true }); }
    await bought(c, product, 0, 1, "preparing");
    await db.update(users).set({ status: "deletion_requested" }).where(eq(users.id, closed.userId));
    await core.runRefillReminders();
    expect(await inbox(c.userId, "refill_due")).toHaveLength(0);
    expect(await inbox(closed.userId, "refill_due")).toHaveLength(0);
  });

  it("puts the usual quantity in the cart, once, and only items the customer bought", async () => {
    const c = await makeCustomer();
    await bought(c, product, 30, 2);
    await core.refillToCart(c.userId, [product]);
    expect(await core.refillToCart(c.userId, [product, second])).toEqual({ added: 1, skipped: 1 });
    const { cartId } = await core.getOrCreateCart(c.userId, null);
    expect(await core.cartLines(cartId)).toEqual([{ productId: product, qty: 2 }]);
    await expect(core.setRefill(c.userId, second, { active: true })).rejects.toThrow(/ordered before/);
  });

  it("gives the customer's own discount in the cart and on the order, and keeps a weaker coupon unused", async () => {
    const c = await makeCustomer();
    await bought(c, product, 30);
    const items = [{ productId: product, qty: 1 }];
    await core.setRefillDiscount(c.userId, 20);
    expect((await core.quote(POINT, items, { userId: c.userId })).totals?.discount).toBe("0.00");
    await core.setRefill(c.userId, product, { active: true });
    const code = `W${core.randomToken(4).replace(/[^A-Za-z0-9]/g, "").toUpperCase()}X`;
    await db.insert(coupons).values({ code, description: "t", type: "flat", value: "1", minOrder: "0" });
    const q = await core.quote(POINT, items, { userId: c.userId, couponCode: code });
    expect(q).toMatchObject({ refillPct: 20, totals: { discountKind: "refill" } });
    expect((await core.quote(POINT, items, { userId: (await makeCustomer()).userId })).totals?.discount).toBe("0.00");
    const placed = await core.placeOrder({ ...c, items, paymentMethod: "cod", couponCode: code });
    const o = await order(placed.orderId);
    expect(Number(o.discount)).toBeCloseTo(Number(o.itemsTotal) * 0.2, 1);
    expect([o.discount, o.total, o.couponCode]).toEqual([q.totals!.discount, q.totals!.total, null]);
    expect((await db.select({ used: coupons.used }).from(coupons).where(eq(coupons.code, code)))[0]!.used).toBe(0);
    expect((await core.refillCustomers()).find((x) => x.id === c.userId)).toMatchObject({ reminders: 1, discountPct: 20 });
  });

  it("keeps checkout working while the tables are missing", async () => {
    await db.execute(sql`RENAME TABLE refill_preferences TO refill_preferences_x`);
    try {
      expect((await core.quote(POINT, [{ productId: product, qty: 1 }], { userId: 1 })).totals).not.toBeNull();
    } finally {
      await db.execute(sql`RENAME TABLE refill_preferences_x TO refill_preferences`);
    }
    expect(await db.select().from(refillPreferences).limit(1)).toBeDefined();
  });
});
