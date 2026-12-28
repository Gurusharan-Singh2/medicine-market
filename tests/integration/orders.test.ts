import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as core from "../../packages/core/src";
import { addresses, closeDb, coupons, deliveryAssignments, deliveryEarnings, ledgerEntries, orderStatusHistory, orders, payments, prescriptions, products, vendorAssignments, vendorInventory } from "../../packages/database/src";
import { and, eq, sql } from "drizzle-orm";
import { db, inventory, makeCustomer, openDeliveryOffer, openVendorOffer, order, otcProducts, partnersOnline, rxProduct, uploadRx } from "./helpers";

beforeAll(async () => {
  await partnersOnline();
});
afterAll(async () => {
  core.getRedis()?.disconnect();
  await closeDb();
});

describe("location & serviceability", () => {
  it("serves Hazratganj and rejects a point outside the city", async () => {
    const ok = await core.checkServiceability({ lat: 26.852, lng: 80.947 });
    expect(ok.serviceable).toBe(true);
    expect(ok.city?.slug).toBe("lucknow");
    expect(ok.maxRadiusKm).toBe(6);
    const far = await core.checkServiceability({ lat: 28.61, lng: 77.2 });
    expect(far.serviceable).toBe(false);
  });
  it("discovers nearby retail vendors only (wholesale and pending excluded)", async () => {
    const vs = await core.nearbyRetailVendors({ lat: 26.845, lng: 80.925 }, 6);
    const names = vs.map((v) => v.businessName);
    expect(names).not.toContain("Awadh Wholesale Drug House");
    expect(names).not.toContain("Charbagh New Pharmacy");
    expect(vs.every((v) => v.straightKm <= 6)).toBe(true);
  });
});

describe("catalogue", () => {
  it("searches by composition and hides restricted items", async () => {
    const r = await core.listProducts({ q: "Paracetamol" });
    expect(r.total).toBeGreaterThan(0);
    const restricted = await core.listProducts({ q: "Restricted Demo" });
    expect(restricted.total).toBe(0);
  });
});

