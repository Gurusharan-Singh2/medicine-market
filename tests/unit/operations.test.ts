import { describe, expect, it } from "vitest";
import { computeTotals } from "../../packages/core/src/fees";
import { DEFAULT_OPERATIONS, resolveOperations, type OperationsSettings } from "../../packages/core/src/operations";
import { operationsSchema } from "../../packages/validation/src";

const cfg = { deliveryFee: { base: 25, includedKm: 2, perKm: 6, freeAbove: 499, maxFee: 60 }, platformFee: 5, platformFeeGstPct: 18, smallCart: { below: 99, fee: 25 } };
const bill = (price: string, surge: { fee: number; avoidAbove: number } | null, roadKm = 1) => computeTotals([{ qty: 1, unitPrice: price, mrp: price, gstPct: "12.00" }], { cfg, roadKm, surge });
const now = new Date("2026-12-25T12:00:00Z"); // 5:30 pm in India
const ops = (p: { surge?: Partial<OperationsSettings["surge"]>; orders?: Partial<OperationsSettings["orders"]> }): OperationsSettings => ({ surge: { ...DEFAULT_OPERATIONS.surge, ...p.surge }, orders: { ...DEFAULT_OPERATIONS.orders, ...p.orders } });

describe("surge charge", () => {
  it("is added to the delivery fee and the total, above the normal maximum", () => {
    expect(bill("200.00", { fee: 20, avoidAbove: 499 })).toMatchObject({ deliveryFee: "45.00", surgeFee: "20.00", surgeGap: "299.00", total: "250.00" });
    expect(bill("200.00", { fee: 20, avoidAbove: 499 }, 20).deliveryFee).toBe("80.00");
  });
  it("is dropped at exactly the chosen order value", () => {
    expect(bill("498.99", { fee: 20, avoidAbove: 499 })).toMatchObject({ surgeFee: "20.00", surgeGap: "0.01" });
    expect(bill("499.00", { fee: 20, avoidAbove: 499 })).toMatchObject({ surgeFee: "0.00", surgeGap: "0.00", deliveryFee: "0.00" });
  });
  it("applies to every order when it cannot be avoided, even with free delivery", () => {
    expect(bill("900.00", { fee: 20, avoidAbove: 0 })).toMatchObject({ deliveryFee: "20.00", surgeFee: "20.00", surgeGap: "0.00", total: "925.00" });
  });
  it("changes nothing when off", () => expect(bill("200.00", null)).toMatchObject({ deliveryFee: "25.00", surgeFee: "0.00", total: "230.00" }));
});

describe("live switches", () => {
  it("are off by default", () => expect(resolveOperations(DEFAULT_OPERATIONS, now)).toEqual({ surge: null, paused: null }));
  it("end by themselves at the chosen time", () => {
    const s = ops({ surge: { enabled: true, until: "2026-12-25T13:00:00.000Z" }, orders: { paused: true, resumeAt: "2026-12-25T13:00:00.000Z" } });
    expect(resolveOperations(s, now).surge?.fee).toBe(20);
    expect(resolveOperations(s, now).paused?.text).toMatch(/6:30\s?pm today/i);
    expect(resolveOperations(s, new Date("2026-12-25T13:00:00Z"))).toEqual({ surge: null, paused: null });
  });
  it("use the admin's own message when there is one", () => {
    expect(resolveOperations(ops({ orders: { paused: true, title: "Closed for Diwali" } }), now).paused?.title).toBe("Closed for Diwali");
  });
  it("refuse a zero surge and times in the past", () => {
    expect(operationsSchema.safeParse(ops({ surge: { enabled: true, fee: 0 } })).success).toBe(false);
    expect(operationsSchema.safeParse(ops({ orders: { paused: true, resumeAt: "2020-01-01T00:00:00.000Z" } })).success).toBe(false);
    expect(operationsSchema.safeParse(DEFAULT_OPERATIONS).success).toBe(true);
  });
});
