import { describe, expect, it } from "vitest";
import { giftName, giftRule, slices, turnTo } from "../../apps/web/src/lib/spin";
import { computeTotals, DEFAULT_SPIN, monthStart, openGifts, pickGift, type GiftLike } from "../../packages/core/src";
import { spinSchema } from "../../packages/validation/src";

const cfg = { deliveryFee: { base: 25, includedKm: 2, perKm: 6, freeAbove: 499, maxFee: 60 }, platformFee: 5, platformFeeGstPct: 18, smallCart: { below: 0, fee: 0 } };
const line = (price: string) => [{ qty: 1, unitPrice: price, mrp: price, gstPct: "12", refill: true }];
const cart = (id: number, value: string, minOrder = "0"): GiftLike => ({ id, kind: "cart", type: "flat", value, maxDiscount: null, minOrder });
const free = (id: number, minOrder = "0"): GiftLike => ({ id, kind: "free_delivery", type: "flat", value: "0", maxDiscount: null, minOrder });

describe("spin the wheel", () => {
  it("picks gifts by their chance", () => {
    const g = DEFAULT_SPIN.gifts;
    expect([0, 0.349, 0.351, 0.649, 0.651, 0.969, 0.971, 0.999999].map((r) => g[pickGift(g, r)]!.id)).toEqual(["free-delivery", "free-delivery", "flat-50", "flat-50", "percent-5", "percent-10", "flat-100", "flat-100"]);
  });

  it("leaves out gifts over their limit or the budget, and shows the real chances of the rest", () => {
    const month = { cost: 9930, counts: new Map([["flat-50", 3]]) };
    const s = { ...DEFAULT_SPIN, gifts: DEFAULT_SPIN.gifts.map((g) => (g.id === "flat-50" ? { ...g, monthlyLimit: 3 } : g)) };
    const open = openGifts(s, month, 60);
    expect(open.map((g) => [g.id, g.chance])).toEqual([["free-delivery", 63.6], ["percent-5", 36.4]]);
    expect(openGifts(s, { cost: 9_999, counts: new Map() }, 60)).toEqual([]);
  });

  it("counts months in Indian time", () => {
    expect(monthStart(new Date("2026-12-31T19:00:00Z")).toISOString()).toBe("2026-12-31T18:30:00.000Z");
    expect(monthStart(new Date("2026-12-31T18:00:00Z")).toISOString()).toBe("2026-11-30T18:30:00.000Z");
  });

  it("uses a gift only when it saves the most, and never adds discounts up", () => {
    const flat = { type: "flat" as const, value: "30", maxDiscount: null, minOrder: "0" };
    expect(computeTotals(line("200"), { cfg, roadKm: 1, coupon: flat, gifts: [cart(1, "20"), cart(2, "50")] })).toMatchObject({ discount: "50.00", discountKind: "gift", giftIds: [2], total: "180.00" });
    expect(computeTotals(line("200"), { cfg, roadKm: 1, coupon: flat, gifts: [cart(1, "30")] })).toMatchObject({ discountKind: "coupon", giftIds: [] });
    expect(computeTotals(line("200"), { cfg, roadKm: 1, refillPct: 30, gifts: [cart(1, "50")] })).toMatchObject({ discountKind: "refill", giftIds: [] });
    expect(computeTotals(line("200"), { cfg, roadKm: 1, gifts: [cart(1, "50", "300")] })).toMatchObject({ discountKind: null, giftIds: [] });
  });

  it("gives free delivery without the surge, and keeps the gift when delivery is free anyway", () => {
    expect(computeTotals(line("200"), { cfg, roadKm: 1, gifts: [free(7)], surge: { fee: 20, avoidAbove: 0 } })).toMatchObject({ deliveryFee: "20.00", deliverySaved: "25.00", giftIds: [7], total: "225.00" });
    expect(computeTotals(line("600"), { cfg, roadKm: 1, gifts: [free(7)] })).toMatchObject({ deliveryFee: "0.00", giftIds: [] });
    expect(computeTotals(line("200"), { cfg, roadKm: 1, gifts: [free(7), cart(8, "50")] })).toMatchObject({ giftIds: [8, 7], total: "155.00" });
  });

  it("stops the wheel on the gift at the pointer", () => {
    for (const n of [4, 5, 8]) for (let i = 0; i < n; i++) for (const off of [-1, 0, 1]) {
      const at = (((-turnTo(i, n, 6, off)) % 360) + 360) % 360; // the place on the wheel that is at the pointer
      expect(Math.floor(((at + 180 / n) % 360) / (360 / n))).toBe(i);
    }
    expect([1, 2, 3, 5].map((n) => slices(Array(n).fill(0)).length)).toEqual([4, 4, 6, 5]);
  });

  it("says what a gift is, and checks the settings", () => {
    expect(DEFAULT_SPIN.gifts.map((g) => `${giftName(g)}: ${giftRule(g)}`)).toEqual(["Free delivery: On any order", "₹50 off: On orders of ₹499 or more", "5% off: Up to ₹50, on any order", "10% off: Up to ₹100, on any order", "₹100 off: On orders of ₹999 or more"]);
    const ok = (gifts: object[]) => spinSchema.safeParse({ ...DEFAULT_SPIN, gifts }).success;
    const [a, ...rest] = DEFAULT_SPIN.gifts;
    expect(ok(DEFAULT_SPIN.gifts)).toBe(true);
    expect(ok(rest)).toBe(false); // not 100%
    expect(ok([{ ...a, kind: "cart", type: "percent", value: 10, maxDiscount: 0 }, ...rest])).toBe(false);
    expect(ok([{ ...a, kind: "cart", type: "flat", value: 100, minOrder: 50 }, ...rest])).toBe(false);
  });
});