describe("medicine order end to end", () => {
  it("COD order → vendor accepts → partner delivers with OTPs → earnings + balanced ledger", async () => {
    const c = await makeCustomer();
    const items = (await otcProducts(2)).map((productId) => ({ productId, qty: 1 }));
    const placed = await core.placeOrder({ userId: c.userId, addressId: c.addressId, items, paymentMethod: "cod" });
    let o = await order(placed.orderId);
    expect(o.status).toBe("awaiting_vendor");
    const inv = await inventory(o.vendorId!, items[0]!.productId);
    expect(inv.reserved).toBeGreaterThanOrEqual(1); // stock reserved at checkout

    const offer = await openVendorOffer(o.id);
    await core.vendorRespond(offer!.userId, offer!.id, true);
    await core.vendorUpdateStatus(offer!.userId, o.id, "ready_for_pickup");
    const d = await openDeliveryOffer(o.id);
    expect(d).toBeTruthy();
    await core.partnerRespond(d!.userId, d!.id, true);
    o = await order(o.id);
    await expect(core.partnerAdvance(d!.userId, o.id, "pickup", { otp: "0000" === o.pickupOtp ? "1111" : "0000" })).rejects.toThrow(/OTP/);
    await core.partnerAdvance(d!.userId, o.id, "pickup", { otp: o.pickupOtp });
    await expect(core.partnerAdvance(d!.userId, o.id, "deliver", { otp: "9999" === o.deliveryOtp ? "8888" : "9999" })).rejects.toThrow(/OTP/);
    await core.partnerAdvance(d!.userId, o.id, "deliver", { otp: o.deliveryOtp });
    o = await order(o.id);
    expect(o.status).toBe("delivered");
    expect(o.paymentStatus).toBe("cod_collected");

    const after = await inventory(o.vendorId!, items[0]!.productId);
    expect(after.stock).toBe(inv.stock - 1);
    expect(after.reserved).toBe(inv.reserved - 1);

    const [e] = await db.select().from(deliveryEarnings).where(eq(deliveryEarnings.orderId, o.id));
    expect(Number(e!.amount)).toBeGreaterThanOrEqual(25); // minimum payout
    const [{ dr, cr }] = (await db.select({ dr: sql<string>`SUM(debit)`, cr: sql<string>`SUM(credit)` }).from(ledgerEntries).where(eq(ledgerEntries.refId, o.id))) as [{ dr: string; cr: string }];
    expect(Number(dr)).toBeCloseTo(Number(cr), 2);
  });

  it("vendor rejection reassigns to the next pharmacy and moves the reservation", async () => {
    const c = await makeCustomer();
    const items = (await otcProducts(1)).map((productId) => ({ productId, qty: 1 }));
    const placed = await core.placeOrder({ userId: c.userId, addressId: c.addressId, items, paymentMethod: "cod" });
    const first = await openVendorOffer(placed.orderId);
    const invBefore = await inventory(first!.vendorId, items[0]!.productId);
    await core.vendorRespond(first!.userId, first!.id, false, "Item out of stock");
    const second = await openVendorOffer(placed.orderId);
    expect(second).toBeTruthy();
    expect(second!.vendorId).not.toBe(first!.vendorId);
    expect((await inventory(first!.vendorId, items[0]!.productId)).reserved).toBe(invBefore.reserved - 1);
    expect((await order(placed.orderId)).vendorId).toBe(second!.vendorId);
  });

  it("shows usable coupons with their exact discount, and counts free delivery as saved", async () => {
    const c = await makeCustomer();
    const [a] = await db.select().from(addresses).where(eq(addresses.id, c.addressId));
    const point = { lat: Number(a!.lat), lng: Number(a!.lng), pincode: a!.pincode };
    await db.insert(coupons).values([
      { code: "TOLDTEST", description: "Expired", type: "flat", value: "10.00", validTo: new Date(Date.now() - 1000) },
      { code: "TUSEDTEST", description: "Used up", type: "flat", value: "10.00", usageLimit: 1, used: 1 },
      { code: "TBIGTEST", description: "Large orders", type: "flat", value: "10.00", minOrder: "90000.00" },
    ]);
    await core.invalidate("coupons:");
    const items = (await otcProducts(1)).map((productId) => ({ productId, qty: 5 }));
    const q = await core.quote(point, items);
    const codes = q.coupons!.map((o) => o.code);
    expect(codes).not.toContain("TOLDTEST");
    expect(codes).not.toContain("TUSEDTEST");
    const big = q.coupons!.find((o) => o.code === "TBIGTEST")!;
    expect(big.discount).toBe("0.00");
    expect(Number(big.gap)).toBeCloseTo(90000 - Number(q.totals!.itemsTotal), 2);
    for (const o of q.coupons!.filter((x) => Number(x.discount) > 0)) expect((await core.quote(point, items, { couponCode: o.code })).totals!.discount).toBe(o.discount);
    expect(Number(q.totals!.deliverySaved) > 0).toBe(Number(q.totals!.deliveryFee) === 0);
  });

  it("suggests available products that are not in the cart and need no prescription, and passes on delivery instructions", async () => {
    const c = await makeCustomer();
    const ids = await otcProducts(2);
    const list = await core.cartSuggestions(ids);
    expect(list.length).toBeGreaterThan(3);
    expect(list.every((p) => p.available && !p.rxRequired && !ids.includes(p.id))).toBe(true);
    expect(new Set(list.map((p) => p.id)).size).toBe(list.length);
    const placed = await core.placeOrder({ userId: c.userId, addressId: c.addressId, items: [{ productId: ids[0]!, qty: 1 }], paymentMethod: "cod", instructions: "Call when you arrive" });
    expect((await order(placed.orderId)).addressSnapshot).toMatchObject({ instructions: "Call when you arrive" });
  });

  it("vendor timeout expires the offer and reassigns", async () => {
    const c = await makeCustomer();
    const items = (await otcProducts(1)).map((productId) => ({ productId, qty: 1 }));
    const placed = await core.placeOrder({ userId: c.userId, addressId: c.addressId, items, paymentMethod: "cod" });
    const first = await openVendorOffer(placed.orderId);
    await db.update(vendorAssignments).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(vendorAssignments.id, first!.id));
    await core.expireStaleOffers();
    const [a] = await db.select().from(vendorAssignments).where(eq(vendorAssignments.id, first!.id));
    expect(a!.status).toBe("expired");
    expect((await openVendorOffer(placed.orderId))?.vendorId).not.toBe(first!.vendorId);
  });

  it("concurrent partner acceptance: only one partner wins", async () => {
    const c = await makeCustomer();
    const items = (await otcProducts(1)).map((productId) => ({ productId, qty: 1 }));
    const placed = await core.placeOrder({ userId: c.userId, addressId: c.addressId, items, paymentMethod: "cod" });
    const offer = await openVendorOffer(placed.orderId);
    await core.vendorRespond(offer!.userId, offer!.id, true);
    const d = await openDeliveryOffer(placed.orderId);
    const results = await Promise.allSettled([core.partnerRespond(d!.userId, d!.id, true), core.partnerRespond(d!.userId, d!.id, true), core.partnerRespond(d!.userId, d!.id, true)]);
    expect(results.filter((r) => r.status === "fulfilled").length).toBe(1);
    const accepted = await db.select().from(deliveryAssignments).where(and(eq(deliveryAssignments.orderId, placed.orderId), eq(deliveryAssignments.status, "accepted")));
    expect(accepted.length).toBe(1);
  });

  it("concurrent vendor acceptance is idempotent", async () => {
    const c = await makeCustomer();
    const items = (await otcProducts(1)).map((productId) => ({ productId, qty: 1 }));
    const placed = await core.placeOrder({ userId: c.userId, addressId: c.addressId, items, paymentMethod: "cod" });
    const offer = await openVendorOffer(placed.orderId);
    const res = await Promise.allSettled([core.vendorRespond(offer!.userId, offer!.id, true), core.vendorRespond(offer!.userId, offer!.id, true)]);
    expect(res.filter((r) => r.status === "fulfilled").length).toBe(1);
  });

  it("stock reservation never oversells", async () => {
    const [pid] = await otcProducts(1);
    // Leave exactly 1 sellable unit at every vendor for this product.
    await db.execute(sql`UPDATE vendor_inventory SET stock = reserved + 1 WHERE product_id = ${pid}`);
    const customers = await Promise.all([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(() => makeCustomer()));
    const res = await Promise.allSettled(customers.map((c) => core.placeOrder({ userId: c.userId, addressId: c.addressId, items: [{ productId: pid!, qty: 1 }, ...[]], paymentMethod: "cod" }).catch((e) => { throw e; })));
    const rows = (await db.execute(sql`SELECT SUM(stock) s, SUM(reserved) r FROM vendor_inventory WHERE product_id = ${pid}`)) as unknown as [{ s: string; r: string }[]];
    expect(Number(rows[0][0]!.r)).toBeLessThanOrEqual(Number(rows[0][0]!.s));
    expect(res.some((r) => r.status === "rejected")).toBe(true);
  });

  it("restricted products cannot be ordered", async () => {
    const c = await makeCustomer();
    const [r] = (await db.execute(sql`SELECT id FROM products WHERE restricted = 1 LIMIT 1`)) as unknown as [{ id: number }[]];
    await expect(core.placeOrder({ userId: c.userId, addressId: c.addressId, items: [{ productId: r[0]!.id, qty: 1 }], paymentMethod: "cod" })).rejects.toThrow();
  });

  it("orders outside the serviceable area are refused", async () => {
    const c = await makeCustomer(28.61, 77.2);
    const items = (await otcProducts(1)).map((productId) => ({ productId, qty: 1 }));
    await expect(core.placeOrder({ userId: c.userId, addressId: c.addressId, items, paymentMethod: "cod" })).rejects.toThrow();
  });
});

