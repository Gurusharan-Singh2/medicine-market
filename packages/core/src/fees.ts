/** Customer-facing charges. Independent from delivery partner earnings (payout.ts). */
import { fromPaise, includedGst, pct, toPaise, type Paise } from "./money";

export interface DeliveryFeeConfig {
  base: number; // ₹ for the first includedKm
  includedKm: number;
  perKm: number; // ₹ per km after includedKm
  freeAbove: number; // order value (₹) for free delivery; 0 = never free
  maxFee: number;
  /** "slabs": a fixed charge per distance, for example up to 3 km ₹25, up to 6 km ₹40. Left out: base + per km. */
  mode?: "per_km" | "slabs";
  /** Farther than the last one: its charge. */
  slabs?: { upToKm: number; fee: number }[];
  /** Whole rupees only: ₹58.48 becomes ₹58. */
  round?: boolean;
}

export interface CheckoutConfig {
  deliveryFee: DeliveryFeeConfig;
  platformFee: number; // ₹ per order
  platformFeeGstPct: number;
  /** Small orders are allowed but pay a small cart charge (₹fee) when the items total is below ₹below. */
  smallCart: { below: number; fee: number };
  /** @deprecated orders are no longer blocked below a minimum; kept so older saved settings still parse. */
  minOrderValue?: number;
}

export function deliveryFee(cfg: DeliveryFeeConfig, roadKm: number, itemsTotal: Paise): Paise {
  if (cfg.freeAbove > 0 && itemsTotal >= cfg.freeAbove * 100) return 0;
  let fee: Paise;
  if (cfg.mode === "slabs" && cfg.slabs?.length) {
    const slabs = [...cfg.slabs].sort((a, b) => a.upToKm - b.upToKm);
    fee = Math.round((slabs.find((s) => roadKm <= s.upToKm) ?? slabs.at(-1)!).fee * 100);
  } else {
    const extra = Math.max(0, roadKm - cfg.includedKm);
    fee = Math.min(Math.round(cfg.base * 100) + Math.round(extra * cfg.perKm * 100), Math.round(cfg.maxFee * 100));
  }
  return cfg.round ? Math.round(fee / 100) * 100 : fee;
}

export interface PricedLine {
  qty: number;
  unitPrice: string;
  mrp: string;
  gstPct: string;
  /** The customer's refill discount applies to this line. */
  refill?: boolean;
}

export interface CouponLike {
  type: "percent" | "flat";
  value: string;
  maxDiscount: string | null;
  minOrder: string;
}

/** A spin gift that applies by itself (spin.ts). */
export interface GiftLike extends CouponLike {
  id: number;
  kind: "cart" | "free_delivery";
}

export function couponDiscount(c: CouponLike, itemsTotal: Paise): { discount: Paise; error?: string } {
  if (itemsTotal < toPaise(c.minOrder)) return { discount: 0, error: `Minimum order value is ₹${Number(c.minOrder)}` };
  let d = c.type === "percent" ? pct(itemsTotal, c.value) : toPaise(c.value);
  if (c.maxDiscount) d = Math.min(d, toPaise(c.maxDiscount));
  return { discount: Math.min(d, itemsTotal) };
}

export interface Totals {
  smallCartFee: string;
  /** ₹ more needed to avoid the small cart charge (0 when none applies) */
  smallCartGap: string;
  itemsTotal: string;
  mrpTotal: string;
  savings: string;
  /** The best one of the coupon, the refill discount and the spin gift; they do not add up. */
  discount: string;
  discountKind: "coupon" | "refill" | "gift" | null;
  /** Spin gifts used for this total: at most one discount and one free delivery. */
  giftIds: number[];
  /** What the customer pays for delivery, surge included. */
  deliveryFee: string;
  /** What delivery would have cost, when it is free because of the order value or a spin gift ("0.00" otherwise). */
  deliverySaved: string;
  /** The part of deliveryFee that is surge ("0.00" when none applies). */
  surgeFee: string;
  /** ₹ more needed to avoid the surge (0 when none applies or it cannot be avoided) */
  surgeGap: string;
  platformFee: string;
  taxIncluded: string;
  tip: string;
  donation: string;
  total: string;
}

