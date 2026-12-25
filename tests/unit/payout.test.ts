import { describe, expect, it } from "vitest";
import { calculatePayout, isPeak, type PayoutRule } from "../../packages/core/src/payout";

const demo: PayoutRule = {
  name: "demo", version: 1, basePay: "20.00", includedKm: "1.00", perKm: "7.00", orderValuePct: "1.00", orderValueCap: null, minPayout: "25.00", maxPayout: null,
  peakMultiplier: "1.00", peakHours: null, weekendBonus: "0.00", weatherBonus: "0.00", waitingFreeMins: 10, waitingPerMin: "0.00", cancellationComp: "0.00", returnComp: "0.00",
};
const weekday = new Date("2026-12-23T08:30:00Z"); // Wednesday 14:00 IST

describe("delivery payout engine", () => {
  it("follows the spec formula: MAX(min, base + distance + order value) + tips", () => {
    // 2 km pickup + 3 km drop = 5 km → 4 chargeable × ₹7 = ₹28; 1% of ₹800 = ₹8; base ₹20 → ₹56
    const r = calculatePayout(demo, { pickupKm: 2, dropKm: 3, orderValue: "800.00", at: weekday, tip: 10 });
    expect(r.earnings).toBe("56.00");
    expect(r.tip).toBe("10.00");
    expect(r.total).toBe("66.00");
  });
  it("applies the minimum guaranteed payout", () => {
    const r = calculatePayout(demo, { pickupKm: 0.3, dropKm: 0.4, orderValue: "100.00", at: weekday });
    expect(r.minimumApplied).toBe(true);
    expect(r.earnings).toBe("25.00");
  });
  it("caps the order value incentive and payout maximum", () => {
    const r = calculatePayout({ ...demo, orderValueCap: "15.00", maxPayout: "60.00" }, { pickupKm: 5, dropKm: 6, orderValue: "5000", at: weekday });
    expect(r.lines.find((l) => l.key === "order_value")?.amount).toBe("15.00");
    expect(r.earnings).toBe("60.00");
    expect(r.maximumApplied).toBe(true);
  });
  it("applies peak multiplier in the business timezone", () => {
    const rule = { ...demo, peakMultiplier: "1.50", peakHours: [{ from: "13:00", to: "15:00" }] };
    expect(isPeak(rule, weekday)).toBe(true); // 14:00 IST
    const r = calculatePayout(rule, { pickupKm: 1, dropKm: 2, orderValue: "0", at: weekday });
    expect(r.earnings).toBe("51.00"); // base 20 + (3 − 1 km) × 7 = 34 → × 1.5
  });
  it("adds waiting pay beyond free minutes and weekend bonus", () => {
    const sat = new Date("2026-12-26T06:30:00Z");
    const r = calculatePayout({ ...demo, waitingPerMin: "1.00", weekendBonus: "5.00" }, { pickupKm: 1, dropKm: 1, orderValue: "0", waitingMins: 16, at: sat });
    expect(r.lines.find((l) => l.key === "waiting")?.amount).toBe("6.00");
    expect(r.lines.find((l) => l.key === "weekend")?.amount).toBe("5.00");
  });
  it("supports distance slabs", () => {
    const r = calculatePayout({ ...demo, distanceSlabs: [{ uptoKm: 3, perKm: 5 }, { uptoKm: 6, perKm: 8 }] }, { pickupKm: 2, dropKm: 3, orderValue: "0", at: weekday });
    // 1→3 km @5 = 10, 3→5 km @8 = 16 → 20 + 26 = 46
    expect(r.earnings).toBe("46.00");
  });
});
