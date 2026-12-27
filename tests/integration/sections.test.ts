import { eq, ne, sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { availability, cartLines, getOrCreateCart, mergeGuestCart, getProductBySlug, inShop, invalidate, listProducts, nearbyRetailVendors, setCartQty, shopCategories } from "../../packages/core/src";
import { categories, closeDb, db, products, SECTION, sections, vendorInventory, vendors } from "../../packages/database/src";
import { makeCustomer } from "./helpers";

afterAll(() => closeDb());

describe("shop sections", () => {
  it("has medicine open and grocery prepared", async () => {
    expect(await db.select({ id: sections.id, slug: sections.slug, active: sections.active }).from(sections).orderBy(sections.id)).toEqual([
      { id: SECTION.medicine, slug: "medicine", active: true },
      { id: SECTION.grocery, slug: "grocery", active: false },
    ]);
  });
  it("puts every item, category and store into medicine", async () => {
    for (const t of [products, categories, vendors]) {
      const [n] = await db.select({ all: sql<number>`COUNT(*)`, other: sql<number>`COALESCE(SUM(${ne(t.sectionId, SECTION.medicine)}), 0)` }).from(t);
      expect(Number(n!.all)).toBeGreaterThan(0);
      expect(Number(n!.other)).toBe(0);
    }
  });
  it("takes an item of another section, and never loses a section that is in use", async () => {
    const [p] = await db.select({ id: products.id }).from(products).limit(1);
    await db.update(products).set({ sectionId: SECTION.grocery }).where(eq(products.id, p!.id));
    try {
      await expect(db.delete(sections).where(eq(sections.id, SECTION.grocery))).rejects.toThrow();
      await expect(db.update(products).set({ sectionId: 999 }).where(eq(products.id, p!.id))).rejects.toThrow();
    } finally {
      await db.update(products).set({ sectionId: SECTION.medicine }).where(eq(products.id, p!.id));
    }
  });
  it("keeps items of other sections out of the shop", async () => {
    const [p] = await db.select({ id: products.id, slug: products.slug, name: products.name }).from(products).where(inShop).limit(1);
    const { userId } = await makeCustomer();
    const { cartId } = await getOrCreateCart(userId, null);
    const found = async () => {
      await invalidate("");
      return (await listProducts({ q: p!.name, page: 1, pageSize: 48 })).items.some((x) => x.id === p!.id);
    };
    expect(await getProductBySlug(p!.slug)).toBeTruthy();
    expect(await found()).toBe(true);
    await db.update(products).set({ sectionId: SECTION.grocery }).where(eq(products.id, p!.id));
    try {
      expect(await getProductBySlug(p!.slug)).toBeFalsy();
      expect(await found()).toBe(false);
      await expect(setCartQty(cartId, p!.id, 1)).rejects.toThrow();
    } finally {
      await db.update(products).set({ sectionId: SECTION.medicine }).where(eq(products.id, p!.id));
    }
  });
  it("shows no category of another section", async () => {
    const [c] = await db.insert(categories).values({ sectionId: SECTION.grocery, name: "Fruit", slug: "test-fruit", icon: "pill", color: "#ffffff" });
    try {
      await invalidate("");
      expect((await shopCategories()).some((x) => x.slug === "test-fruit")).toBe(false);
    } finally {
      await db.delete(categories).where(eq(categories.id, c.insertId));
    }
  });
  it("sends medicine orders to pharmacies only", async () => {
    const [v] = await db.select().from(vendors).where(eq(vendors.kycStatus, "approved")).limit(1);
    const at = { lat: Number(v!.lat), lng: Number(v!.lng) };
    const near = async () => {
      await invalidate("");
      return (await nearbyRetailVendors(at, 10)).some((x) => x.id === v!.id);
    };
    expect(await near()).toBe(true);
    await db.update(vendors).set({ sectionId: SECTION.grocery }).where(eq(vendors.id, v!.id));
    try {
      expect(await near()).toBe(false);
    } finally {
      await db.update(vendors).set({ sectionId: SECTION.medicine }).where(eq(vendors.id, v!.id));
    }
  });
  it("takes prices from the shop's own stores only", async () => {
    const [p] = await db.select({ id: products.id }).from(products).innerJoin(vendorInventory, eq(vendorInventory.productId, products.id)).where(inShop).limit(1);
    const stocked = async () => (await availability([p!.id])).has(p!.id);
    expect(await stocked()).toBe(true);
    await db.update(vendors).set({ sectionId: SECTION.grocery });
    try {
      expect(await stocked()).toBe(false);
    } finally {
      await db.update(vendors).set({ sectionId: SECTION.medicine });
    }
  });
  it("lets a guest log in when an item in the cart is no longer sold", async () => {
    const [a, b] = await db.select({ id: products.id }).from(products).where(inShop).limit(2);
    const { userId } = await makeCustomer();
    const guest = await getOrCreateCart(null, null);
    await setCartQty(guest.cartId, a!.id, 1);
    await setCartQty(guest.cartId, b!.id, 2);
    await db.update(products).set({ sectionId: SECTION.grocery }).where(eq(products.id, a!.id));
    try {
      await mergeGuestCart(userId, guest.guestToken);
      expect(await cartLines((await getOrCreateCart(userId, null)).cartId)).toEqual([{ productId: b!.id, qty: 2 }]);
    } finally {
      await db.update(products).set({ sectionId: SECTION.medicine }).where(eq(products.id, a!.id));
    }
  });
});
