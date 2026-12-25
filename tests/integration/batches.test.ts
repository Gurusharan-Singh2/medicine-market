import { afterAll, describe, expect, it } from "vitest";
import * as core from "../../packages/core/src";
import { closeDb } from "../../packages/database/src";

afterAll(async () => {
  core.getRedis()?.disconnect();
  await closeDb();
});

/** Lists that load on scroll: the batches together must hold every row exactly once. */
describe("lists loaded in batches", () => {
  for (const sort of ["popular", "price_asc", "price_desc", "name", "discount"] as const) {
    it(`products sorted by ${sort} never repeat or skip`, async () => {
      const items: core.ProductCard[] = [];
      let total = 0;
      for (let page = 1; page < 50; page++) {
        const r = await core.listProducts({ sort, page, pageSize: 20 });
        total = r.total;
        if (!r.items.length) break;
        items.push(...r.items);
      }
      expect(items.length).toBe(total);
      expect(new Set(items.map((p) => p.id)).size).toBe(total);
      if (sort === "discount") {
        const pct = items.map((p) => (p.available ? p.discountPct : -1));
        expect(pct).toEqual([...pct].sort((a, b) => b - a)); // best discount first across all batches
        expect(pct[0]).toBeGreaterThan(0);
      }
    });
  }

  it("discount order uses only the pharmacies that serve the customer", async () => {
    const r = await core.listProducts({ sort: "discount", vendorIds: [1], pageSize: 48 });
    const pct = r.items.map((p) => (p.available ? p.discountPct : -1));
    expect(pct).toEqual([...pct].sort((a, b) => b - a));
    expect((await core.listProducts({ sort: "discount", vendorIds: [] })).items.length).toBeGreaterThan(0);
  });

  it("lab tests, doctors and articles give the same rows in batches as in one go", async () => {
    const point = { lat: 26.85, lng: 80.95 };
    const lists: ((o: { limit?: number; offset?: number }) => Promise<{ id: number }[]>)[] = [
      (o) => core.listLabTests({ packages: false, ...o }),
      (o) => core.searchDoctors({ point, ...o }),
      (o) => core.listPosts(o),
    ];
    for (const list of lists) {
      const all = (await list({})).map((x) => x.id);
      const parts: number[] = [];
      for (let offset = 0; offset < all.length; offset += 7) parts.push(...(await list({ limit: 7, offset })).map((x) => x.id));
      expect(all.length).toBeGreaterThan(7);
      expect(parts).toEqual(all);
    }
  });
});
