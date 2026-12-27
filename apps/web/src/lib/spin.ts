import { inr } from "./utils";

/** Any spin gift: from the settings, on the wheel, or won. */
export interface GiftText {
  kind: "coupon" | "cart" | "free_delivery";
  type: "percent" | "flat";
  value: string | number;
  maxDiscount: string | number | null;
  minOrder: string | number;
}

/** The two lines on the wheel. */
export const giftLines = (g: GiftText): [string, string] => (g.kind === "free_delivery" ? ["FREE", "DELIVERY"] : [g.type === "flat" ? inr(Number(g.value)) : `${Number(g.value)}%`, "OFF"]);

export const giftName = (g: GiftText) => (g.kind === "free_delivery" ? "Free delivery" : `${giftLines(g)[0]} off`);

/** What the gift needs, in words. */
export function giftRule(g: GiftText) {
  const min = Number(g.minOrder) > 0 ? `on orders of ${inr(Number(g.minOrder))} or more` : "on any order";
  return g.kind !== "free_delivery" && g.type === "percent" ? `Up to ${inr(Number(g.maxDiscount))}, ${min}` : min[0]!.toUpperCase() + min.slice(1);
}

export const giftDay = (d: string | Date) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: "Asia/Kolkata" });

/** Gifts to draw: with only one kind left it is repeated, so that there is still a wheel. */
export function slices<G>(gifts: G[]): G[] {
  return gifts.length === 0 || gifts.length > 3 ? gifts : gifts.length === 1 ? [...gifts, ...gifts, ...gifts, ...gifts] : [...gifts, ...gifts];
}

/** Turn (degrees) that brings slice `index` to the pointer on the left, after `rounds` full rounds. `off` from -1 to 1 moves it inside the slice. */
export const turnTo = (index: number, count: number, rounds: number, off = 0) => rounds * 360 - (index * 360) / count + (off * 0.32 * 360) / count;
