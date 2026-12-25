import { afterAll, describe, expect, it } from "vitest";
import * as core from "../../packages/core/src";
import { closeDb } from "../../packages/database/src";

afterAll(async () => {
  core.getRedis()?.disconnect();
  await closeDb();
});

describe("PIN code serviceability", () => {
  it("lists active PIN codes and reports inactive ones", async () => {
    expect((await core.pincodeInfo("226001"))?.active).toBe(true);
    expect((await core.pincodeInfo("226003"))?.active).toBe(false); // seeded inactive (Chowk)
    expect(await core.pincodeInfo("110001")).toBeNull();
    const all = await core.listServicePincodes();
    expect(all.length).toBeGreaterThanOrEqual(6);
    expect(all.every((p) => p.active)).toBe(true);
  });

  it("blocks locations outside active PIN codes", async () => {
    const off = await core.checkServiceability({ lat: 26.8686, lng: 80.9107, pincode: "226003" });
    expect(off.serviceable).toBe(false);
    expect(off.code).toBe("pincode");
    const unknown = await core.checkServiceability({ lat: 26.852, lng: 80.947, pincode: "999999" });
    expect(unknown.code).toBe("pincode");
    const far = await core.checkServiceability({ lat: 26.4499, lng: 80.3319 }); // Kanpur, no PIN code given
    expect(far.code).toBe("pincode");
  });

  it("resolves the nearest PIN code when none is given", async () => {
    const r = await core.resolvePincode({ lat: 26.857, lng: 81.006 });
    expect(r.pincode).toBe("226010");
    expect(r.active).toBe(true);
  });

  it("quote refuses an address in an inactive PIN code", async () => {
    const q = await core.quote({ lat: 26.852, lng: 80.947, pincode: "226003" }, [{ productId: 1, qty: 1 }]);
    expect(q.serviceable).toBe(false);
    expect(q.totals).toBeNull();
    expect(q.reason).toContain("226003");
  });
});
