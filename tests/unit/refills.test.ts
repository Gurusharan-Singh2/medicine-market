import { describe, expect, it } from "vitest";
import * as core from "../../packages/core/src";

const buy = (day: string, qty = 1) => ({ day, qty });

describe("when a regular item finishes", () => {
  it("uses the time between orders", () => {
    expect(core.estimateRefill([buy("2026-11-01"), buy("2026-12-01")])).toMatchObject({ cycleDays: 30, finishOn: "2026-12-31", regular: true });
  });
  it("lasts longer after a bigger order", () => {
    expect(core.estimateRefill([buy("2026-11-01", 2), buy("2026-12-01", 4)])).toMatchObject({ cycleDays: 60, finishOn: "2027-01-30", lastQty: 4 });
  });
  it("does not take two orders within a few days, or on one day, for regular use", () => {
    expect(core.estimateRefill([buy("2026-12-01"), buy("2026-12-02")])).toMatchObject({ regular: false, cycleDays: 30 });
    expect(core.estimateRefill([buy("2026-12-01"), buy("2026-12-01")])).toMatchObject({ regular: false, lastQty: 2 });
  });
  it("prefers the customer's own number of days, and stays within limits", () => {
    expect(core.estimateRefill([buy("2026-11-01"), buy("2026-12-01")], 15)?.finishOn).toBe("2026-12-16");
    expect(core.estimateRefill([buy("2026-01-01"), buy("2026-12-01", 5)])?.cycleDays).toBe(core.MAX_CYCLE);
    expect(core.estimateRefill([])).toBeNull();
  });
});

describe("reminder stages", () => {
  const cfg = { daysBefore: 5, lastDaysBefore: 1 };
  const e = { finishOn: "2026-12-31" };
  const none = { remindedFor: null, remindedStage: 0 };
  it("reminds twice at most", () => {
    expect(core.reminderStage(e, "2026-12-20", none, cfg)).toBe(0);
    expect(core.reminderStage(e, "2026-12-26", none, cfg)).toBe(1);
    expect(core.reminderStage(e, "2026-12-28", { remindedFor: e.finishOn, remindedStage: 1 }, cfg)).toBe(0);
    expect(core.reminderStage(e, "2026-12-30", { remindedFor: e.finishOn, remindedStage: 1 }, cfg)).toBe(2);
    expect(core.reminderStage(e, "2026-12-31", { remindedFor: e.finishOn, remindedStage: 2 }, cfg)).toBe(0);
  });
  it("starts again after a new order and leaves customers alone who stopped", () => {
    expect(core.reminderStage(e, "2026-12-27", { remindedFor: "2026-12-01", remindedStage: 2 }, cfg)).toBe(1);
    expect(core.reminderStage(e, "2027-01-20", none, cfg)).toBe(0);
  });
});

describe("refill discount", () => {
  const cfg = core.DEFAULT_SETTINGS.checkout;
  const lines = [{ qty: 1, unitPrice: "200.00", mrp: "250.00", gstPct: "12", refill: true }, { qty: 1, unitPrice: "300.00", mrp: "300.00", gstPct: "12" }];
  const coupon = (value: string) => ({ type: "flat" as const, value, maxDiscount: null, minOrder: "0" });
  it("counts only the items with a reminder", () => {
    expect(core.computeTotals(lines, { cfg, roadKm: 1, refillPct: 10 })).toMatchObject({ discount: "20.00", discountKind: "refill" });
  });
  it("gives the better one of coupon and refill discount, never both", () => {
    expect(core.computeTotals(lines, { cfg, roadKm: 1, refillPct: 10, coupon: coupon("50") })).toMatchObject({ discount: "50.00", discountKind: "coupon" });
    expect(core.computeTotals(lines, { cfg, roadKm: 1, refillPct: 10, coupon: coupon("5") })).toMatchObject({ discount: "20.00", discountKind: "refill" });
    expect(core.computeTotals(lines, { cfg, roadKm: 1 })).toMatchObject({ discount: "0.00", discountKind: null });
  });
});

describe("push addresses", () => {
  it("accepts the browsers' push services and nothing else", () => {
    for (const ok of ["https://fcm.googleapis.com/fcm/send/abc", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://web.push.apple.com/x"]) expect(core.isPushEndpoint(ok)).toBe(true);
    for (const bad of ["http://fcm.googleapis.com/x", "https://localhost/x", "https://169.254.169.254/latest", "https://fcm.googleapis.com.evil.test/x", "https://evilpush.apple.com.test/x", "https://fcm.googleapis.com:8080/x", "nonsense"]) expect(core.isPushEndpoint(bad)).toBe(false);
  });
});
