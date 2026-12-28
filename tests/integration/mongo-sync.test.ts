import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as core from "../../packages/core/src";
import { closeDb } from "../../packages/database/src";
import { otcProducts } from "./helpers";

/** The search copy lives in MongoDB. This stands in for it and writes down what it is told. */
const g = globalThis as unknown as { __medicalMongoPromise?: Promise<unknown> };
const written: { _id: number; name: string; bestPrice: number | null }[] = [];
const deleted: unknown[] = [];
let down = false;
beforeAll(() => {
  process.env.MONGODB_URI = "mongodb://stand-in";
  g.__medicalMongoPromise = Promise.resolve({
    collection: () => ({
      bulkWrite: async (ops: { replaceOne: { replacement: (typeof written)[number] } }[]) => {
        if (down) throw new Error("no connection");
        written.push(...ops.map((o) => o.replaceOne.replacement));
      },
      deleteMany: async (f: unknown) => { deleted.push(f); return { deletedCount: 0 }; },
    }),
  });
});
afterAll(async () => {
  delete process.env.MONGODB_URI;
  g.__medicalMongoPromise = undefined;
  await closeDb();
});

describe("search copy after an edit", () => {
  it("writes only the edited products and never removes others", async () => {
    const ids = await otcProducts(2);
    expect(await core.productsChanged(ids)).toBe(true);
    expect(written.map((d) => d._id).sort()).toEqual([...ids].sort());
    expect(written.every((d) => d.name && d.bestPrice !== null)).toBe(true);
    expect(deleted).toEqual([{ _id: { $in: [] } }]);
  });
  it("tells when the copy could not be reached", async () => {
    down = true;
    expect(await core.productsChanged(await otcProducts(1))).toBe(false);
  });
});
