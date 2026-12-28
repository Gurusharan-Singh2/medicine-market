import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { and, eq, inArray } from "drizzle-orm";
import * as core from "../../packages/core/src";
import { closeDb, deliveryAssignments, deliveryPartners, notifications, orders, orderStatusHistory, vendorAssignments, vendors } from "../../packages/database/src";
import { db, inventory, makeCustomer, openVendorOffer, order, otcProducts, partnersOnline } from "./helpers";

const saved = { ...core.DEFAULT_SETTINGS.assignment };
const rules = (p: Partial<core.AppSettings["assignment"]>) => core.setSetting("assignment", { ...saved, ...p });
const admin = { id: 1, role: "admin" as const };

beforeEach(async () => {
  // Orders of other tests must not keep the riders busy.
  await db.update(deliveryAssignments).set({ status: "completed" }).where(inArray(deliveryAssignments.status, ["accepted", "offered"]));
  await partnersOnline();
  await rules({});
});
afterEach(() => rules({}));
afterAll(async () => {
  core.getRedis()?.disconnect();
  await closeDb();
});

const offers = (orderId: number) =>
  db.select({ id: deliveryAssignments.id, status: deliveryAssignments.status, why: deliveryAssignments.failureReason, partnerId: deliveryAssignments.partnerId, userId: deliveryPartners.userId }).from(deliveryAssignments).innerJoin(deliveryPartners, eq(deliveryPartners.id, deliveryAssignments.partnerId)).where(eq(deliveryAssignments.orderId, orderId));

async function placed() {
  const c = await makeCustomer();
  const items = (await otcProducts(1)).map((productId) => ({ productId, qty: 1 }));
  return { ...c, items, ...(await core.placeOrder({ userId: c.userId, addressId: c.addressId, items, paymentMethod: "cod" })) };
}
async function acceptedByPharmacy() {
  const o = await placed();
  const offer = await openVendorOffer(o.orderId);
  await core.vendorRespond(offer!.userId, offer!.id, true);
  return o;
}

describe("live fleet", () => {
  it("a rider who signs out leaves the map and gets no more orders; an order in hand stays with the rider", async () => {
    const { orderId } = await acceptedByPharmacy();
    const [a, b] = await offers(orderId);
    const login = (userId: number) => core.createSession({ id: userId, role: "delivery", name: null, phone: null, email: null }, null, null);
    const onMap = async (id: number) => (await core.liveRiders()).some((r) => r.id === id);
    const online = async (id: number) => (await db.select({ on: deliveryPartners.online }).from(deliveryPartners).where(eq(deliveryPartners.id, id)))[0]!.on;
    const out = async (userId: number, token: string) => { await core.destroySession(token); await core.partnerSignedOut(userId); };
    expect(await onMap(a!.partnerId)).toBe(false); // online in the database, but not signed in anywhere
    const phone = await login(a!.userId);
    await login(a!.userId);
    expect(await onMap(a!.partnerId)).toBe(true);
    await out(a!.userId, phone.token); // an old login on a laptop does not keep the rider on the map
    expect([await onMap(a!.partnerId), await online(a!.partnerId)]).toEqual([false, false]);
    const mine = await login(b!.userId);
    await core.partnerRespond(b!.userId, b!.id, true);
    await out(b!.userId, mine.token);
    expect([await onMap(b!.partnerId), await online(b!.partnerId)]).toEqual([false, true]);
    await login(b!.userId);
    expect(await onMap(b!.partnerId)).toBe(false); // back with the first location
    await core.partnerPing(b!.userId, { lat: 27.95, lng: 80.78 });
    expect(await onMap(b!.partnerId)).toBe(true);
  });
});