describe("prescriptions", () => {
  it("blocks Rx items without a prescription, holds for review, releases on approval", async () => {
    const c = await makeCustomer();
    const items = [{ productId: await rxProduct(), qty: 1 }];
    await expect(core.placeOrder({ userId: c.userId, addressId: c.addressId, items, paymentMethod: "cod" })).rejects.toThrow(/prescription/i);
    const rx = await uploadRx(c.userId);
    const placed = await core.placeOrder({ userId: c.userId, addressId: c.addressId, items, paymentMethod: "cod", prescriptionId: rx });
    expect((await order(placed.orderId)).status).toBe("rx_review");
    expect(await openVendorOffer(placed.orderId)).toBeFalsy(); // vendor can't fulfil before verification
    await core.reviewPrescription({ id: 1, role: "admin" }, rx, "approved");
    expect((await order(placed.orderId)).status).toBe("awaiting_vendor");
    expect(await openVendorOffer(placed.orderId)).toBeTruthy();
  });
  it("rejection cancels the order and releases stock", async () => {
    const c = await makeCustomer();
    const items = [{ productId: await rxProduct(), qty: 1 }];
    const rx = await uploadRx(c.userId);
    const placed = await core.placeOrder({ userId: c.userId, addressId: c.addressId, items, paymentMethod: "cod", prescriptionId: rx });
    await expect(core.reviewPrescription({ id: 1, role: "admin" }, rx, "rejected")).rejects.toThrow(/reason/);
    await core.reviewPrescription({ id: 1, role: "admin" }, rx, "rejected", "Doctor details missing");
    expect((await order(placed.orderId)).status).toBe("cancelled");
  });
  it("an approved prescription skips the check for the same medicine only", async () => {
    const c = await makeCustomer();
    const admin = { id: 1, role: "admin" as const };
    const rxMeds = await db.select({ id: products.id }).from(products).innerJoin(vendorInventory, eq(vendorInventory.productId, products.id)).where(and(eq(products.rxRequired, true), eq(products.restricted, false), eq(products.active, true), eq(vendorInventory.vendorId, 1), sql`${vendorInventory.stock} - ${vendorInventory.reserved} > 8`)).limit(2);
    const [a, b] = rxMeds.map((r) => r.id) as [number, number];
    const rx = await uploadRx(c.userId);
    const place = async (...ids: number[]) => (await core.placeOrder({ userId: c.userId, addressId: c.addressId, items: ids.map((productId) => ({ productId, qty: 1 })), paymentMethod: "cod", prescriptionId: rx })).orderId;
    const status = async (id: number) => (await order(id)).status;
    const rxStatus = async () => (await db.select({ s: prescriptions.status }).from(prescriptions).where(eq(prescriptions.id, rx)))[0]!.s;
    await core.reviewPrescription(admin, rx, "approved"); // approved before any order: for no medicine yet
    const first = await place(a);
    expect(await status(first)).toBe("rx_review");
    await core.reviewPrescription(admin, rx, "approved");
    expect(await status(first)).toBe("awaiting_vendor");
    expect(await status(await place(a))).toBe("awaiting_vendor"); // same medicine again
    const other = await place(b);
    expect(await status(other)).toBe("rx_review");
    expect(await openVendorOffer(other)).toBeFalsy();
    await core.reviewPrescription(admin, rx, "rejected", "Not on this prescription");
    expect([await status(other), await rxStatus()]).toEqual(["cancelled", "approved"]); // only this order
    expect(await status(await place(a))).toBe("awaiting_vendor");
    const both = await place(a, b);
    expect(await status(both)).toBe("rx_review");
    await core.reviewPrescription(admin, rx, "approved");
    expect([...(await core.rxApprovedFor([rx])).get(rx)!].sort()).toEqual([a, b].sort());
    expect(await status(await place(b))).toBe("awaiting_vendor");
    await db.update(prescriptions).set({ validTill: sql`DATE_SUB(CURRENT_DATE, INTERVAL 1 DAY)` }).where(eq(prescriptions.id, rx));
    expect(await status(await place(a))).toBe("rx_review"); // the approval is too old
  });
});