export function computeTotals(lines: PricedLine[], opts: { cfg: CheckoutConfig; roadKm: number; coupon?: CouponLike | null; tip?: number; donation?: number; surge?: { fee: number; avoidAbove: number } | null; refillPct?: number; gifts?: GiftLike[] }): Totals & { couponError?: string } {
  let items = 0, mrp = 0, gst = 0, refillItems = 0;
  for (const l of lines) {
    const lineTotal = toPaise(l.unitPrice) * l.qty;
    items += lineTotal;
    if (l.refill) refillItems += lineTotal;
    mrp += toPaise(l.mrp) * l.qty;
    gst += includedGst(lineTotal, l.gstPct);
  }
  const c = opts.coupon ? couponDiscount(opts.coupon, items) : { discount: 0 };
  const refill = pct(refillItems, opts.refillPct ?? 0);
  const giftIds: number[] = [];
  // A gift is used only when it saves more than the rest, so it is never wasted.
  let gift = { id: 0, discount: Math.max(c.discount, refill) };
  for (const g of opts.gifts ?? []) {
    const d = g.kind === "cart" ? couponDiscount(g, items).discount : 0;
    if (d > gift.discount) gift = { id: g.id, discount: d };
  }
  if (gift.id) giftIds.push(gift.id);
  const discount = gift.discount;
  const avoid = opts.surge?.avoidAbove ?? 0;
  const surge = opts.surge && !(avoid > 0 && items >= avoid * 100) ? Math.round(opts.surge.fee * 100) : 0;
  const fee = deliveryFee(opts.cfg.deliveryFee, opts.roadKm, items);
  const freeGift = fee > 0 ? opts.gifts?.find((g) => g.kind === "free_delivery" && items >= toPaise(g.minOrder)) : undefined;
  if (freeGift) giftIds.push(freeGift.id);
  const del = (freeGift ? 0 : fee) + surge;
  const freeDelivery = opts.cfg.deliveryFee.freeAbove > 0 && items >= opts.cfg.deliveryFee.freeAbove * 100;
  const deliverySaved = freeDelivery ? deliveryFee({ ...opts.cfg.deliveryFee, freeAbove: 0 }, opts.roadKm, items) : freeGift ? fee : 0;
  const plat = Math.round(opts.cfg.platformFee * 100);
  gst += includedGst(plat, opts.cfg.platformFeeGstPct);
  const sc = opts.cfg.smallCart ?? { below: 0, fee: 0 };
  const small = sc.below > 0 && items < sc.below * 100 ? Math.round(sc.fee * 100) : 0;
  gst += includedGst(small, opts.cfg.platformFeeGstPct);
  const tip = Math.round((opts.tip ?? 0) * 100);
  const donation = Math.round((opts.donation ?? 0) * 100);
  const total = items - discount + del + plat + small + tip + donation;
  return {
    itemsTotal: fromPaise(items),
    mrpTotal: fromPaise(mrp),
    savings: fromPaise(mrp - items + discount),
    discount: fromPaise(discount),
    discountKind: !discount ? null : gift.id ? "gift" : refill > c.discount ? "refill" : "coupon",
    giftIds,
    deliveryFee: fromPaise(del),
    deliverySaved: fromPaise(deliverySaved),
    surgeFee: fromPaise(surge),
    surgeGap: fromPaise(surge && avoid > 0 ? avoid * 100 - items : 0),
    platformFee: fromPaise(plat),
    taxIncluded: fromPaise(gst),
    smallCartFee: fromPaise(small),
    smallCartGap: fromPaise(small ? sc.below * 100 - items : 0),
    tip: fromPaise(tip),
    donation: fromPaise(donation),
    total: fromPaise(total),
    couponError: "error" in c ? c.error : undefined,
  };
}
