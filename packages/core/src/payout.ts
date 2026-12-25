/**
 * Delivery partner payout rules engine (pure functions — no DB access, easy to test and simulate).
 *
 * earnings = clamp(max(minPayout, (base + distance + orderValue + waiting + slabBonus + weekend + weather + other) × peakMultiplier), maxPayout) + tips
 *
 * The rule used is snapshotted onto the delivery assignment at offer time, so later rule changes never alter
 * the earnings of deliveries that were already assigned. Customer delivery fees are calculated separately (fees.ts).
 */
import { fromPaise, toPaise, type Paise } from "./money";

export interface PayoutRule {
  id?: number;
  name: string;
  version: number;
  basePay: string;
  includedKm: string;
  perKm: string;
  distanceSlabs?: { uptoKm: number; perKm: number }[] | null;
  orderValuePct: string;
  orderValueCap?: string | null;
  orderValueSlabs?: { minValue: number; bonus: number }[] | null;
  minPayout: string;
  maxPayout?: string | null;
  peakMultiplier: string;
  peakHours?: { from: string; to: string }[] | null;
  weekendBonus: string;
  weatherBonus: string;
  waitingFreeMins: number;
  waitingPerMin: string;
  cancellationComp: string;
  returnComp: string;
}

export interface PayoutInput {
  pickupKm: number;
  dropKm: number;
  orderValue: string | number;
  waitingMins?: number;
  at?: Date;
  /** Hours/minutes are evaluated in this IANA timezone (business timezone). */
  timeZone?: string;
  badWeather?: boolean;
  otherIncentives?: number;
  tip?: string | number;
}

export interface PayoutLine {
  key: string;
  label: string;
  amount: string;
}

export interface PayoutBreakdown {
  ruleName: string;
  ruleVersion: number;
  totalKm: number;
  chargeableKm: number;
  lines: PayoutLine[];
  subtotal: string;
  peakApplied: boolean;
  multiplier: number;
  minimumApplied: boolean;
  maximumApplied: boolean;
  earnings: string;
  tip: string;
  total: string;
}

function localHM(at: Date, timeZone: string): { hm: string; weekday: number } {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", weekday: "short", hour12: false }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return { hm: `${get("hour").replace("24", "00")}:${get("minute")}`, weekday: days.indexOf(get("weekday")) };
}

export function isPeak(rule: Pick<PayoutRule, "peakHours">, at: Date, timeZone = "Asia/Kolkata"): boolean {
  if (!rule.peakHours?.length) return false;
  const { hm } = localHM(at, timeZone);
  return rule.peakHours.some((w) => (w.from <= w.to ? hm >= w.from && hm < w.to : hm >= w.from || hm < w.to));
}

function distancePay(rule: PayoutRule, chargeableKm: number, totalKm: number): Paise {
  if (chargeableKm <= 0) return 0;
  if (rule.distanceSlabs?.length) {
    // Slabs apply to the total trip distance beyond the included km, slab by slab.
    const slabs = [...rule.distanceSlabs].sort((a, b) => a.uptoKm - b.uptoKm);
    let pay = 0;
    let from = Number(rule.includedKm);
    for (const s of slabs) {
      if (totalKm <= from) break;
      const upto = Math.min(totalKm, s.uptoKm);
      if (upto > from) pay += (upto - from) * toPaise(s.perKm);
      from = Math.max(from, s.uptoKm);
    }
    if (totalKm > from) pay += (totalKm - from) * toPaise(rule.perKm);
    return Math.round(pay);
  }
  return Math.round(chargeableKm * toPaise(rule.perKm));
}

