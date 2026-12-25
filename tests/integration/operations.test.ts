import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import * as core from "../../packages/core/src";
import { closeDb } from "../../packages/database/src";
import { makeCustomer, openVendorOffer, order, otcProducts, partnersOnline } from "./helpers";

const { surge, orders } = core.DEFAULT_OPERATIONS;
const POINT = { lat: 26.852, lng: 80.947, pincode: "226001" };
let items: core.CartLine[];

beforeAll(async () => {
  await partnersOnline();
  items = (await otcProducts(1)).map((productId) => ({ productId, qty: 1 }));
});
afterEach(() => core.setSetting("operations", core.DEFAULT_OPERATIONS));
afterAll(async () => {
  core.getRedis()?.disconnect();
  await closeDb();
});

describe("surge and order stop", () => {
  it("charges the same surge in the cart and on the order", async () => {
    const before = await core.quote(POINT, items);
    await core.setSetting("operations", { surge: { ...surge, enabled: true, fee: 35, avoidAbove: 0 }, orders });
    const during = await core.quote(POINT, items);
    expect(during.totals?.surgeFee).toBe("35.00");
    expect(Number(during.totals!.total) - Number(before.totals!.total)).toBeCloseTo(35, 2);
    const c = await makeCustomer();
    const placed = await core.placeOrder({ ...c, items, paymentMethod: "cod", surgeFee: 35 });
    const o = await order(placed.orderId);
    expect(o.deliveryFee).toBe(during.totals!.deliveryFee);
    expect(o.total).toBe(during.totals!.total);
  });
  it("refuses an order when surge started after the customer saw the total", async () => {
    const c = await makeCustomer();
    await core.setSetting("operations", { surge: { ...surge, enabled: true, fee: 35, avoidAbove: 0 }, orders });
    await expect(core.placeOrder({ ...c, items, paymentMethod: "cod", surgeFee: 0 })).rejects.toMatchObject({ code: "surge_changed" });
  });
  it("lets the order through when surge ended meanwhile, at the lower price", async () => {
    const c = await makeCustomer();
    const placed = await core.placeOrder({ ...c, items, paymentMethod: "cod", surgeFee: 35 });
    expect((await order(placed.orderId)).deliveryFee).toBe((await core.quote(POINT, items)).totals!.deliveryFee);
  });
  it("stops new orders with the message, while orders already placed continue", async () => {
    const c = await makeCustomer();
    const earlier = await core.placeOrder({ ...c, items, paymentMethod: "cod" });
    await core.setSetting("operations", { surge, orders: { ...orders, paused: true, title: "Closed for stock taking" } });
    await expect(core.placeOrder({ ...c, items, paymentMethod: "cod" })).rejects.toThrow(/Closed for stock taking/);
    const q = await core.quote(POINT, items);
    expect(q.paused?.title).toBe("Closed for stock taking");
    expect(q.totals).not.toBeNull();
    const offer = await openVendorOffer(earlier.orderId);
    await core.vendorRespond(offer!.userId, offer!.id, true);
    expect((await order(earlier.orderId)).vendorId).toBe(offer!.vendorId);
  });
});