describe("riders are asked together", () => {
  it("asks all riders nearby; the first to accept gets it, the others see that it is taken", async () => {
    const { orderId } = await acceptedByPharmacy();
    const asked = await offers(orderId);
    expect(asked.length).toBeGreaterThan(1);
    expect(asked.every((a) => a.status === "offered")).toBe(true);
    const [first, second] = asked;
    // Two riders tap Accept at the same moment.
    const r = await Promise.allSettled([core.partnerRespond(first!.userId, first!.id, true), core.partnerRespond(second!.userId, second!.id, true)]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    const lost = r.find((x) => x.status === "rejected") as PromiseRejectedResult;
    expect(lost.reason).toMatchObject({ code: "taken", message: "Already picked by another rider" });
    const after = await offers(orderId);
    expect(after.filter((a) => a.status === "accepted")).toHaveLength(1);
    expect(after.filter((a) => a.status === "cancelled" && a.why === "taken")).toHaveLength(asked.length - 1);
    const loser = after.find((a) => a.status === "cancelled")!;
    expect(await core.partnerMissed(loser.userId)).toMatchObject({ id: loser.id });
    expect(await core.partnerOffer(loser.userId)).toBeNull();
    expect(await core.searchPartner(orderId)).toBeNull(); // nobody is asked again
  });

  it("asks a silent rider again, but not one who said no", async () => {
    const { orderId } = await acceptedByPharmacy();
    const asked = await offers(orderId);
    await core.partnerRespond(asked[0]!.userId, asked[0]!.id, false, "declined");
    await db.update(deliveryAssignments).set({ expiresAt: new Date(Date.now() - 1000) }).where(and(eq(deliveryAssignments.orderId, orderId), eq(deliveryAssignments.status, "offered")));
    await core.expireDeliveryOffer(asked[1]!.id);
    const open = (await offers(orderId)).filter((a) => a.status === "offered");
    expect(open.length).toBeGreaterThanOrEqual(asked.length - 1); // riders not asked so far fill the free place
    expect(open.some((a) => a.partnerId === asked[0]!.partnerId)).toBe(false);
  });

  it("can ask one after the other instead", async () => {
    await rules({ partnerMode: "one" });
    const { orderId } = await acceptedByPharmacy();
    expect(await offers(orderId)).toHaveLength(1);
  });

  it("lets a rider who was asked about two orders accept only one; the other order goes on", async () => {
    const one = await acceptedByPharmacy();
    const two = await acceptedByPharmacy();
    const a = (await offers(one.orderId))[0]!;
    await core.partnerRespond(a.userId, a.id, true);
    const other = await offers(two.orderId);
    expect(other.some((x) => x.partnerId === a.partnerId && x.status === "offered")).toBe(false);
    expect(other.some((x) => x.status === "offered")).toBe(true);
  });

  it("notes once that nobody is free and tells the admins", async () => {
    await db.update(deliveryPartners).set({ online: false });
    const { orderId, code } = await acceptedByPharmacy();
    await core.searchPartner(orderId);
    await core.searchPartner(orderId);
    const notes = await db.select().from(orderStatusHistory).where(and(eq(orderStatusHistory.orderId, orderId), eq(orderStatusHistory.note, "Looking for a delivery partner")));
    expect(notes).toHaveLength(1);
    expect((await db.select().from(notifications).where(eq(notifications.template, "order_needs_help"))).some((n) => n.body.includes(code))).toBe(true);
  });
});

describe("an admin assigns", () => {
  it("another pharmacy: the stock moves with the order", async () => {
    const o = await placed();
    const before = await order(o.orderId);
    const list = await core.assignmentChoices(o.orderId);
    expect(list.pharmacies[0]).toMatchObject({ id: before.vendorId, current: true });
    const to = list.pharmacies.find((v) => !v.current && !v.missing.length)!;
    const [from0, to0] = await Promise.all([inventory(before.vendorId!, o.items[0]!.productId), inventory(to.id, o.items[0]!.productId)]);
    await core.assignVendor(admin, o.orderId, to.id, false);
    expect(await order(o.orderId)).toMatchObject({ vendorId: to.id, status: "awaiting_vendor" });
    expect((await inventory(before.vendorId!, o.items[0]!.productId)).reserved).toBe(from0.reserved - 1);
    expect((await inventory(to.id, o.items[0]!.productId)).reserved).toBe(to0.reserved + 1);
    const open = await db.select().from(vendorAssignments).where(and(eq(vendorAssignments.orderId, o.orderId), eq(vendorAssignments.status, "offered")));
    expect(open.map((x) => x.vendorId)).toEqual([to.id]);
    // The pharmacy that lost it can't accept any more; the new one can.
    await core.vendorRespond((await openVendorOffer(o.orderId))!.userId, open[0]!.id, true);
    expect((await offers(o.orderId)).length).toBeGreaterThan(0);
  });

  it("a pharmacy that has already agreed: riders are asked at once", async () => {
    const o = await placed();
    const { pharmacies } = await core.assignmentChoices(o.orderId);
    await core.assignVendor(admin, o.orderId, pharmacies.find((v) => !v.missing.length && !v.current)!.id, true);
    expect((await order(o.orderId)).status).toBe("vendor_accepted");
    expect((await offers(o.orderId)).some((a) => a.status === "offered")).toBe(true);
  });

  it("a rider, and then another one before the pickup", async () => {
    const o = await placed();
    const [a, b] = await db.select().from(deliveryPartners).where(eq(deliveryPartners.kycStatus, "approved")).limit(2);
    await expect(core.assignPartner(admin, o.orderId, a!.id)).rejects.toThrow(/not accepted/);
    const offer = await openVendorOffer(o.orderId);
    await core.vendorRespond(offer!.userId, offer!.id, true);
    await core.assignPartner(admin, o.orderId, a!.id);
    let list = await offers(o.orderId);
    expect(list.filter((x) => x.status === "accepted").map((x) => x.partnerId)).toEqual([a!.id]);
    expect(list.some((x) => x.status === "offered")).toBe(false);
    await expect(core.assignVendor(admin, o.orderId, 2, false)).rejects.toThrow(/rider is already/);
    await core.assignPartner(admin, o.orderId, b!.id);
    list = await offers(o.orderId);
    expect(list.filter((x) => x.status === "accepted").map((x) => x.partnerId)).toEqual([b!.id]);
    const second = await acceptedByPharmacy();
    await expect(core.assignPartner(admin, second.orderId, b!.id)).rejects.toThrow(/another delivery/);
  });

  it("an order that no pharmacy accepted", async () => {
    await rules({ maxVendorAttempts: 1 });
    const o = await placed();
    const offer = await openVendorOffer(o.orderId);
    const reserved = (await inventory(offer!.vendorId, o.items[0]!.productId)).reserved;
    await core.vendorRespond(offer!.userId, offer!.id, false, "Too busy right now");
    expect(await order(o.orderId)).toMatchObject({ status: "awaiting_vendor", vendorId: null });
    expect((await inventory(offer!.vendorId, o.items[0]!.productId)).reserved).toBe(reserved - 1);
    const { pharmacies } = await core.assignmentChoices(o.orderId);
    await core.assignVendor(admin, o.orderId, pharmacies.find((v) => !v.missing.length)!.id, true);
    expect((await order(o.orderId)).status).toBe("vendor_accepted");
  });

  it("or the order is cancelled when the rules say so, and the stock goes back once", async () => {
    await rules({ noVendor: "cancel", maxVendorAttempts: 1 });
    const [one, two] = [await placed(), await placed()];
    const offer = await openVendorOffer(one.orderId);
    const reserved = (await inventory(offer!.vendorId, one.items[0]!.productId)).reserved;
    await core.vendorRespond(offer!.userId, offer!.id, false, "Too busy right now");
    expect((await order(one.orderId)).status).toBe("cancelled");
    expect((await order(two.orderId)).vendorId).toBe(offer!.vendorId);
    expect((await inventory(offer!.vendorId, one.items[0]!.productId)).reserved).toBe(reserved - 1);
  });
});

describe("no open pharmacy", () => {
  it("offers no total and refuses the order", async () => {
    const c = await makeCustomer();
    const items = (await otcProducts(1)).map((productId) => ({ productId, qty: 1 }));
    const all = await db.select({ id: vendors.id, open24x7: vendors.open24x7, openTime: vendors.openTime, closeTime: vendors.closeTime }).from(vendors);
    const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hour12: false }).format(new Date())) % 24;
    const later = `${String((hour + 2) % 24).padStart(2, "0")}:00`, end = `${String((hour + 3) % 24).padStart(2, "0")}:00`;
    try {
      await db.update(vendors).set({ open24x7: false, openTime: later, closeTime: end });
      await Promise.all([core.invalidate("nearby"), core.invalidate("svc")]);
      const q = await core.quote({ lat: 26.852, lng: 80.947, pincode: "226001" }, items);
      expect(q).toMatchObject({ serviceable: false, totals: null });
      expect(q.reason).toMatch(/closed now. They open at/);
      await expect(core.placeOrder({ userId: c.userId, addressId: c.addressId, items, paymentMethod: "cod" })).rejects.toMatchObject({ code: "not_serviceable" });
    } finally {
      for (const v of all) await db.update(vendors).set({ open24x7: v.open24x7, openTime: v.openTime, closeTime: v.closeTime }).where(eq(vendors.id, v.id));
      await Promise.all([core.invalidate("nearby"), core.invalidate("svc")]);
    }
    expect((await db.select().from(orders).where(eq(orders.userId, c.userId))).length).toBe(0);
  });
});