export function calculatePayout(rule: PayoutRule, input: PayoutInput): PayoutBreakdown {
  const at = input.at ?? new Date();
  const tz = input.timeZone ?? "Asia/Kolkata";
  const totalKm = Math.round((input.pickupKm + input.dropKm) * 100) / 100;
  const chargeableKm = Math.max(0, Math.round((totalKm - Number(rule.includedKm)) * 100) / 100);
  const orderValue = toPaise(input.orderValue);
  const lines: PayoutLine[] = [];
  const add = (key: string, label: string, p: Paise) => {
    if (p !== 0 || key === "base") lines.push({ key, label, amount: fromPaise(p) });
    return p;
  };

  let sum = 0;
  sum += add("base", "Base pay", toPaise(rule.basePay));
  sum += add("distance", `Distance pay (${chargeableKm} km beyond ${Number(rule.includedKm)} km)`, distancePay(rule, chargeableKm, totalKm));

  let ov = Math.round((orderValue * Number(rule.orderValuePct)) / 100);
  if (rule.orderValueCap) ov = Math.min(ov, toPaise(rule.orderValueCap));
  sum += add("order_value", `Order value incentive (${Number(rule.orderValuePct)}%)`, ov);

  if (rule.orderValueSlabs?.length) {
    const slab = [...rule.orderValueSlabs].sort((a, b) => b.minValue - a.minValue).find((s) => orderValue >= s.minValue * 100);
    if (slab) sum += add("order_value_slab", `Order value slab bonus (≥ ₹${slab.minValue})`, toPaise(slab.bonus));
  }

  const waitingMins = Math.max(0, (input.waitingMins ?? 0) - rule.waitingFreeMins);
  sum += add("waiting", `Waiting (${waitingMins} min beyond ${rule.waitingFreeMins} free)`, waitingMins * toPaise(rule.waitingPerMin));

  const { weekday } = localHM(at, tz);
  if (weekday === 0 || weekday === 6) sum += add("weekend", "Weekend incentive", toPaise(rule.weekendBonus));
  if (input.badWeather) sum += add("weather", "Weather incentive", toPaise(rule.weatherBonus));
  if (input.otherIncentives) sum += add("other", "Other incentives", toPaise(input.otherIncentives));

  const peak = isPeak(rule, at, tz);
  const multiplier = peak ? Number(rule.peakMultiplier) : 1;
  let earnings = Math.round(sum * multiplier);
  if (peak && multiplier !== 1) lines.push({ key: "surge", label: `Peak-hour surge (×${multiplier})`, amount: fromPaise(earnings - sum) });

  const min = toPaise(rule.minPayout);
  const minimumApplied = earnings < min;
  if (minimumApplied) {
    lines.push({ key: "minimum_topup", label: "Minimum guarantee top-up", amount: fromPaise(min - earnings) });
    earnings = min;
  }
  let maximumApplied = false;
  if (rule.maxPayout && earnings > toPaise(rule.maxPayout)) {
    maximumApplied = true;
    lines.push({ key: "maximum_cap", label: "Maximum payout cap", amount: fromPaise(toPaise(rule.maxPayout) - earnings) });
    earnings = toPaise(rule.maxPayout);
  }
  const tip = toPaise(input.tip ?? 0);
  return {
    ruleName: rule.name,
    ruleVersion: rule.version,
    totalKm,
    chargeableKm,
    lines,
    subtotal: fromPaise(sum),
    peakApplied: peak,
    multiplier,
    minimumApplied,
    maximumApplied,
    earnings: fromPaise(earnings),
    tip: fromPaise(tip),
    total: fromPaise(earnings + tip),
  };
}

export function snapshotRule(rule: PayoutRule & Record<string, unknown>): PayoutRule {
  const keys: (keyof PayoutRule)[] = [
    "id", "name", "version", "basePay", "includedKm", "perKm", "distanceSlabs", "orderValuePct", "orderValueCap", "orderValueSlabs",
    "minPayout", "maxPayout", "peakMultiplier", "peakHours", "weekendBonus", "weatherBonus", "waitingFreeMins", "waitingPerMin",
    "cancellationComp", "returnComp",
  ];
  const out: Record<string, unknown> = {};
  for (const k of keys) out[k] = rule[k] ?? null;
  return out as unknown as PayoutRule;
}
