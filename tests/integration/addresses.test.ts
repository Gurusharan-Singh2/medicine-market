import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import * as core from "../../packages/core/src";
import { addresses, closeDb, users, vendors } from "../../packages/database/src";
import { db, makeCustomer, order, otcProducts } from "./helpers";

afterAll(async () => {
  core.getRedis()?.disconnect();
  await closeDb();
});

const mine = (userId: number) => db.select().from(addresses).where(eq(addresses.userId, userId));
async function newCustomer(name: string | null = "Asha") {
  const phone = `97${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
  const [u] = await db.insert(users).values({ role: "customer", name, phone });
  return { userId: u.insertId, phone };
}

describe("picked places in the address book", () => {
  it("keeps a place in a served PIN code, without a house number, as the default when it is the first", async () => {
    const { userId, phone } = await newCustomer();
    expect((await core.savePickedPlace(userId, { lat: 26.86, lng: 80.95, label: "Sugar Mill", pincode: "226001" })).added).toBe(true);
    const [a] = await mine(userId);
    expect(a).toMatchObject({ line1: "", line2: "Sugar Mill", pincode: "226001", city: "Lucknow", recipientName: "Asha", phone, isDefault: true, label: "Home" });
    expect(core.addressComplete(a!)).toBe(false);
  });

  it("does not keep places outside our PIN codes", async () => {
    const { userId } = await newCustomer(null);
    expect((await core.savePickedPlace(userId, { lat: 26.86, lng: 80.95, label: "X", pincode: "226003" })).added).toBe(false);
    expect((await core.savePickedPlace(userId, { lat: 28.6, lng: 77.2, label: "X", pincode: "110001" })).added).toBe(false);
    expect((await core.savePickedPlace(userId, { lat: 28.6, lng: 77.2, label: "X" })).added).toBe(false);
    expect(await mine(userId)).toHaveLength(0);
  });

  it("replaces the unfinished place instead of filling the list, and leaves finished addresses alone", async () => {
    const c = await makeCustomer();
    await core.savePickedPlace(c.userId, { lat: 26.86, lng: 80.95, label: "First", pincode: "226001" });
    await core.savePickedPlace(c.userId, { lat: 26.87, lng: 80.96, label: "Second", pincode: "226001" });
    const list = await mine(c.userId);
    expect(list).toHaveLength(2);
    expect(list.find((a) => a.id === c.addressId)).toMatchObject({ line1: "Test street", pincode: "226001" });
    expect(list.find((a) => a.id !== c.addressId)).toMatchObject({ line2: "Second", isDefault: false });
  });

  it("adds nothing for a saved address, or for just the PIN code of one", async () => {
    const c = await makeCustomer();
    const pin = (await core.pincodeInfo("226001"))!;
    expect((await core.savePickedPlace(c.userId, { lat: 26.85205, lng: 80.94705, label: "Home - Test street", pincode: "226001" })).added).toBe(false);
    expect((await core.savePickedPlace(c.userId, { lat: pin.lat, lng: pin.lng, label: "Hazratganj, Lucknow", pincode: "226001" })).added).toBe(false);
    expect(await mine(c.userId)).toHaveLength(1);
  });

  it("refuses an order to an address without a house number", async () => {
    const { userId } = await newCustomer();
    await core.savePickedPlace(userId, { lat: 26.852, lng: 80.947, label: "Somewhere", pincode: "226001" });
    const [a] = await mine(userId);
    const [productId] = await otcProducts(1);
    await expect(core.placeOrder({ userId, addressId: a!.id, items: [{ productId: productId!, qty: 1 }], paymentMethod: "cod" })).rejects.toThrow(/house number/);
  });
});

describe("selecting and deleting", () => {
  it("finds the saved address where the customer stands, only within reach and only their own", async () => {
    const c = await makeCustomer();
    const other = await newCustomer();
    const at = { lat: 26.8531, lng: 80.947 }; // about 120 m away
    expect((await core.savedAddressNear(c.userId, at, 0.2))?.id).toBe(c.addressId);
    expect(await core.savedAddressNear(c.userId, at, 0.05)).toBeNull();
    expect(await core.savedAddressNear(other.userId, at, 0.2)).toBeNull();
  });

  it("deletes an address that was used in an order, and the order keeps its copy", async () => {
    const c = await makeCustomer();
    const [productId] = await otcProducts(1);
    const placed = await core.placeOrder({ userId: c.userId, addressId: c.addressId, items: [{ productId: productId!, qty: 1 }], paymentMethod: "cod" });
    const other = await newCustomer();
    await core.deleteAddress(other.userId, c.addressId);
    expect(await mine(c.userId)).toHaveLength(1); // not theirs
    await core.deleteAddress(c.userId, c.addressId);
    expect(await mine(c.userId)).toHaveLength(0);
    const o = await order(placed.orderId);
    expect(o.addressId).toBeNull();
    expect(o.addressSnapshot).toMatchObject({ line1: "Test street", pincode: "226001" });
  });
});

describe("the map pin", () => {
  it("asks for the pin when it is still on the centre of a PIN code, or far away", async () => {
    const pins = await core.servedPins();
    const pin = pins.find((p) => p.pincode === "226001")!;
    const at = (lat: number, lng: number, more = {}) => core.addressTodo({ line1: "12", recipientName: "A", phone: "9", pincode: "226001", lat, lng, ...more }, pins);
    expect(at(pin.lat, pin.lng)).toBe("pin");
    const other = pins.find((p) => p.pincode !== "226001")!;
    expect(at(other.lat, other.lng)).toBe("pin"); // the PIN code was changed later
    expect(at(pin.lat + 0.2, pin.lng)).toBe("pin");
    expect(at(pin.lat + 0.001, pin.lng)).toBeNull();
    expect(at(pin.lat, pin.lng, { line1: "" })).toBe("house");
    expect(at(pin.lat, pin.lng, { phone: "" })).toBe("contact");
  });

  it("refuses an order to such an address", async () => {
    const pin = (await core.pincodeInfo("226001"))!;
    const c = await makeCustomer(pin.lat, pin.lng);
    const [productId] = await otcProducts(1);
    await expect(core.placeOrder({ userId: c.userId, addressId: c.addressId, items: [{ productId: productId!, qty: 1 }], paymentMethod: "cod" })).rejects.toMatchObject({ code: "pin_needed" });
  });
});

describe("a served PIN code is served as a whole", () => {
  it("reaches places farther than the radius when the pharmacy covers the PIN code centre", async () => {
    const pin = (await core.pincodeInfo("226010"))!;
    const all = await db.select({ id: vendors.id, lat: vendors.lat, lng: vendors.lng }).from(vendors);
    const near = await core.nearbyRetailVendors(pin, 6);
    expect(near.length).toBeGreaterThan(0);
    const v = all.find((x) => x.id === near[0]!.id)!;
    const north = (km: number) => ({ lat: Number(v.lat) + km / 111.2, lng: Number(v.lng) });
    const ids = async (p: { lat: number; lng: number; pincode?: string }) => (await core.nearbyRetailVendors(p, 6)).map((x) => x.id);
    expect(await ids(north(8))).not.toContain(v.id); // no PIN code known: the radius counts
    expect(await ids({ ...north(8), pincode: "226010" })).toContain(v.id);
    expect(await ids({ ...north(8), pincode: "226003" })).not.toContain(v.id); // PIN code switched off
    expect(await ids({ ...north(13), pincode: "226010" })).not.toContain(v.id); // too far to be true
    const s = await core.checkServiceability({ ...north(8), pincode: "226010" });
    expect(s.serviceable).toBe(true);
    expect(s.etaMins!).toBeGreaterThan(30);
  });
});