describe("payments", () => {
  it("online payment: success webhook releases the order; duplicate webhook is ignored; bad signature rejected", async () => {
    const c = await makeCustomer();
    const items = (await otcProducts(2)).map((productId) => ({ productId, qty: 1 }));
    const placed = await core.placeOrder({ userId: c.userId, addressId: c.addressId, items, paymentMethod: "upi" });
    expect((await order(placed.orderId)).status).toBe("pending_payment");
    const o = await order(placed.orderId);
    const p = await core.createPayment("order", o.id, c.userId, o.total, "upi");
    const body = JSON.stringify({ id: "evt_test_1", type: "payment.captured", providerOrderId: p.providerOrderId, providerPaymentId: "pay_1", amount: o.total });
    await expect(core.handleWebhook(body, "bad-signature")).rejects.toThrow(/signature/i);
    await core.handleWebhook(body, core.signWebhook(body));
    expect(await core.handleWebhook(body, core.signWebhook(body))).toEqual({ duplicate: true });
    const after = await order(o.id);
    expect(after.paymentStatus).toBe("paid");
    expect(after.status).toBe("awaiting_vendor");
  });
  it("payment failure keeps the order unpaid", async () => {
    const c = await makeCustomer();
    const items = (await otcProducts(2)).map((productId) => ({ productId, qty: 1 }));
    const placed = await core.placeOrder({ userId: c.userId, addressId: c.addressId, items, paymentMethod: "card" });
    const o = await order(placed.orderId);
    const p = await core.createPayment("order", o.id, c.userId, o.total, "card");
    await core.mockComplete(p.providerOrderId!, "failure");
    const after = await order(o.id);
    expect(after.paymentStatus).toBe("failed");
    expect(after.status).toBe("pending_payment");
  });
  it("cancelling a paid order adds one pending refund, which counts only after an admin sent it, and releases stock", async () => {
    const c = await makeCustomer();
    const items = (await otcProducts(2)).map((productId) => ({ productId, qty: 1 }));
    const placed = await core.placeOrder({ userId: c.userId, addressId: c.addressId, items, paymentMethod: "upi" });
    const o = await order(placed.orderId);
    const p = await core.createPayment("order", o.id, c.userId, o.total, "upi");
    await core.mockComplete(p.providerOrderId!, "success");
    const before = await inventory(o.vendorId!, items[0]!.productId);
    await core.cancelOrder({ id: c.userId, role: "customer" }, o.id, "Ordered by mistake");
    const after = await order(o.id);
    expect(after.status).toBe("cancelled");
    expect(after.paymentStatus).toBe("paid"); // the money is still with us
    expect((await inventory(o.vendorId!, items[0]!.productId)).reserved).toBe(before.reserved - 1);
    await core.refundOrder(null, o.id, o.total, "retry");
    const due = await core.refundsOf([o.id]);
    expect(due.map((r) => [r.status, r.amount])).toEqual([["requested", o.total]]);
    const admin = { id: 1, role: "admin" as const };
    const tries = await Promise.allSettled([core.completeRefund(admin, due[0]!.id, "436123456789"), core.completeRefund(admin, due[0]!.id, "436123456789")]);
    expect(tries.map((t) => t.status).sort()).toEqual(["fulfilled", "rejected"]);
    const [pay] = await db.select().from(payments).where(eq(payments.id, p.id));
    expect(pay!.status).toBe("refunded");
    expect((await order(o.id)).paymentStatus).toBe("refunded");
    expect((await core.refundsOf([o.id])).map((r) => r.status)).toEqual(["processed"]);
  });
  it("refunds never add up to more than was paid, and a part refund leaves the rest for a cancellation", async () => {
    const c = await makeCustomer();
    const items = (await otcProducts(1)).map((productId) => ({ productId, qty: 1 }));
    const placed = await core.placeOrder({ userId: c.userId, addressId: c.addressId, items, paymentMethod: "upi" });
    const o = await order(placed.orderId);
    const p = await core.createPayment("order", o.id, c.userId, o.total, "upi");
    await core.mockComplete(p.providerOrderId!, "success");
    const admin = { id: 1, role: "admin" as const };
    const part = await core.refundOrder(admin, o.id, "10.00", "One strip was damaged");
    await core.completeRefund(admin, part!.id, "111122223333");
    expect((await order(o.id)).paymentStatus).toBe("partially_refunded");
    await expect(core.refundOrder(admin, o.id, o.total, "Too much")).rejects.toThrow(/left to refund/);
    await core.cancelOrder(admin, o.id, "Shop is closed");
    await Promise.all([core.refundOrder(admin, o.id, null, "again"), core.refundOrder(admin, o.id, null, "again")]);
    const all = await core.refundsOf([o.id]);
    expect(all).toHaveLength(2);
    expect(all.reduce((sum, r) => sum + Number(r.amount), 0)).toBeCloseTo(Number(o.total), 2);
    await core.completeRefund(admin, all[0]!.id, "444455556666");
    expect((await order(o.id)).paymentStatus).toBe("refunded");
  });
  it("money received after the order was cancelled gets a refund too", async () => {
    const c = await makeCustomer();
    const items = (await otcProducts(1)).map((productId) => ({ productId, qty: 1 }));
    const placed = await core.placeOrder({ userId: c.userId, addressId: c.addressId, items, paymentMethod: "upi" });
    const o = await order(placed.orderId);
    await core.createPayment("order", o.id, c.userId, o.total, "upi");
    await core.cancelOrder({ id: c.userId, role: "customer" }, o.id, "Changed my mind");
    expect(await core.refundsOf([o.id])).toHaveLength(0);
    await core.markOrderPaid({ id: 1, role: "admin" }, o.id);
    expect((await order(o.id)).status).toBe("cancelled");
    expect((await core.refundsOf([o.id])).map((r) => [r.status, r.amount])).toEqual([["requested", o.total]]);
  });
  it("the live bar knows running orders, how they ended for a while, and unpaid ones only with a UTR", async () => {
    const c = await makeCustomer();
    const other = await makeCustomer();
    const items = (await otcProducts(1)).map((productId) => ({ productId, qty: 1 }));
    const live = async (id = c.userId) => (await core.liveOrders(id)).map((r) => [r.code, r.status]);
    const cod = await core.placeOrder({ userId: c.userId, addressId: c.addressId, items, paymentMethod: "cod" });
    expect(await live()).toEqual([[cod.code, "awaiting_vendor"]]);
    expect(await live(other.userId)).toEqual([]);
    const upi = await core.placeOrder({ userId: c.userId, addressId: c.addressId, items, paymentMethod: "upi" });
    const p = await core.createPayment("order", upi.orderId, c.userId, (await order(upi.orderId)).total, "upi");
    expect(await live()).toHaveLength(1);
    await db.update(payments).set({ providerPaymentId: "UTR:436123456789" }).where(eq(payments.id, p.id));
    expect(await live()).toEqual([[upi.code, "pending_payment"], [cod.code, "awaiting_vendor"]]);
    await core.cancelOrder({ id: c.userId, role: "customer" }, cod.orderId, "Changed my mind");
    expect(await live()).toContainEqual([cod.code, "cancelled"]);
    await db.update(orderStatusHistory).set({ createdAt: new Date(Date.now() - 20 * 60_000) }).where(eq(orderStatusHistory.orderId, cod.orderId));
    expect((await live()).map(([code]) => code)).toEqual([upi.code]);
  });
  it("customers cannot cancel once the order is out for delivery", async () => {
    const c = await makeCustomer();
    const items = (await otcProducts(1)).map((productId) => ({ productId, qty: 1 }));
    const placed = await core.placeOrder({ userId: c.userId, addressId: c.addressId, items, paymentMethod: "cod" });
    const offer = await openVendorOffer(placed.orderId);
    await core.vendorRespond(offer!.userId, offer!.id, true);
    await core.vendorUpdateStatus(offer!.userId, placed.orderId, "ready_for_pickup");
    const d = await openDeliveryOffer(placed.orderId);
    await core.partnerRespond(d!.userId, d!.id, true);
    await core.partnerAdvance(d!.userId, placed.orderId, "pickup", { otp: (await order(placed.orderId)).pickupOtp });
    await expect(core.cancelOrder({ id: c.userId, role: "customer" }, placed.orderId, "changed mind")).rejects.toThrow(/can't be cancelled/);
  });
});

describe("labs, doctors and CMS", () => {
  it("books a lab test and prevents overbooking a slot", async () => {
    const c = await makeCustomer();
    const tests = await core.listLabTests({ packages: false });
    const t = tests.find((x) => x.minPrice)!;
    const labs = await core.labsForTest(t.id, { lat: 26.85, lng: 80.95 });
    const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(Date.now() + 2 * 86400000));
    const slot = (await core.labSlots(labs[0]!.id, date)).find((s) => s.available)!;
    const b = await core.bookLabTest({ userId: c.userId, labId: labs[0]!.id, testId: t.id, patientName: "P", patientAge: 30, patientGender: "female", mode: "visit", slotDate: date, slotTime: slot.time, paymentMethod: "cod" });
    expect(b.code).toMatch(/^LB/);
    for (let i = 0; i < 5; i++) await core.bookLabTest({ userId: c.userId, labId: labs[0]!.id, testId: t.id, patientName: "P", patientAge: 30, patientGender: "female", mode: "visit", slotDate: date, slotTime: slot.time, paymentMethod: "cod" }).catch(() => null);
    const after = (await core.labSlots(labs[0]!.id, date)).find((s) => s.time === slot.time)!;
    expect(after.available).toBe(false);
  });
  it("books a doctor appointment once per slot", async () => {
    const c = await makeCustomer();
    const docs = await core.searchDoctors({});
    const d = docs[0]!;
    let date = "";
    let time = "";
    for (let i = 1; i < 8 && !time; i++) {
      date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date(Date.now() + i * 86400000));
      time = (await core.doctorSlots(d.id, date)).find((s) => s.available)?.time ?? "";
    }
    const a = await core.bookAppointment({ userId: c.userId, doctorId: d.id, date, time, patientName: "P", patientPhone: "9000000001" });
    expect(a.status).toBe("requested");
    await expect(core.bookAppointment({ userId: c.userId, doctorId: d.id, date, time, patientName: "Q", patientPhone: "9000000002" })).rejects.toThrow();
  });
  it("blog cannot be published without medical review", async () => {
    const { blogPosts } = await import("../../packages/database/src");
    const [r] = await db.insert(blogPosts).values({ slug: `t-${Date.now()}`, title: "T", excerpt: "E", body: "<p>Body text long enough</p>", categoryId: 1, authorName: "A", status: "draft" });
    const admin = { id: 1, role: "admin" as const };
    await expect(core.transitionPost(admin, r.insertId, "published")).rejects.toThrow(/reviewed/);
    await expect(core.transitionPost({ id: 2, role: "support" }, r.insertId, "approved", { name: "x", credentials: "y" })).rejects.toThrow();
    await core.transitionPost(admin, r.insertId, "approved", { name: "Dr Reviewer", credentials: "MBBS" });
    await core.transitionPost(admin, r.insertId, "published");
    const posts = await core.listPosts({ limit: 100 });
    expect(posts.some((p) => p.id === r.insertId)).toBe(true);
  });
});

describe("authorization", () => {
  it("role permissions are enforced by the RBAC map", () => {
    expect(core.can("admin", "payouts.configure")).toBe(true);
    expect(core.can("support", "payouts.configure")).toBe(false);
    expect(core.can("customer", "orders.view_all")).toBe(false);
    expect(core.can("vendor", "vendors.verify")).toBe(false);
  });
  it("a vendor cannot act on another vendor's offer", async () => {
    const c = await makeCustomer();
    const items = (await otcProducts(1)).map((productId) => ({ productId, qty: 1 }));
    const placed = await core.placeOrder({ userId: c.userId, addressId: c.addressId, items, paymentMethod: "cod" });
    const offer = await openVendorOffer(placed.orderId);
    const [other] = (await db.execute(sql`SELECT user_id FROM vendors WHERE id <> ${offer!.vendorId} AND kyc_status = 'approved' LIMIT 1`)) as unknown as [{ user_id: number }[]];
    await expect(core.vendorRespond(other[0]!.user_id, offer!.id, true)).rejects.toThrow(/not found/i);
  });
});
