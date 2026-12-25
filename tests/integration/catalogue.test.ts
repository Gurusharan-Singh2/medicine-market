import { afterAll, describe, expect, it } from "vitest";
import * as core from "../../packages/core/src";
import { closeDb, db, products } from "../../packages/database/src";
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
});
