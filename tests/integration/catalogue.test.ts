import { afterAll, describe, expect, it } from "vitest";
import * as core from "../../packages/core/src";
import { categories, closeDb, db, products } from "../../packages/database/src";
import { eq } from "drizzle-orm";

afterAll(async () => {
  core.getRedis()?.disconnect();
  await closeDb();
});

describe("category tree & cross-selling", () => {
  it("has Sexual Wellness as a top-level category with sub-categories and products", async () => {
    const t = await core.categoryTree();
    const sw = t.top.find((c) => c.slug === "sexual-wellness");
    expect(sw).toBeTruthy();
    expect(t.childrenOf(sw!.id).map((c) => c.slug)).toContain("condoms");
    const list = await core.listProducts({ category: "sexual-wellness" });
    expect(list.total).toBeGreaterThanOrEqual(10); // parent includes sub-category products
  });
  it("hides categories without products from customers, but keeps their page and a parent whose sub-category has products", async () => {
    const [root] = await db.insert(categories).values({ slug: "t-parent", name: "T parent", icon: "pill", color: "#ffffff" }).$returningId();
    await db.insert(categories).values([{ slug: "t-child", name: "T child", icon: "pill", color: "#ffffff", parentId: root!.id }, { slug: "t-empty", name: "T empty", icon: "pill", color: "#ffffff", parentId: root!.id }]);
    const slugs = async () => { await core.invalidate("categories"); return (await core.shopCategories()).map((c) => c.slug); };
    expect(await slugs()).not.toContain("t-parent");
    const [child] = await db.select().from(categories).where(eq(categories.slug, "t-child"));
    const [p] = await db.select().from(products).where(eq(products.active, true)).limit(1);
    await db.update(products).set({ categoryId: child!.id }).where(eq(products.id, p!.id));
    expect(await slugs()).toEqual(expect.arrayContaining(["t-parent", "t-child"]));
    const tree = await core.categoryTree();
    expect(tree.childrenOf(root!.id).map((c) => c.slug)).toEqual(["t-child"]);
    expect(tree.all.map((c) => c.slug)).toContain("t-empty");
    await db.update(products).set({ categoryId: p!.categoryId }).where(eq(products.id, p!.id));
  });
  it("builds similar / bought-together / complementary rows without the product itself", async () => {
    const [p] = await db.select().from(products).where(eq(products.slug, "aurevia-paracetamol-500-mg-1")).limit(1);
    const rows = await core.crossSell({ id: p!.id, categoryId: p!.categoryId, brandId: p!.brandId });
    const keys = rows.map((r) => r.key);
    expect(keys).toContain("similar");
    expect(keys).toContain("together");
    const all = rows.flatMap((r) => r.items.map((i) => i.id));
    expect(all).not.toContain(p!.id);
    expect(new Set(all).size).toBe(all.length); // no duplicates across rows
  });
  it("counts for every brand of a category exactly what the list shows, and filters by several brands", async () => {
    for (const category of [undefined, "sexual-wellness"]) {
      const brands = await core.shopBrands(category);
      expect(brands.length).toBeGreaterThan(1);
      for (const b of brands) expect((await core.listProducts({ category, brands: [b.slug] })).total).toBe(b.count);
      const two = brands.slice(0, 2);
      expect((await core.listProducts({ category, brands: two.map((b) => b.slug) })).total).toBe(two[0]!.count + two[1]!.count);
    }
    expect(await core.shopBrands("no-such-category")).toEqual([]);
  });
});
