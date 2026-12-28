import { describe, expect, it } from "vitest";
import { fromPaise, includedGst, toPaise } from "../../packages/core/src/money";
import { boundingBox, deliveryTime, haversineKm, pointInPolygon } from "../../packages/core/src/geo";
import { computeTotals, couponDiscount, deliveryFee } from "../../packages/core/src/fees";
import { base32Encode, decrypt, encrypt, hashPassword, totp, verifyPassword, verifyTotp } from "../../packages/core/src/crypto";

describe("money", () => {
  it("converts exactly without float drift", () => {
    expect(toPaise("10.10") + toPaise("0.20")).toBe(1030);
    expect(fromPaise(toPaise("199.99") * 3)).toBe("599.97");
    expect(toPaise(0.1 + 0.2)).toBe(30);
  });
  it("computes GST included in a gross price", () => {
    expect(includedGst(11200, 12)).toBe(1200);
  });
});

describe("geo", () => {
  it("gives a time range only when just the PIN code is known", () => {
    const centre = { lat: 27.883, lng: 80.9439 };
    expect(deliveryTime(centre, centre, 10, 2, 6)).toEqual({ etaMins: 17, etaMaxMins: 40 });
    expect(deliveryTime({ lat: 27.9, lng: 80.9 }, centre, 10, 23, 6)).toEqual({ etaMins: 38 });
    expect(deliveryTime(centre, null, 10, 2, 6)).toEqual({ etaMins: 17 });
    // Already at the edge: no range that ends before it starts.
    expect(deliveryTime(centre, centre, 10, 30, 6)).toEqual({ etaMins: 45 });
  });
  it("haversine Hazratganj → Gomti Nagar ≈ 6 km", () => {
    const km = haversineKm({ lat: 26.8505, lng: 80.9466 }, { lat: 26.8559, lng: 81.0076 });
    expect(km).toBeGreaterThan(5.5);
    expect(km).toBeLessThan(6.6);
  });
  it("bounding box contains points within radius", () => {
    const bb = boundingBox({ lat: 26.85, lng: 80.95 }, 6);
    expect(bb.maxLat - bb.minLat).toBeCloseTo(0.1085, 3);
  });
  it("point in polygon", () => {
    const sq: [number, number][] = [[80, 26], [81, 26], [81, 27], [80, 27]];
    expect(pointInPolygon({ lat: 26.5, lng: 80.5 }, sq)).toBe(true);
    expect(pointInPolygon({ lat: 28, lng: 80.5 }, sq)).toBe(false);
  });
});

describe("customer charges (separate from partner payout)", () => {
  const cfg = { deliveryFee: { base: 25, includedKm: 2, perKm: 6, freeAbove: 499, maxFee: 60 }, platformFee: 5, platformFeeGstPct: 18, smallCart: { below: 99, fee: 25 } };
  it("charges base + per km and caps", () => {
    expect(deliveryFee(cfg.deliveryFee, 4, 20000)).toBe(3700);
    expect(deliveryFee(cfg.deliveryFee, 20, 20000)).toBe(6000);
    expect(deliveryFee(cfg.deliveryFee, 4, 50000)).toBe(0);
  });
  it("charges by distance or in whole rupees when the admin says so", () => {
    const base = { base: 25, includedKm: 2, perKm: 6, freeAbove: 499, maxFee: 60 };
    const slabs = { ...base, mode: "slabs" as const, slabs: [{ upToKm: 6, fee: 40 }, { upToKm: 3, fee: 25 }] };
    expect([1, 3, 3.1, 6, 15].map((km) => deliveryFee(slabs, km, 20000))).toEqual([2500, 2500, 4000, 4000, 4000]);
    expect(deliveryFee(slabs, 5, 50000)).toBe(0);
    expect(deliveryFee({ ...slabs, slabs: [] }, 4, 20000)).toBe(3700);
    expect(deliveryFee(base, 7.58, 20000)).toBe(5848);
    expect(deliveryFee({ ...base, round: true }, 7.58, 20000)).toBe(5800);
  });
  it("applies coupon rules", () => {
    expect(couponDiscount({ type: "percent", value: "10", maxDiscount: "100", minOrder: "199" }, 300000).discount).toBe(10000);
    expect(couponDiscount({ type: "flat", value: "50", maxDiscount: null, minOrder: "299" }, 20000).error).toBeTruthy();
  });
  it("totals add up", () => {
    const t = computeTotals([{ qty: 2, unitPrice: "100.00", mrp: "120.00", gstPct: "12.00" }], { cfg, roadKm: 3, tip: 10 });
    expect(t.total).toBe("246.00"); // 200 + 31 delivery + 5 platform + 10 tip
    expect(t.smallCartFee).toBe("0.00");
  });
  it("adds a small cart charge below the threshold instead of blocking", () => {
    const t = computeTotals([{ qty: 1, unitPrice: "60.00", mrp: "70.00", gstPct: "12.00" }], { cfg, roadKm: 1, donation: 1 });
    expect(t.smallCartFee).toBe("25.00");
    expect(t.smallCartGap).toBe("39.00");
    expect(t.donation).toBe("1.00");
    expect(t.total).toBe("116.00"); // 60 + 25 delivery + 5 platform + 25 small cart + 1 donation
  });
});

describe("security primitives", () => {
  it("hashes and verifies passwords", () => {
    const h = hashPassword("S3cret!pass");
    expect(verifyPassword("S3cret!pass", h)).toBe(true);
    expect(verifyPassword("wrong", h)).toBe(false);
  });
  it("encrypts sensitive fields (AES-GCM)", () => {
    const c = encrypt("50100123456|HDFC0000001");
    expect(c).not.toContain("50100");
    expect(decrypt(c)).toBe("50100123456|HDFC0000001");
  });
  it("TOTP matches RFC 6238 test vector", () => {
    const secret = base32Encode(Buffer.from("12345678901234567890"));
    expect(totp(secret, 59_000, 30, 8)).toBe("94287082");
    expect(verifyTotp(secret, totp(secret))).toBe(true);
  });
});
