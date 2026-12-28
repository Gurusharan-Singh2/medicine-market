/**
 * Order lifecycle: quote → place (stock reservation) → prescription review → vendor offer/accept/reassign →
 * delivery partner offer/accept → pickup OTP → delivery OTP → earnings + ledger. All state changes that can
 * race (stock, offers, acceptance) run inside transactions with row locks or conditional updates.
 */
import {
  addresses,
  categories,
  coupons,
  spinGifts,
  db,
  deliveryAssignments,
  deliveryEarnings,
  deliveryPartnerLocations,
  deliveryPartners,
  doctorConsults,
  inventoryAdjustments,
  inventoryBatches,
  orderItems,
  orders,
  orderStatusHistory,
  payments,
  payoutRules,
  prescriptionReviews,
  prescriptions,
  products,
  vendorAssignments,
  vendorInventory,
  vendors,
  sessions,
  users,
  type OrderStatus,
  SHOP_SECTION,
} from "@medical/database";
import { and, asc, desc, eq, gt, exists, inArray, isNull, like, lte, ne, notInArray, or, sql } from "drizzle-orm";
import { audit, type Actor } from "./audit";
import { humanCode } from "./codes";
import { numericCode } from "./crypto";
import { AppError, badRequest, conflict, forbidden, notFound } from "./errors";
import { computeTotals, couponDiscount, type CouponLike, type Totals } from "./fees";
import { activeGifts, autoGifts, giftOffers, withoutTable, type ActiveGift, type GiftOffer } from "./spin";
import { deliveryTime, haversineKm, roadProvider, type LatLng } from "./geo";
import { postLedger } from "./ledger";
import { fromPaise, pct, toPaise } from "./money";
import { notify, type TemplateKey } from "./notifications";
import { calculatePayout, snapshotRule, type PayoutBreakdown, type PayoutRule } from "./payout";
import { scheduleTimeout } from "./queues";
import { cached, publish } from "./redis";
import { isOpenNow, nearbyRetailVendors, resolveArea, type NearbyVendor } from "./serviceability";
import { addressComplete, assertPinPlaced } from "./addresses";
import { pincodeReason, resolvePincode } from "./pincodes";
import { currentOperations, type OrdersPaused, type Surge } from "./operations";
import { refillDiscount } from "./refills";
import { getSetting } from "./settings";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Exec = Tx | typeof db;

export interface CartLine {
  productId: number;
  qty: number;
}

const affected = (r: unknown) => (Array.isArray(r) ? (r[0] as { affectedRows?: number })?.affectedRows ?? 0 : (r as { affectedRows?: number })?.affectedRows ?? 0);

/* ------------------------------------------------------------------ ranking */

export interface RankedVendor extends NearbyVendor {
  score: number;
  lines: { productId: number; price: string; qty: number }[];
  itemsTotal: number; // paise
}

/** Vendors that can fulfil the WHOLE cart (single-vendor fulfilment), ranked by weighted score. */
export async function rankVendors(point: LatLng & { pincode?: string | null }, items: CartLine[], opts: { exclude?: number[]; exec?: Exec } = {}): Promise<RankedVendor[]> {
  const area = await resolveArea(point);
  if (!area) return [];
  const svc = await getSetting("service");
  const asg = await getSetting("assignment");
  const candidates = (await nearbyRetailVendors(point, area.maxRadiusKm)).filter((v) => isOpenNow(v, new Date(), svc.timeZone) && !(opts.exclude ?? []).includes(v.id));
  if (!candidates.length || !items.length) return [];
  const exec = opts.exec ?? db;
  const inv = await exec
    .select({ vendorId: vendorInventory.vendorId, productId: vendorInventory.productId, price: vendorInventory.price, sellable: sql<number>`(${vendorInventory.stock} - ${vendorInventory.reserved})` })
    .from(vendorInventory)
    .where(
      and(
        inArray(
          vendorInventory.vendorId,
          candidates.map((c) => c.id),
        ),
        inArray(
          vendorInventory.productId,
          items.map((i) => i.productId),
        ),
        eq(vendorInventory.active, true),
        sql`EXISTS (SELECT 1 FROM ${inventoryBatches} b WHERE b.inventory_id = ${vendorInventory.id} AND b.expiry > CURRENT_DATE AND b.qty > 0)`,
      ),
    );
  const byVendor = new Map<number, Map<number, { price: string; sellable: number }>>();
  for (const r of inv) {
    if (!byVendor.has(r.vendorId)) byVendor.set(r.vendorId, new Map());
    byVendor.get(r.vendorId)!.set(r.productId, { price: r.price, sellable: Number(r.sellable) });
  }
  const eligible: RankedVendor[] = [];
  for (const v of candidates) {
    const m = byVendor.get(v.id);
    if (!m) continue;
    const lines: RankedVendor["lines"] = [];
    let ok = true;
    let total = 0;
    for (const it of items) {
      const e = m.get(it.productId);
      if (!e || e.sellable < it.qty) {
        ok = false;
        break;
      }
      lines.push({ productId: it.productId, price: e.price, qty: it.qty });
      total += toPaise(e.price) * it.qty;
    }
    if (ok) eligible.push({ ...v, score: 0, lines, itemsTotal: total });
  }
  if (!eligible.length) return [];
  const w = asg.weights;
  const maxKm = Math.max(...eligible.map((e) => e.straightKm), 0.1);
  const minT = Math.min(...eligible.map((e) => e.itemsTotal));
  const maxT = Math.max(...eligible.map((e) => e.itemsTotal));
  const maxPrep = Math.max(...eligible.map((e) => e.avgPrepMins), 1);
  for (const e of eligible) {
    const distanceScore = 1 - e.straightKm / maxKm;
    const priceScore = maxT === minT ? 1 : 1 - (e.itemsTotal - minT) / (maxT - minT);
    const prepScore = 1 - e.avgPrepMins / maxPrep;
    const ratingScore = (e.rating / 5) * 0.7 + (e.acceptanceRate / 100) * 0.3;
    e.score = Math.round((w.distance * distanceScore + w.price * priceScore + w.prep * prepScore + w.rating * ratingScore) * 1000) / 1000;
  }
  return eligible.sort((a, b) => b.score - a.score || a.straightKm - b.straightKm);
}

/* ------------------------------------------------------------------ quote */

export interface QuoteLine {
  productId: number;
  slug: string;
  name: string;
  packSize: string;
  imageUrl: string | null;
  qty: number;
  mrp: string;
  unitPrice: string | null;
  rxRequired: boolean;
  available: boolean;
}

/** A coupon as shown to the customer, worked out for the cart they have. */
export interface CouponOffer {
  code: string;
  description: string;
  type: "percent" | "flat";
  value: string;
  maxDiscount: string | null;
  minOrder: string;
  validTo: Date | null;
  /** ₹ off this cart ("0.00" when the cart is too small for it). */
  discount: string;
  /** ₹ of items still to add before the coupon can be used ("0.00" when it can). */
  gap: string;
}

export interface Quote {
  serviceable: boolean;
  reason?: string;
  lines: QuoteLine[];
  totals: Totals | null;
  rxRequired: boolean;
  couponError?: string;
  /** Coupons that can be used now, best discount for this cart first. */
  coupons?: CouponOffer[];
  /** Spin gifts that apply by themselves. */
  gifts?: GiftOffer[];
  /** Set when the discount is the customer's refill discount. */
  refillPct?: number;
  vendorPreview?: { distanceKm: number; etaMins: number; etaMaxMins?: number };
  /** Donation offered in the cart (null when switched off by the admin). */
  donationOffer?: { title: string; description: string; amount: string } | null;
  codAllowed: boolean;
  /** Why cash on delivery can't be chosen for this order. */
  codReason?: string;
  unavailable: number[];
  /** Set while the shop has stopped taking orders; the cart stays usable but cannot be ordered. */
  paused?: OrdersPaused | null;
  surge?: Surge | null;
}

async function loadProducts(ids: number[]) {
  if (!ids.length) return [];
  return db
    .select({ id: products.id, slug: products.slug, name: products.name, packSize: products.packSize, imageUrl: products.imageUrl, mrp: products.mrp, gstPct: products.gstPct, rxRequired: products.rxRequired, restricted: products.restricted, schedule: products.schedule, active: products.active, categoryId: products.categoryId })
    .from(products)
    .where(and(inArray(products.id, ids), eq(products.sectionId, SHOP_SECTION)));
}

/** The coupon of a code: one for everybody, or a spin gift of this customer. */
async function loadCoupon(code: string | null | undefined, gifts: ActiveGift[]): Promise<(CouponLike & { id: number; code: string; gift?: boolean }) | null> {
  if (!code) return null;
  const gift = gifts.find((g) => g.kind === "coupon" && g.code === code.toUpperCase().trim());
  if (gift) return { ...gift, gift: true };
  const [c] = await db
    .select()
    .from(coupons)
    .where(and(eq(coupons.code, code.toUpperCase().trim()), eq(coupons.active, true), or(isNull(coupons.validTo), gt(coupons.validTo, new Date()))))
    .limit(1);
  if (!c || (c.usageLimit !== null && c.used >= c.usageLimit)) return null;
  return { id: c.id, code: c.code, type: c.type, value: c.value, maxDiscount: c.maxDiscount, minOrder: c.minOrder };
}

/** Active coupons that have not expired or run out, with what each takes off a cart of `itemsTotal` paise. */
async function couponOffers(itemsTotal: number, gifts: ActiveGift[]): Promise<CouponOffer[]> {
  const rows = await cached("coupons:open", 30, () =>
    db
      .select({ code: coupons.code, description: coupons.description, type: coupons.type, value: coupons.value, maxDiscount: coupons.maxDiscount, minOrder: coupons.minOrder, validTo: coupons.validTo })
      .from(coupons)
      .where(and(eq(coupons.active, true), or(isNull(coupons.validTo), gt(coupons.validTo, new Date())), or(isNull(coupons.usageLimit), sql`${coupons.used} < ${coupons.usageLimit}`)))
      .limit(30),
  );
  const mine = gifts.filter((g) => g.kind === "coupon").map((g) => ({ code: g.code, description: "Your gift from the wheel. It works once.", type: g.type, value: g.value, maxDiscount: g.maxDiscount, minOrder: g.minOrder, validTo: g.expiresAt }));
  return [...mine, ...rows]
    .map((c) => ({ ...c, off: couponDiscount(c, itemsTotal).discount, missing: Math.max(0, toPaise(c.minOrder) - itemsTotal) }))
    .sort((a, b) => b.off - a.off || a.missing - b.missing)
    .map(({ off, missing, ...c }) => ({ ...c, discount: fromPaise(off), gap: fromPaise(missing) }));
}

/** Donation amount (₹) for this order: the admin-configured amount when the customer opts in and donations are on. */
async function donationAmount(donate?: boolean) {
  if (!donate) return 0;
  const d = await getSetting("donation");
  return d.enabled ? Math.min(d.maxAmount, Math.max(0, d.amount)) : 0;
}

/** Prices a cart, with the live surge charge and order stop. */
export async function quote(...args: Parameters<typeof priceCart>): Promise<Quote> {
  const [q, ops] = await Promise.all([priceCart(...args), currentOperations()]);
  return { ...q, paused: ops.paused, surge: ops.surge };
}

async function priceCart(point: (LatLng & { pincode?: string | null }) | null, items: CartLine[], opts: { couponCode?: string | null; tip?: number; donate?: boolean; userId?: number | null; laterGiftIds?: number[] } = {}): Promise<Quote> {
  const prods = await loadProducts(items.map((i) => i.productId));
  const pmap = new Map(prods.map((p) => [p.id, p]));
  const valid = items.filter((i) => {
    const p = pmap.get(i.productId);
    return p && p.active && !p.restricted && i.qty > 0;
  });
  const rxRequired = valid.some((i) => pmap.get(i.productId)!.rxRequired);
  const cod = await getSetting("cod");
  const baseLines = (price: (id: number) => string | null): QuoteLine[] =>
    valid.map((i) => {
      const p = pmap.get(i.productId)!;
      const up = price(i.productId);
      return { productId: p.id, slug: p.slug, name: p.name, packSize: p.packSize, imageUrl: p.imageUrl, qty: i.qty, mrp: p.mrp, unitPrice: up, rxRequired: p.rxRequired, available: up !== null };
    });
  if (!point) return { serviceable: false, reason: "Select a delivery location", lines: baseLines(() => null), totals: null, rxRequired, codAllowed: false, unavailable: [] };
  // Delivery only to active serviceable PIN codes.
  const pc = await resolvePincode(point);
  if (!pc.active) return { serviceable: false, reason: pincodeReason(pc.pincode), lines: baseLines(() => null), totals: null, rxRequired, codAllowed: false, unavailable: [] };

  const ranked = await rankVendors(point, valid);
  if (!ranked.length) {
    // Show per-item availability across nearby vendors to help the customer adjust the cart.
    const area = await resolveArea(point);
    const all = area ? await nearbyRetailVendors(point, area.maxRadiusKm) : [];
    const { timeZone } = await getSetting("service");
    const near = all.filter((v) => isOpenNow(v, new Date(), timeZone));
    const unavailable: number[] = [];
    const priceMap = new Map<number, string>();
    if (near.length) {
      const rows = await db
        .select({ productId: vendorInventory.productId, price: sql<string>`MIN(${vendorInventory.price})`, mx: sql<number>`MAX(${vendorInventory.stock} - ${vendorInventory.reserved})` })
        .from(vendorInventory)
        .where(
          and(
            inArray(
              vendorInventory.vendorId,
              near.map((n) => n.id),
            ),
            inArray(
              vendorInventory.productId,
              valid.map((v) => v.productId),
            ),
          ),
        )
        .groupBy(vendorInventory.productId);
      for (const r of rows) if (Number(r.mx) > 0) priceMap.set(r.productId, String(r.price));
    }
    for (const v of valid) if (!priceMap.has(v.productId)) unavailable.push(v.productId);
    return {
      serviceable: near.length > 0,
      reason: near.length ? (unavailable.length ? "Some items are unavailable nearby" : "No single pharmacy nearby has all items. Try reducing quantities.") : all.length ? `Pharmacies near you are closed now. They open at ${clock(all.map((v) => v.openTime).sort()[0]!)}.` : "No partner pharmacy delivers to this location yet",
      lines: baseLines((id) => priceMap.get(id) ?? null),
      totals: null,
      rxRequired,
      codAllowed: false,
      unavailable,
    };
  }
  const best = ranked[0]!;
  const priceOf = new Map(best.lines.map((l) => [l.productId, l.price]));
  const lines = baseLines((id) => priceOf.get(id) ?? null);
  const route = await roadProvider().route({ lat: best.lat, lng: best.lng }, point);
  const cfg = await getSetting("checkout");
  const donation = await getSetting("donation");
  const won = await activeGifts(opts.userId);
  const auto = autoGifts(won);
  const later = opts.laterGiftIds ?? [];
  const [coupon, refill] = await Promise.all([loadCoupon(opts.couponCode, won), refillDiscount(opts.userId)]);
  const totals = computeTotals(
    lines.map((l) => ({ qty: l.qty, unitPrice: l.unitPrice!, mrp: l.mrp, gstPct: pmap.get(l.productId)!.gstPct, refill: refill?.productIds.has(l.productId) })),
    { cfg, roadKm: route.km, coupon, refillPct: refill?.pct, gifts: auto.filter((g) => !later.includes(g.id)), tip: opts.tip, donation: await donationAmount(opts.donate), surge: (await currentOperations()).surge },
  );
  const couponError = opts.couponCode && !coupon ? "Invalid or expired coupon" : totals.couponError;
  return {
    serviceable: true,
    lines,
    totals,
    donationOffer: donation.enabled ? { title: donation.title, description: donation.description, amount: Math.min(donation.maxAmount, Math.max(0, donation.amount)).toFixed(2) } : null,
    rxRequired,
    couponError,
    coupons: await couponOffers(toPaise(totals.itemsTotal), won),
    gifts: giftOffers(auto, toPaise(totals.itemsTotal), totals.giftIds, later),
    refillPct: totals.discountKind === "refill" ? refill!.pct : undefined,
    vendorPreview: { distanceKm: route.km, ...deliveryTime(point, pc.info, best.avgPrepMins, route.minutes, Math.min((await resolveArea(point))?.maxRadiusKm ?? best.radiusKm, best.radiusKm)) },
    codAllowed: cod.enabled && Number(totals.total) <= cod.maxOrderValue,
    codReason: !cod.enabled ? "Not available right now" : Number(totals.total) > cod.maxOrderValue ? `Only for orders up to ₹${cod.maxOrderValue.toLocaleString("en-IN")}` : undefined,
    unavailable: [],
  };
}

/** "09:00:00" → "9:00 am" */
const clock = (hms: string) => { const [hh = 0, mm = 0] = hms.split(":").map(Number); return `${hh % 12 || 12}:${String(mm).padStart(2, "0")} ${hh < 12 ? "am" : "pm"}`; };

/* ------------------------------------------------------------------ history helper */

async function setStatus(exec: Exec, orderId: number, status: OrderStatus, note?: string, actorId?: number | null, updateOrder = true) {
  if (updateOrder) await exec.update(orders).set({ status }).where(eq(orders.id, orderId));
  await exec.insert(orderStatusHistory).values({ orderId, status, note: note ?? null, actorId: actorId ?? null });
}

async function broadcastOrder(orderId: number) {
  const [o] = await db.select({ id: orders.id, code: orders.code, status: orders.status, userId: orders.userId, vendorId: orders.vendorId }).from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!o) return;
  const rooms = [`order:${o.id}`, `user:${o.userId}`, "admin"];
  if (o.vendorId) rooms.push(`vendor:${o.vendorId}`);
  await publish(rooms, "order_updated", { orderId: o.id, code: o.code, status: o.status });
}

/* ------------------------------------------------------------------ reservation */

async function reserve(tx: Tx, vendorId: number, lines: CartLine[]): Promise<boolean> {
  for (const l of lines) {
    const r = await tx
      .update(vendorInventory)
      .set({ reserved: sql`${vendorInventory.reserved} + ${l.qty}` })
      .where(and(eq(vendorInventory.vendorId, vendorId), eq(vendorInventory.productId, l.productId), sql`${vendorInventory.stock} - ${vendorInventory.reserved} >= ${l.qty}`));
    if (affected(r) !== 1) return false;
  }
  return true;
}

async function release(tx: Exec, vendorId: number, orderId: number) {
  const its = await tx.select({ productId: orderItems.productId, qty: orderItems.qty }).from(orderItems).where(eq(orderItems.orderId, orderId));
  for (const l of its)
    await tx
      .update(vendorInventory)
      .set({ reserved: sql`GREATEST(${vendorInventory.reserved} - ${l.qty}, 0)` })
      .where(and(eq(vendorInventory.vendorId, vendorId), eq(vendorInventory.productId, l.productId)));
}

async function commissionFor(vendorId: number, lines: { productId: number; total: number }[]): Promise<number> {
  const [v] = await db.select({ pct: vendors.commissionPct }).from(vendors).where(eq(vendors.id, vendorId)).limit(1);
  const comm = await getSetting("commission");
  const cats = await db
    .select({ id: products.id, pct: categories.commissionPct })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .where(
      inArray(
        products.id,
        lines.map((l) => l.productId),
      ),
    );
  const cmap = new Map(cats.map((c) => [c.id, c.pct]));
  return lines.reduce((s, l) => s + pct(l.total, v?.pct ?? cmap.get(l.productId) ?? comm.defaultPct), 0);
}

/* ------------------------------------------------------------------ place order */

export interface PlaceOrderInput {
  userId: number;
  addressId: number;
  items: CartLine[];
  paymentMethod: "upi" | "card" | "netbanking" | "cod";
  couponCode?: string | null;
  prescriptionId?: number | null;
  /** No prescription: a doctor calls this number and writes one (core/consults.ts). */
  consultPhone?: string | null;
  tip?: number;
  donate?: boolean;
  /** What the delivery partner should know, in words. */
  instructions?: string;
  /** Surge charge (₹) the customer was shown. If a higher one applies by now, the order is refused so they can see the new total. */
  surgeFee?: number;
  /** Spin gifts in the total the customer was shown. Left out: the best ones are used. */
  giftIds?: number[];
}

export async function placeOrder(input: PlaceOrderInput) {
  const ops = await currentOperations();
  if (ops.paused) throw new AppError(422, "orders_paused", `${ops.paused.title}. ${ops.paused.text}`);
  if (!input.items.length) throw badRequest("Your cart is empty");
  const [addr] = await db
    .select()
    .from(addresses)
    .where(and(eq(addresses.id, input.addressId), eq(addresses.userId, input.userId)))
    .limit(1);
  if (!addr) throw badRequest("Please select a delivery address");
  if (!addressComplete(addr)) throw new AppError(422, "address_incomplete", "Add the house number, name and mobile number of this address first");
  const point = { lat: Number(addr.lat), lng: Number(addr.lng), pincode: addr.pincode };
  await assertPinPlaced(point);
  const prods = await loadProducts(input.items.map((i) => i.productId));
  if (prods.length !== new Set(input.items.map((i) => i.productId)).size) throw badRequest("Some products are no longer available");
  if (prods.some((p) => p.restricted || !p.active)) throw badRequest("Your cart contains products that cannot be ordered online");
  const rxRequired = prods.some((p) => p.rxRequired);
  const consult = rxRequired && !input.prescriptionId && input.consultPhone ? input.consultPhone : null;
  if (consult) {
    // Schedule X medicines may not be prescribed over the phone.
    if (prods.some((p) => p.rxRequired && /^x$/i.test(p.schedule ?? ""))) throw new AppError(422, "prescription_required", "One of these medicines needs a prescription from a doctor you visit. Please upload it");
    const { doctorCallsOpen } = await import("./consults");
    if (!(await doctorCallsOpen())) throw new AppError(422, "doctor_unavailable", "No doctor is available for a call right now. Please upload a prescription");
  } else if (rxRequired) {
    if (!input.prescriptionId) throw new AppError(422, "prescription_required", "Upload a valid prescription to order prescription medicines");
    const [rx] = await db
      .select()
      .from(prescriptions)
      .where(and(eq(prescriptions.id, input.prescriptionId), eq(prescriptions.userId, input.userId)))
      .limit(1);
    if (!rx || rx.status === "rejected" || (rx.storageKey === "consult" && rx.status !== "approved")) throw new AppError(422, "prescription_invalid", "The selected prescription is not valid");
  }
  const review = rxRequired && !!consult || rxRequired && !(await rxCovers(input.prescriptionId!, prods.filter((p) => p.rxRequired).map((p) => p.id)));
  const q = await quote(point, input.items, { couponCode: input.couponCode, tip: input.tip, donate: input.donate, userId: input.userId });
  const donation = await donationAmount(input.donate);
  if (!q.serviceable || !q.totals) throw new AppError(422, "not_serviceable", q.reason ?? "Delivery is not available for this address");
  if (q.couponError && input.couponCode) throw badRequest(q.couponError);
  const cfg = await getSetting("checkout");
  if (input.paymentMethod === "cod" && !q.codAllowed) throw badRequest("Cash on delivery is not available for this order");

  const ranked = await rankVendors(point, input.items);
  const area = await resolveArea(point);
  const pmap = new Map(prods.map((p) => [p.id, p]));

  const won = await activeGifts(input.userId);
  const gifts = autoGifts(won).filter((g) => !input.giftIds || input.giftIds.includes(g.id));
  const [coupon, refill] = await Promise.all([loadCoupon(input.couponCode, won), refillDiscount(input.userId)]);
  for (const vendor of ranked) {
    try {
      // Everything that needs other queries is computed before the transaction, so a transaction never
      // waits on a second pool connection (which could exhaust the pool under load).
      const route = await roadProvider().route({ lat: vendor.lat, lng: vendor.lng }, point);
      const totals = computeTotals(
        vendor.lines.map((l) => ({ qty: l.qty, unitPrice: l.price, mrp: pmap.get(l.productId)!.mrp, gstPct: pmap.get(l.productId)!.gstPct, refill: refill?.productIds.has(l.productId) })),
        { cfg, roadKm: route.km, coupon, refillPct: refill?.pct, gifts, tip: input.tip, donation, surge: ops.surge },
      );
      if (input.surgeFee !== undefined && Number(totals.surgeFee) > input.surgeFee) throw new AppError(409, "surge_changed", "Delivery charges have just gone up due to high demand. Please check the new total and try again.");
      if (input.giftIds?.some((g) => !totals.giftIds.includes(g))) throw new AppError(409, "gift_changed", "Your spin gift can't be used for this order any more. Please check the new total and try again.");
      const commission = await commissionFor(
        vendor.id,
        vendor.lines.map((l) => ({ productId: l.productId, total: toPaise(l.price) * l.qty })),
      );
      // A coupon that lost to a better refill discount or spin gift is not used up.
      const discountGift = totals.discountKind === "gift" ? gifts.find((g) => totals.giftIds.includes(g.id) && g.kind === "cart") : undefined;
      const couponCode = totals.discountKind === "refill" ? null : (discountGift?.code ?? coupon?.code ?? null);
      // [gift, ₹ it takes off this order]
      const used: [number, string][] = [
        ...(discountGift ? [[discountGift.id, totals.discount] as [number, string]] : coupon?.gift && couponCode ? [[coupon.id, totals.discount] as [number, string]] : []),
        ...gifts.filter((g) => g.kind === "free_delivery" && totals.giftIds.includes(g.id)).map((g): [number, string] => [g.id, totals.deliverySaved]),
      ];
      const result = await db.transaction(async (tx) => {
        if (!(await reserve(tx, vendor.id, input.items))) throw new AppError(409, "stock_changed", "retry");
        if (couponCode && !discountGift && !coupon?.gift) {
          const r = await tx
            .update(coupons)
            .set({ used: sql`${coupons.used} + 1` })
            .where(and(eq(coupons.code, couponCode), or(isNull(coupons.usageLimit), sql`${coupons.used} < ${coupons.usageLimit}`)));
          if (affected(r) !== 1) throw badRequest("Coupon usage limit reached");
        }
        const online = input.paymentMethod !== "cod";
        const code = humanCode("MD", 8);
        const prescriptionId = consult ? (await tx.insert(prescriptions).values({ userId: input.userId, storageKey: "consult", mime: "text/html", patientName: addr.recipientName }))[0].insertId : (input.prescriptionId ?? null);
        const [res] = await tx.insert(orders).values({
          code,
          userId: input.userId,
          addressId: addr.id,
          addressSnapshot: { recipientName: addr.recipientName, phone: addr.phone, line1: addr.line1, line2: addr.line2, landmark: addr.landmark, city: addr.city, pincode: addr.pincode, label: addr.label, ...(input.instructions ? { instructions: input.instructions } : {}) },
          deliveryLat: addr.lat,
          deliveryLng: addr.lng,
          cityId: area?.city.id ?? null,
          zoneId: area?.zone?.id ?? null,
          vendorId: vendor.id,
          prescriptionId,
          rxRequired,
          status: online ? "pending_payment" : review ? "rx_review" : "awaiting_vendor",
          itemsTotal: totals.itemsTotal,
          mrpTotal: totals.mrpTotal,
          discount: totals.discount,
          couponCode,
          deliveryFee: totals.deliveryFee,
          platformFee: totals.platformFee,
          smallCartFee: totals.smallCartFee,
          taxIncluded: totals.taxIncluded,
          tip: totals.tip,
          donation: totals.donation,
          total: totals.total,
          commission: fromPaise(commission),
          paymentMethod: input.paymentMethod,
          paymentStatus: online ? "pending" : "cod_pending",
          pickupOtp: numericCode(4),
          deliveryOtp: numericCode(4),
          straightKm: String(Math.round(vendor.straightKm * 100) / 100),
          roadKm: String(route.km),
          etaMins: vendor.avgPrepMins + 5 + route.minutes,
        });
        const orderId = res.insertId;
        if (consult) await tx.insert(doctorConsults).values({ orderId, prescriptionId: prescriptionId!, phone: consult, patientName: addr.recipientName });
        for (const [giftId, cost] of used) {
          const r = await tx.update(spinGifts).set({ usedOrderId: orderId, usedCost: cost }).where(and(eq(spinGifts.id, giftId), isNull(spinGifts.usedOrderId)));
          if (affected(r) !== 1) throw new AppError(409, "gift_changed", "Your spin gift was already used. Please check the new total and try again.");
        }
        await tx.insert(orderItems).values(
          vendor.lines.map((l) => {
            const p = pmap.get(l.productId)!;
            return { orderId, productId: p.id, name: p.name, packSize: p.packSize, qty: l.qty, unitPrice: l.price, mrp: p.mrp, gstPct: p.gstPct, rxRequired: p.rxRequired };
          }),
        );
        await tx.insert(vendorAssignments).values({
          orderId,
          vendorId: vendor.id,
          status: "cancelled", // placeholder record of the reservation; a real offer is created when the order is released to the vendor
          rank: 1,
          score: String(vendor.score),
          distanceKm: String(Math.round(vendor.straightKm * 100) / 100),
          reason: "reserved",
          offeredAt: new Date(),
          expiresAt: new Date(),
        });
        await tx.insert(orderStatusHistory).values({ orderId, status: online ? "pending_payment" : review ? "rx_review" : "awaiting_vendor", note: Number(totals.surgeFee) > 0 ? `Order placed (delivery fee includes ₹${totals.surgeFee} surge charge)` : "Order placed", actorId: input.userId });
        return { orderId, code, online };
      });
      await notify(input.userId, "order_placed", { code: result.code }, `/account/orders/${result.code}`);
      if (!result.online) await releaseToFulfilment(result.orderId);
      return result;
    } catch (e) {
      if (e instanceof AppError && e.code === "stock_changed") continue; // another order took the stock; try next vendor
      throw e;
    }
  }
  throw new AppError(409, "out_of_stock", "Items just went out of stock nearby. Please review your cart.");
}

/**
 * The medicines each prescription was approved for: those of the orders a pharmacist has checked it for. An approval counts
 * for 180 days. Orders that skipped the check don't add medicines.
 */
export async function rxApprovedFor(prescriptionIds: number[]): Promise<Map<number, Set<number>>> {
  const out = new Map<number, Set<number>>();
  if (!prescriptionIds.length) return out;
  const checked = sql`EXISTS (SELECT 1 FROM ${orderStatusHistory} w JOIN ${orderStatusHistory} r ON r.order_id = w.order_id AND r.id > w.id WHERE w.order_id = ${orders.id} AND w.status = 'rx_review' AND r.status = 'awaiting_vendor')`;
  const rows = await db
    .selectDistinct({ rx: prescriptions.id, productId: orderItems.productId })
    .from(prescriptions)
    .innerJoin(orders, eq(orders.prescriptionId, prescriptions.id))
    .innerJoin(orderItems, eq(orderItems.orderId, orders.id))
    .where(and(inArray(prescriptions.id, prescriptionIds), eq(prescriptions.status, "approved"), or(isNull(prescriptions.validTill), sql`${prescriptions.validTill} >= CURRENT_DATE`), eq(orderItems.rxRequired, true), checked));
  for (const r of rows) out.set(r.rx, (out.get(r.rx) ?? new Set()).add(r.productId));
  return out;
}

/** An approved prescription is good for the same medicines again; anything else has to be checked. */
async function rxCovers(prescriptionId: number, productIds: number[]): Promise<boolean> {
  const ok = (await rxApprovedFor([prescriptionId])).get(prescriptionId);
  return productIds.every((id) => ok?.has(id));
}

/** Called once payment is confirmed (or immediately for COD). Routes to prescription review or the vendor. */
export async function releaseToFulfilment(orderId: number, rxChecked = false) {
  const [o] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!o) return;
  if (o.rxRequired && o.prescriptionId && !rxChecked) {
    const meds = await db.select({ id: orderItems.productId }).from(orderItems).where(and(eq(orderItems.orderId, o.id), eq(orderItems.rxRequired, true)));
    if (!(await rxCovers(o.prescriptionId, meds.map((m) => m.id)))) {
      if (o.status !== "rx_review") await setStatus(db, o.id, "rx_review", "Waiting for the prescription check");
      const { announceConsult } = await import("./consults");
      if (await announceConsult(o.id, o.code)) return void (await broadcastOrder(o.id));
      await broadcastOrder(o.id);
      await publish("admin", "rx_pending", { orderId: o.id });
      return;
    }
  }
  if (o.vendorId) await offerToVendor(o.id, o.vendorId);
}

/** Push to a pharmacy or rider, and WhatsApp when that is switched on in Admin. QStash delivers both. */
async function notifyStaff(userId: number, template: TemplateKey, vars: Record<string, string | number>, link: string) {
  const { whatsapp } = await getSetting("assignment");
  await notify(userId, template, vars, link, { channels: whatsapp ? ["push", "whatsapp"] : ["push"] });
}

/** Tells every admin that an order can't go on by itself. */
async function askAdmins(orderId: number, code: string, reason: string) {
  const admins = await db.select({ id: users.id }).from(users).where(and(eq(users.role, "admin"), eq(users.status, "active"))).limit(10);
  for (const a of admins) await notify(a.id, "order_needs_help", { code, reason }, `/admin/orders?code=${code}`);
  await publish("admin", "order_needs_help", { orderId });
}

/** Adds a note to the order's history, unless it is already the last one. */
async function noteOnce(orderId: number, status: OrderStatus, note: string): Promise<boolean> {
  const [last] = await db.select({ note: orderStatusHistory.note }).from(orderStatusHistory).where(eq(orderStatusHistory.orderId, orderId)).orderBy(desc(orderStatusHistory.id)).limit(1);
  if (last?.note === note) return false;
  await db.insert(orderStatusHistory).values({ orderId, status, note });
  return true;
}

async function offerToVendor(orderId: number, vendorId: number) {
  const asg = await getSetting("assignment");
  const expiresAt = new Date(Date.now() + asg.vendorAcceptSeconds * 1000);
  const [prev] = await db.select({ n: sql<number>`COUNT(*)` }).from(vendorAssignments).where(and(eq(vendorAssignments.orderId, orderId), notInArray(vendorAssignments.status, ["cancelled"])));
  const [res] = await db.insert(vendorAssignments).values({ orderId, vendorId, status: "offered", rank: Number(prev?.n ?? 0) + 1, offeredAt: new Date(), expiresAt });
  await setStatus(db, orderId, "awaiting_vendor", "Sent to pharmacy");
  await scheduleTimeout({ kind: "vendor_offer", assignmentId: res.insertId }, asg.vendorAcceptSeconds * 1000 + 500);
  const [v] = await db.select({ userId: vendors.userId }).from(vendors).where(eq(vendors.id, vendorId)).limit(1);
  const [o] = await db.select({ code: orders.code }).from(orders).where(eq(orders.id, orderId)).limit(1);
  if (v && o) await notifyStaff(v.userId, "vendor_order_received", { code: o.code, seconds: asg.vendorAcceptSeconds }, "/vendor");
  await publish(`vendor:${vendorId}`, "vendor_offer", { orderId, assignmentId: res.insertId, expiresAt: expiresAt.toISOString() });
  await broadcastOrder(orderId);
}

/* ------------------------------------------------------------------ prescription review */

export async function reviewPrescription(actor: Actor, prescriptionId: number, action: "approved" | "rejected" | "needs_clarity", reason?: string) {
  if ((action === "rejected" || action === "needs_clarity") && !reason?.trim()) throw badRequest("Please give a reason");
  const [rx] = await db.select().from(prescriptions).where(eq(prescriptions.id, prescriptionId)).limit(1);
  if (!rx) throw notFound("Prescription not found");
  if (rx.storageKey === "consult" && rx.status !== "approved" && actor.role !== "doctor" && action !== "rejected") throw conflict("There is no prescription yet. A doctor has to call the customer and write it first");
  let ownVendor: number | null = null;
  if (actor.role === "vendor") {
    // Vendors may only review prescriptions attached to orders assigned to them.
    const [v] = await db.select({ id: vendors.id }).from(vendors).where(eq(vendors.userId, actor.id)).limit(1);
    const [o] = v ? await db.select({ id: orders.id }).from(orders).where(and(eq(orders.prescriptionId, prescriptionId), eq(orders.vendorId, v.id))).limit(1) : [];
    if (!v || !o) throw forbidden();
    ownVendor = v.id;
  }
  const waiting = await db.select().from(orders).where(and(eq(orders.prescriptionId, prescriptionId), eq(orders.status, "rx_review"), ownVendor ? eq(orders.vendorId, ownVendor) : undefined));
  // Approved before and now checked for another medicine: a "no" is about this order, the earlier approval stays.
  const keep = rx.status === "approved" && action !== "approved" && waiting.length > 0;
  await db.transaction(async (tx) => {
    if (!keep) await tx
      .update(prescriptions)
      .set({ status: action, reviewerId: actor.id, reviewReason: reason ?? null, reviewedAt: new Date(), validTill: action === "approved" ? sql`DATE_ADD(CURRENT_DATE, INTERVAL 180 DAY)` : null })
      .where(eq(prescriptions.id, prescriptionId));
    await tx.insert(prescriptionReviews).values({ prescriptionId, reviewerId: actor.id, action, reason: reason ?? null });
  });
  await audit(actor, `prescription.${action}`, "prescription", prescriptionId, { reason });
  for (const o of waiting) {
    if (action === "approved") {
      await notify(o.userId, "prescription_approved", { code: o.code }, `/account/orders/${o.code}`);
      await releaseToFulfilment(o.id, true);
    } else {
      await notify(o.userId, "prescription_rejected", { code: o.code, reason: reason ?? "" }, `/account/orders/${o.code}`);
      if (action === "rejected") await cancelOrder({ id: actor.id, role: actor.role }, o.id, `Prescription rejected: ${reason}`, true);
    }
  }
}

/* ------------------------------------------------------------------ vendor actions */

async function vendorForUser(userId: number) {
  const [v] = await db.select().from(vendors).where(eq(vendors.userId, userId)).limit(1);
  if (!v) throw forbidden("Vendor profile not found");
  return v;
}

export async function vendorRespond(userId: number, assignmentId: number, accept: boolean, reason?: string) {
  const v = await vendorForUser(userId);
  if (v.kycStatus !== "approved") throw forbidden("Your account is awaiting verification");
  if (!accept && !reason?.trim()) throw badRequest("Please choose a rejection reason");
  const outcome = await db.transaction(async (tx) => {
    const [a] = await tx.select().from(vendorAssignments).where(eq(vendorAssignments.id, assignmentId)).for("update");
    if (!a || a.vendorId !== v.id) throw notFound("Offer not found");
    if (a.status !== "offered") throw conflict("This offer is no longer open");
    if (a.expiresAt < new Date()) throw conflict("This offer has expired");
    const [o] = await tx.select().from(orders).where(eq(orders.id, a.orderId)).for("update");
    if (!o || o.status !== "awaiting_vendor" || o.vendorId !== v.id) throw conflict("Order is not awaiting your acceptance");
    if (accept) {
      await tx.update(vendorAssignments).set({ status: "accepted", respondedAt: new Date() }).where(eq(vendorAssignments.id, a.id));
      await setStatus(tx, o.id, "vendor_accepted", `${v.businessName} accepted`, userId);
      return { accepted: true, order: o };
    }
    await tx.update(vendorAssignments).set({ status: "rejected", reason: reason ?? null, respondedAt: new Date() }).where(eq(vendorAssignments.id, a.id));
    await release(tx, v.id, o.id);
    await tx.insert(orderStatusHistory).values({ orderId: o.id, status: "awaiting_vendor", note: `Pharmacy declined: ${reason}. Finding another pharmacy`, actorId: userId });
    return { accepted: false, order: o };
  });
  await audit({ id: userId, role: "vendor" }, accept ? "vendor.accept" : "vendor.reject", "order", outcome.order.id, { reason });
  if (outcome.accepted) {
    await notify(outcome.order.userId, "order_accepted", { code: outcome.order.code, vendor: v.businessName }, `/account/orders/${outcome.order.code}`);
    await broadcastOrder(outcome.order.id);
    await searchPartner(outcome.order.id, { retry: true });
  } else {
    await reassignVendor(outcome.order.id);
  }
  return outcome.accepted;
}

/** Moves the order (and its stock reservation) to the next best vendor, or cancels it if none remain. */
export async function reassignVendor(orderId: number) {
  const [o] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!o || o.status !== "awaiting_vendor") return;
  const asg = await getSetting("assignment");
  const tried = (await db.select({ vendorId: vendorAssignments.vendorId }).from(vendorAssignments).where(and(eq(vendorAssignments.orderId, orderId), inArray(vendorAssignments.status, ["rejected", "expired"])))).map((r) => r.vendorId);
  const items = await db.select({ productId: orderItems.productId, qty: orderItems.qty }).from(orderItems).where(eq(orderItems.orderId, orderId));
  if (tried.length < asg.maxVendorAttempts) {
    const ranked = await rankVendors({ lat: Number(o.deliveryLat), lng: Number(o.deliveryLng), pincode: String(o.addressSnapshot.pincode ?? "") }, items, { exclude: tried });
    for (const vendor of ranked) {
      const ok = await db.transaction(async (tx) => {
        const [locked] = await tx.select({ status: orders.status }).from(orders).where(eq(orders.id, orderId)).for("update");
        if (locked?.status !== "awaiting_vendor") return "stop";
        if (!(await reserve(tx, vendor.id, items))) return "next";
        // Keep the original customer price (prices honoured at checkout); vendor-specific prices only affect vendor payable.
        await tx.update(orders).set({ vendorId: vendor.id, straightKm: String(Math.round(vendor.straightKm * 100) / 100) }).where(eq(orders.id, orderId));
        return "ok";
      });
      if (ok === "stop") return;
      if (ok === "ok") {
        await offerToVendor(orderId, vendor.id);
        return;
      }
    }
  }
  // The last pharmacy has already given its stock back.
  await db.update(orders).set({ vendorId: null }).where(and(eq(orders.id, orderId), eq(orders.status, "awaiting_vendor")));
  if (asg.noVendor === "admin") {
    const reason = "No pharmacy accepted. Please assign one.";
    if (await noteOnce(orderId, "awaiting_vendor", reason)) await askAdmins(orderId, o.code, reason);
    await broadcastOrder(orderId);
    return;
  }
  await cancelOrder(null, orderId, "No nearby pharmacy could fulfil this order", true);
}

export async function vendorUpdateStatus(userId: number, orderId: number, status: "preparing" | "ready_for_pickup") {
  const v = await vendorForUser(userId);
  const [o] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!o || o.vendorId !== v.id) throw notFound("Order not found");
  const allowedFrom: Record<string, OrderStatus[]> = {
    preparing: ["vendor_accepted"],
    ready_for_pickup: ["vendor_accepted", "preparing", "partner_assigned", "going_to_pickup", "arrived_at_pharmacy", "searching_partner"],
  };
  if (!allowedFrom[status]!.includes(o.status) && !(status === "preparing" && ["searching_partner", "partner_assigned", "going_to_pickup", "arrived_at_pharmacy"].includes(o.status))) throw conflict(`Cannot mark ${status.replace(/_/g, " ")} now`);
  // Delivery-side statuses take precedence in orders.status once a partner is involved; the vendor step is still recorded in history.
  const partnerSide = ["partner_assigned", "going_to_pickup", "arrived_at_pharmacy"].includes(o.status);
  await setStatus(db, o.id, status, status === "ready_for_pickup" ? "Packed and ready for pickup" : "Pharmacy is preparing your order", userId, !partnerSide || status === "ready_for_pickup");
  if (partnerSide && status === "ready_for_pickup") {
    await db.update(orders).set({ status: o.status }).where(eq(orders.id, o.id)); // keep partner progress as the headline status
  }
  await broadcastOrder(o.id);
}

/* ------------------------------------------------------------------ delivery partner assignment */

async function activeRule(cityId: number | null, zoneId: number | null): Promise<PayoutRule & { id: number }> {
  const now = new Date();
  const rows = await db
    .select()
    .from(payoutRules)
    .where(and(eq(payoutRules.active, true), lte(payoutRules.effectiveFrom, now), or(isNull(payoutRules.effectiveTo), gt(payoutRules.effectiveTo, now))))
    .orderBy(desc(payoutRules.version));
  const pick = rows.find((r) => zoneId && r.zoneId === zoneId) ?? rows.find((r) => cityId && r.cityId === cityId && !r.zoneId) ?? rows.find((r) => !r.cityId && !r.zoneId);
  if (!pick) throw new Error("No active payout rule configured");
  return pick as unknown as PayoutRule & { id: number };
}

/** Everything about a delivery that is the same for every rider: pharmacy, way to the customer and pay rule. */
async function deliveryJob(orderId: number) {
  const [o] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!o?.vendorId) throw notFound();
  const [v] = await db.select({ name: vendors.businessName, lat: vendors.lat, lng: vendors.lng }).from(vendors).where(eq(vendors.id, o.vendorId)).limit(1);
  const vendorPt = { lat: Number(v!.lat), lng: Number(v!.lng) };
  const [drop, rule, weather] = await Promise.all([roadProvider().route(vendorPt, { lat: Number(o.deliveryLat), lng: Number(o.deliveryLng) }), activeRule(o.cityId, o.zoneId), getSetting("weather")]);
  return {
    order: o,
    vendor: v!,
    vendorPt,
    /** `from`: where the rider is; null when unknown, then only the way to the customer counts. */
    async estimate(from: LatLng | null) {
      const pickup = from ? await roadProvider().route(from, vendorPt) : { km: 0, minutes: 0 };
      const breakdown = calculatePayout(rule, { pickupKm: pickup.km, dropKm: drop.km, orderValue: o.itemsTotal, badWeather: weather.badWeather, tip: o.tip });
      return { pickupKm: String(pickup.km), dropKm: String(drop.km), earningsEstimate: breakdown.earnings, payoutRuleId: rule.id, ruleSnapshot: snapshotRule(rule as PayoutRule & Record<string, unknown>) as unknown as Record<string, unknown> };
    },
  };
}

const positionOf = (p: { lastLat: string | null; lastLng: string | null }): LatLng | null => (p.lastLat && p.lastLng ? { lat: Number(p.lastLat), lng: Number(p.lastLng) } : null);

/** Orders a rider may still be given to. */
const NEEDS_RIDER: OrderStatus[] = ["vendor_accepted", "preparing", "ready_for_pickup", "searching_partner"];
const NO_RIDER = "Looking for a delivery partner";
const RETRY_MS = 2 * 60_000;
const RETRY_FOR_MS = 60 * 60_000;

/**
 * Asks riders near the pharmacy to deliver an order: all of them together, or one after the other (Admin → Delivery
 * rules). The first to accept gets it, see partnerRespond(). `retry`: when nobody is free, look again a little later.
 * Returns how many riders were asked, or null when the order needs no search.
 */
export async function searchPartner(orderId: number, opts: { retry?: boolean } = {}): Promise<number | null> {
  const [o] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!o?.vendorId || !NEEDS_RIDER.includes(o.status)) return null;
  const asked = await db.select({ partnerId: deliveryAssignments.partnerId, status: deliveryAssignments.status }).from(deliveryAssignments).where(eq(deliveryAssignments.orderId, orderId));
  if (asked.some((a) => a.status === "offered" || a.status === "accepted")) return null;
  const asg = await getSetting("assignment");
  const all = asg.partnerMode !== "one";
  const silent = new Map<number, number>();
  const refused = new Set<number>();
  for (const a of asked) {
    if (a.status === "expired") silent.set(a.partnerId, (silent.get(a.partnerId) ?? 0) + 1);
    else refused.add(a.partnerId);
  }
  const job = await deliveryJob(orderId);
  // A rider with an open question can be asked about a second order too, but only if everybody is asked together.
  const busy = db.select({ p: deliveryAssignments.partnerId }).from(deliveryAssignments).where(inArray(deliveryAssignments.status, all ? ["accepted"] : ["offered", "accepted"]));
  const riders = await db
    .select()
    .from(deliveryPartners)
    .where(and(eq(deliveryPartners.online, true), eq(deliveryPartners.kycStatus, "approved"), gt(deliveryPartners.lastSeenAt, new Date(Date.now() - asg.partnerSeenMinutes * 60_000)), notInArray(deliveryPartners.id, busy)));
  const chosen = riders
    .filter((p) => !refused.has(p.id) && (silent.get(p.id) ?? 0) < asg.partnerRounds)
    .flatMap((p) => { const at = positionOf(p); return at ? [{ p, at, km: haversineKm(at, job.vendorPt), times: silent.get(p.id) ?? 0 }] : []; })
    .filter((x) => x.km <= asg.partnerSearchKm)
    .sort((a, b) => a.times - b.times || a.km - b.km)
    .slice(0, all ? asg.partnersAtOnce : 1);

  if (!chosen.length) {
    if (o.status === "ready_for_pickup") await db.update(orders).set({ status: "searching_partner" }).where(and(eq(orders.id, o.id), eq(orders.status, "ready_for_pickup")));
    if (await noteOnce(o.id, "searching_partner", NO_RIDER)) await askAdmins(o.id, o.code, "No rider is free. You can assign one.");
    await broadcastOrder(o.id);
    if (opts.retry && Date.now() - o.createdAt.getTime() < RETRY_FOR_MS) await scheduleTimeout({ kind: "partner_search", orderId }, RETRY_MS);
    return 0;
  }

  const offers = await Promise.all(chosen.map(async (x) => ({ ...x, ...(await job.estimate(x.at)) })));
  const expiresAt = new Date(Date.now() + asg.deliveryOfferSeconds * 1000);
  const sent = await db.transaction(async (tx) => {
    // Two searches can run at the same moment (a rider going online, a timer): the second one stops here.
    const [locked] = await tx.select({ status: orders.status }).from(orders).where(eq(orders.id, orderId)).for("update");
    if (!locked || !NEEDS_RIDER.includes(locked.status)) return null;
    const [open] = await tx.select({ id: deliveryAssignments.id }).from(deliveryAssignments).where(and(eq(deliveryAssignments.orderId, orderId), inArray(deliveryAssignments.status, ["offered", "accepted"]))).limit(1);
    if (open) return null;
    const ids: number[] = [];
    for (const x of offers) {
      const [r] = await tx.insert(deliveryAssignments).values({ orderId, partnerId: x.p.id, status: "offered", pickupKm: x.pickupKm, dropKm: x.dropKm, earningsEstimate: x.earningsEstimate, payoutRuleId: x.payoutRuleId, ruleSnapshot: x.ruleSnapshot, offeredAt: new Date(), expiresAt });
      ids.push(r.insertId);
    }
    await tx.insert(orderStatusHistory).values({ orderId, status: "searching_partner", note: offers.length > 1 ? `Delivery request sent to ${offers.length} riders nearby` : "Delivery request sent to a nearby partner" });
    return ids;
  });
  if (!sent) return null;
  await scheduleTimeout({ kind: "delivery_offer", assignmentId: sent[0]! }, asg.deliveryOfferSeconds * 1000 + 500); // one timer for all of them
  await Promise.all(offers.map(async (x, i) => {
    await publish(`partner:${x.p.id}`, "delivery_request", { assignmentId: sent[i], expiresAt: expiresAt.toISOString() });
    await notifyStaff(x.p.userId, "delivery_request", { vendor: job.vendor.name, earnings: x.earningsEstimate }, "/delivery-partner");
  }));
  return sent.length;
}

async function partnerForUser(userId: number) {
  const [p] = await db.select().from(deliveryPartners).where(eq(deliveryPartners.userId, userId)).limit(1);
  if (!p) throw forbidden("Delivery partner profile not found");
  return p;
}

/** Offer details for the partner app. Deliberately excludes medicines, prescriptions and customer identity. */
export async function partnerOffer(userId: number) {
  const p = await partnerForUser(userId);
  const rows = await db
    .select({
      id: deliveryAssignments.id,
      orderId: deliveryAssignments.orderId,
      expiresAt: deliveryAssignments.expiresAt,
      pickupKm: deliveryAssignments.pickupKm,
      dropKm: deliveryAssignments.dropKm,
      earningsEstimate: deliveryAssignments.earningsEstimate,
      vendorName: vendors.businessName,
      vendorAddress: vendors.address,
      area: sql<string>`JSON_UNQUOTE(JSON_EXTRACT(${orders.addressSnapshot}, '$.pincode'))`,
      paymentMethod: orders.paymentMethod,
      total: orders.total,
    })
    .from(deliveryAssignments)
    .innerJoin(orders, eq(orders.id, deliveryAssignments.orderId))
    .innerJoin(vendors, eq(vendors.id, orders.vendorId))
    .where(and(eq(deliveryAssignments.partnerId, p.id), eq(deliveryAssignments.status, "offered"), gt(deliveryAssignments.expiresAt, new Date())))
    .orderBy(asc(deliveryAssignments.expiresAt))
    .limit(1);
  const r = rows[0];
  if (!r) return null;
  const totalKm = Number(r.pickupKm) + Number(r.dropKm);
  return { ...r, totalKm: Math.round(totalKm * 10) / 10, etaMins: Math.round((totalKm / 20) * 60) + 5, collectAmount: r.paymentMethod === "cod" ? r.total : "0.00" };
}

/** Reason of a request that ended because another rider was faster. */
const TAKEN = "taken";
const takenError = () => new AppError(409, "taken", "Already picked by another rider");

/** The last request of this rider that another rider got, for a few minutes, so that the app can say why it is gone. */
export async function partnerMissed(userId: number) {
  const p = await partnerForUser(userId);
  const [a] = await db
    .select({ id: deliveryAssignments.id, vendorName: vendors.businessName })
    .from(deliveryAssignments)
    .innerJoin(orders, eq(orders.id, deliveryAssignments.orderId))
    .leftJoin(vendors, eq(vendors.id, orders.vendorId))
    .where(and(eq(deliveryAssignments.partnerId, p.id), eq(deliveryAssignments.status, "cancelled"), eq(deliveryAssignments.failureReason, TAKEN), gt(deliveryAssignments.respondedAt, new Date(Date.now() - 10 * 60_000))))
    .orderBy(desc(deliveryAssignments.respondedAt), desc(deliveryAssignments.id))
    .limit(1);
  return a ?? null;
}

/** Ends the open requests of other riders for an order. Returns those riders. */
async function withdrawOffers(tx: Tx, orderId: number, exceptId = 0) {
  const others = await tx.select({ id: deliveryAssignments.id, partnerId: deliveryAssignments.partnerId }).from(deliveryAssignments).where(and(eq(deliveryAssignments.orderId, orderId), eq(deliveryAssignments.status, "offered"), ne(deliveryAssignments.id, exceptId)));
  if (others.length) await tx.update(deliveryAssignments).set({ status: "cancelled", failureReason: TAKEN, respondedAt: new Date() }).where(inArray(deliveryAssignments.id, others.map((x) => x.id)));
  return others.map((x) => x.partnerId);
}

/** A rider who got an order is not asked about others any more; those orders go on with the other riders. */
async function dropOtherOffers(partnerId: number) {
  const open = await db.select({ id: deliveryAssignments.id, orderId: deliveryAssignments.orderId }).from(deliveryAssignments).where(and(eq(deliveryAssignments.partnerId, partnerId), eq(deliveryAssignments.status, "offered")));
  for (const a of open) {
    await db.update(deliveryAssignments).set({ status: "expired", respondedAt: new Date(), failureReason: "busy" }).where(and(eq(deliveryAssignments.id, a.id), eq(deliveryAssignments.status, "offered")));
    await searchPartner(a.orderId, { retry: true });
  }
}

export async function partnerRespond(userId: number, assignmentId: number, accept: boolean, reason?: string) {
  const p = await partnerForUser(userId);
  if (p.kycStatus !== "approved") throw forbidden("Your account is awaiting approval");
  const [mine] = await db.select({ orderId: deliveryAssignments.orderId, partnerId: deliveryAssignments.partnerId }).from(deliveryAssignments).where(eq(deliveryAssignments.id, assignmentId)).limit(1);
  if (!mine || mine.partnerId !== p.id) throw notFound("Request not found");
  const out = await db.transaction(async (tx) => {
    // The order first, for every rider: whoever locks it first gets it, the others wait here and then see that it is gone.
    const [o] = await tx.select().from(orders).where(eq(orders.id, mine.orderId)).for("update");
    if (!o) throw notFound();
    const [a] = await tx.select().from(deliveryAssignments).where(eq(deliveryAssignments.id, assignmentId)).for("update");
    if (!a) throw notFound("Request not found");
    if (a.status === "cancelled" && a.failureReason === TAKEN) throw takenError();
    if (a.status !== "offered") throw conflict("This request is no longer available");
    if (a.expiresAt < new Date()) throw conflict("This request has expired");
    if (!accept) {
      await tx.update(deliveryAssignments).set({ status: "rejected", respondedAt: new Date(), failureReason: reason ?? "declined" }).where(eq(deliveryAssignments.id, a.id));
      return { o, others: [] };
    }
    const [other] = await tx.select({ id: deliveryAssignments.id }).from(deliveryAssignments).where(and(eq(deliveryAssignments.orderId, o.id), eq(deliveryAssignments.status, "accepted"))).limit(1);
    if (other) throw takenError();
    if (!NEEDS_RIDER.includes(o.status)) throw conflict("Order is no longer active");
    // Asked about two orders at once: only one can be accepted.
    await tx.select({ id: deliveryPartners.id }).from(deliveryPartners).where(eq(deliveryPartners.id, p.id)).for("update");
    const [job] = await tx.select({ id: deliveryAssignments.id }).from(deliveryAssignments).where(and(eq(deliveryAssignments.partnerId, p.id), eq(deliveryAssignments.status, "accepted"))).limit(1);
    if (job) throw conflict("Finish your current delivery first");
    await tx.update(deliveryAssignments).set({ status: "accepted", respondedAt: new Date(), failureReason: null }).where(eq(deliveryAssignments.id, a.id));
    const others = await withdrawOffers(tx, o.id, a.id);
    await setStatus(tx, o.id, "partner_assigned", `${p.name} is assigned`, userId, ["ready_for_pickup", "searching_partner"].includes(o.status));
    return { o, others };
  });
  await audit({ id: userId, role: "delivery" }, accept ? "delivery.accept" : "delivery.reject", "order", out.o.id);
  if (accept) {
    if (out.others.length) await publish(out.others.map((id) => `partner:${id}`), "delivery_taken", { orderId: out.o.id });
    await notify(out.o.userId, "partner_assigned", { code: out.o.code, partner: p.name.split(" ")[0] ?? p.name }, `/account/orders/${out.o.code}`);
    await broadcastOrder(out.o.id);
    await dropOtherOffers(p.id);
  } else {
    await searchPartner(out.o.id, { retry: true });
  }
  return accept;
}

/* ------------------------------------------------------------------ assignment by an admin */

/** Pharmacies and riders an admin can choose from for an order, the best ones first. */
export async function assignmentChoices(orderId: number) {
  const [o] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!o) throw notFound("Order not found");
  const [items, shops, riders, jobs, svc, asg] = await Promise.all([
    db.select({ productId: orderItems.productId, name: orderItems.name, qty: orderItems.qty }).from(orderItems).where(eq(orderItems.orderId, orderId)),
    db.select().from(vendors).where(and(eq(vendors.kycStatus, "approved"), eq(vendors.sectionId, SHOP_SECTION))),
    db.select().from(deliveryPartners).where(eq(deliveryPartners.kycStatus, "approved")),
    db.select({ partnerId: deliveryAssignments.partnerId, orderId: deliveryAssignments.orderId, code: orders.code }).from(deliveryAssignments).innerJoin(orders, eq(orders.id, deliveryAssignments.orderId)).where(eq(deliveryAssignments.status, "accepted")),
    getSetting("service"),
    getSetting("assignment"),
  ]);
  const stock = shops.length && items.length ? await db.select({ vendorId: vendorInventory.vendorId, productId: vendorInventory.productId, free: sql<number>`${vendorInventory.stock} - ${vendorInventory.reserved}` }).from(vendorInventory).where(and(inArray(vendorInventory.productId, items.map((i) => i.productId)), eq(vendorInventory.active, true))) : [];
  const drop = { lat: Number(o.deliveryLat), lng: Number(o.deliveryLng) };
  const at = shops.find((v) => v.id === o.vendorId);
  const pickup = at ? { lat: Number(at.lat), lng: Number(at.lng) } : null;
  const km = (a: LatLng, b: LatLng) => Math.round(haversineKm(a, b) * 10) / 10;
  return {
    code: o.code,
    status: o.status,
    canAssignPharmacy: VENDOR_CAN_CHANGE.includes(o.status) && !jobs.some((j) => j.orderId === o.id),
    canAssignRider: RIDER_CAN_CHANGE.includes(o.status),
    pharmacies: shops
      .map((v) => ({
        id: v.id,
        name: v.businessName,
        km: km({ lat: Number(v.lat), lng: Number(v.lng) }, drop),
        open: v.acceptingOrders && isOpenNow(v, new Date(), svc.timeZone),
        // The current pharmacy holds the items for this very order.
        missing: v.id === o.vendorId ? [] : items.filter((i) => !stock.some((s) => s.vendorId === v.id && s.productId === i.productId && Number(s.free) >= i.qty)).map((i) => i.name),
        current: v.id === o.vendorId,
      }))
      .sort((a, b) => Number(b.current) - Number(a.current) || a.missing.length - b.missing.length || Number(b.open) - Number(a.open) || a.km - b.km)
      .slice(0, 40),
    riders: riders
      .map((p) => {
        const pos = positionOf(p);
        const job = jobs.find((j) => j.partnerId === p.id);
        return { id: p.id, name: p.name, phone: p.phone, km: pos && pickup ? km(pos, pickup) : null, online: p.online && !!p.lastSeenAt && Date.now() - p.lastSeenAt.getTime() < asg.partnerSeenMinutes * 60_000, busyWith: job && job.orderId !== o.id ? job.code : null, current: job?.orderId === o.id };
      })
      .sort((a, b) => Number(b.current) - Number(a.current) || Number(!!a.busyWith) - Number(!!b.busyWith) || Number(b.online) - Number(a.online) || (a.km ?? 999) - (b.km ?? 999))
      .slice(0, 60),
  };
}

const VENDOR_CAN_CHANGE: OrderStatus[] = ["awaiting_vendor", "vendor_accepted", "preparing", "ready_for_pickup", "searching_partner"];
const RIDER_CAN_CHANGE: OrderStatus[] = [...NEEDS_RIDER, "partner_assigned", "going_to_pickup", "arrived_at_pharmacy"];

/** Gives an order to a chosen pharmacy. `accepted`: it has already agreed (on the phone), so it is not asked again. */
export async function assignVendor(actor: Actor, orderId: number, vendorId: number, accepted: boolean) {
  const [v] = await db.select().from(vendors).where(eq(vendors.id, vendorId)).limit(1);
  if (!v || v.kycStatus !== "approved" || v.sectionId !== SHOP_SECTION) throw badRequest("This pharmacy can't take orders");
  const items = await db.select({ productId: orderItems.productId, qty: orderItems.qty }).from(orderItems).where(eq(orderItems.orderId, orderId));
  const o = await db.transaction(async (tx) => {
    const [o] = await tx.select().from(orders).where(eq(orders.id, orderId)).for("update");
    if (!o) throw notFound("Order not found");
    if (!VENDOR_CAN_CHANGE.includes(o.status)) throw conflict("The pharmacy of this order can't be changed any more");
    const [rider] = await tx.select({ id: deliveryAssignments.id }).from(deliveryAssignments).where(and(eq(deliveryAssignments.orderId, orderId), eq(deliveryAssignments.status, "accepted"))).limit(1);
    if (rider) throw conflict("A rider is already on the way to the pharmacy, so it can't be changed any more");
    if (o.vendorId === vendorId && o.status !== "awaiting_vendor") throw conflict("This pharmacy already has the order");
    if (o.vendorId !== vendorId) {
      if (!(await reserve(tx, vendorId, items))) throw conflict(`${v.businessName} does not have all items in stock`);
      if (o.vendorId) await release(tx, o.vendorId, orderId);
    }
    await tx.update(vendorAssignments).set({ status: "cancelled", respondedAt: new Date(), reason: "Assigned by admin" }).where(and(eq(vendorAssignments.orderId, orderId), inArray(vendorAssignments.status, ["offered", "accepted"])));
    await withdrawOffers(tx, orderId);
    const straightKm = haversineKm({ lat: Number(v.lat), lng: Number(v.lng) }, { lat: Number(o.deliveryLat), lng: Number(o.deliveryLng) });
    await tx.update(orders).set({ vendorId, status: "awaiting_vendor", straightKm: String(Math.round(straightKm * 100) / 100) }).where(eq(orders.id, orderId));
    if (accepted) {
      await tx.insert(vendorAssignments).values({ orderId, vendorId, status: "accepted", rank: 1, reason: "Assigned by admin", offeredAt: new Date(), expiresAt: new Date(), respondedAt: new Date() });
      await setStatus(tx, orderId, "vendor_accepted", `${v.businessName} assigned by admin`, actor.id);
    }
    return o;
  });
  await audit(actor, "order.assign_vendor", "order", orderId, { vendorId, from: o.vendorId, accepted });
  if (!accepted) return offerToVendor(orderId, vendorId);
  await publish(`vendor:${vendorId}`, "vendor_offer", { orderId });
  await notifyStaff(v.userId, "vendor_order_assigned", { code: o.code }, "/vendor");
  await notify(o.userId, "order_accepted", { code: o.code, vendor: v.businessName }, `/account/orders/${o.code}`);
  await broadcastOrder(orderId);
  await searchPartner(orderId, { retry: true });
}

/** Gives an order to a chosen rider at once, also when another rider had it but has not picked it up yet. */
export async function assignPartner(actor: Actor, orderId: number, partnerId: number) {
  const [p] = await db.select().from(deliveryPartners).where(eq(deliveryPartners.id, partnerId)).limit(1);
  if (!p || p.kycStatus !== "approved") throw badRequest("This rider can't take deliveries");
  const job = await deliveryJob(orderId).catch(() => { throw conflict("Assign a pharmacy first"); });
  const offer = await job.estimate(positionOf(p));
  const out = await db.transaction(async (tx) => {
    const [o] = await tx.select().from(orders).where(eq(orders.id, orderId)).for("update");
    if (!o || !RIDER_CAN_CHANGE.includes(o.status)) throw conflict(o?.status === "awaiting_vendor" ? "The pharmacy has not accepted this order yet" : "The rider of this order can't be changed any more");
    await tx.select({ id: deliveryPartners.id }).from(deliveryPartners).where(eq(deliveryPartners.id, partnerId)).for("update");
    const [busy] = await tx.select({ orderId: deliveryAssignments.orderId }).from(deliveryAssignments).where(and(eq(deliveryAssignments.partnerId, partnerId), eq(deliveryAssignments.status, "accepted"))).limit(1);
    if (busy) throw conflict(busy.orderId === orderId ? `${p.name} already has this order` : `${p.name} is on another delivery`);
    const [before] = await tx.select({ id: deliveryAssignments.id, partnerId: deliveryAssignments.partnerId, userId: deliveryPartners.userId }).from(deliveryAssignments).innerJoin(deliveryPartners, eq(deliveryPartners.id, deliveryAssignments.partnerId)).where(and(eq(deliveryAssignments.orderId, orderId), eq(deliveryAssignments.status, "accepted"))).limit(1);
    if (before) await tx.update(deliveryAssignments).set({ status: "cancelled", failureReason: "Assigned to another rider by admin", respondedAt: new Date() }).where(eq(deliveryAssignments.id, before.id));
    const others = await withdrawOffers(tx, orderId);
    await tx.insert(deliveryAssignments).values({ orderId, partnerId, status: "accepted", ...offer, offeredAt: new Date(), expiresAt: new Date(), respondedAt: new Date() });
    await setStatus(tx, orderId, "partner_assigned", `${p.name} assigned by admin`, actor.id, !["vendor_accepted", "preparing"].includes(o.status));
    return { o, before, others };
  });
  await audit(actor, "order.assign_partner", "order", orderId, { partnerId, from: out.before?.partnerId ?? null });
  await publish([partnerId, ...out.others.filter((x) => x !== partnerId), ...(out.before ? [out.before.partnerId] : [])].map((x) => `partner:${x}`), "delivery_taken", { orderId });
  await notifyStaff(p.userId, "delivery_assigned", { code: out.o.code, vendor: job.vendor.name, earnings: offer.earningsEstimate }, "/delivery-partner");
  if (out.before) await notifyStaff(out.before.userId, "delivery_moved", { code: out.o.code }, "/delivery-partner");
  await notify(out.o.userId, "partner_assigned", { code: out.o.code, partner: p.name.split(" ")[0] ?? p.name }, `/account/orders/${out.o.code}`);
  await broadcastOrder(orderId);
  await dropOtherOffers(partnerId);
}

type PartnerAction = "going_to_pickup" | "arrived_at_pharmacy" | "pickup" | "arrived_at_customer" | "deliver" | "fail" | "return_to_vendor";

export async function partnerAdvance(userId: number, orderId: number, action: PartnerAction, opts: { otp?: string; reason?: string; proofNote?: string } = {}) {
  const p = await partnerForUser(userId);
  const [a] = await db
    .select()
    .from(deliveryAssignments)
    .where(and(eq(deliveryAssignments.orderId, orderId), eq(deliveryAssignments.partnerId, p.id), inArray(deliveryAssignments.status, action === "return_to_vendor" ? ["failed"] : ["accepted"])))
    .limit(1);
  if (!a) throw notFound("No active delivery for this order");
  const [o] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!o) throw notFound();
  const vendorReady = (await db.select({ id: orderStatusHistory.id }).from(orderStatusHistory).where(and(eq(orderStatusHistory.orderId, orderId), eq(orderStatusHistory.status, "ready_for_pickup"))).limit(1)).length > 0;

  switch (action) {
    case "going_to_pickup":
    case "arrived_at_pharmacy": {
      if (["picked_up", "out_for_delivery", "arrived_at_customer", "delivered"].includes(o.status)) throw conflict("Order already picked up");
      if (action === "arrived_at_pharmacy") await db.update(deliveryAssignments).set({ arrivedPickupAt: new Date() }).where(eq(deliveryAssignments.id, a.id));
      const headline = ["partner_assigned", "going_to_pickup", "ready_for_pickup", "searching_partner", "arrived_at_pharmacy"].includes(o.status);
      await setStatus(db, o.id, action, action === "going_to_pickup" ? "Partner is heading to the pharmacy" : "Partner reached the pharmacy", userId, headline);
      break;
    }
    case "pickup": {
      if (!vendorReady) throw conflict("The pharmacy has not marked this order ready yet");
      if (!opts.otp || opts.otp !== o.pickupOtp) throw badRequest("Incorrect pickup OTP");
      await db.update(deliveryAssignments).set({ pickedUpAt: new Date(), arrivedPickupAt: a.arrivedPickupAt ?? new Date() }).where(eq(deliveryAssignments.id, a.id));
      await setStatus(db, o.id, "picked_up", "Order picked up from the pharmacy", userId);
      await setStatus(db, o.id, "out_for_delivery", "On the way to you", userId);
      await notify(o.userId, "out_for_delivery", { code: o.code, otp: o.deliveryOtp }, `/account/orders/${o.code}`);
      break;
    }
    case "arrived_at_customer": {
      if (o.status !== "out_for_delivery") throw conflict("Pick up the order first");
      await setStatus(db, o.id, "arrived_at_customer", "Partner has arrived", userId);
      break;
    }
    case "deliver": {
      if (!["out_for_delivery", "arrived_at_customer"].includes(o.status)) throw conflict("Order is not out for delivery");
      if (!opts.otp || opts.otp !== o.deliveryOtp) throw badRequest("Incorrect delivery OTP");
      await completeDelivery(o.id, a.id, userId, opts.proofNote);
      break;
    }
    case "fail": {
      if (!opts.reason) throw badRequest("Please give a reason");
      await db.update(deliveryAssignments).set({ status: "failed", failureReason: opts.reason }).where(eq(deliveryAssignments.id, a.id));
      await setStatus(db, o.id, "delivery_failed", `Delivery failed: ${opts.reason}`, userId);
      break;
    }
    case "return_to_vendor": {
      await returnToVendor(o.id, a.id, userId);
      break;
    }
  }
  await audit({ id: userId, role: "delivery" }, `delivery.${action}`, "order", orderId);
  await broadcastOrder(orderId);
}

async function completeDelivery(orderId: number, assignmentId: number, actorId: number, proofNote?: string) {
  const [o] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!o?.vendorId) throw notFound();
  const weather = await getSetting("weather");
  const done = await db.transaction(async (tx) => {
    const r = await tx
      .update(orders)
      .set({ status: "delivered", deliveredAt: new Date(), paymentStatus: o.paymentMethod === "cod" ? "cod_collected" : o.paymentStatus })
      .where(and(eq(orders.id, orderId), inArray(orders.status, ["out_for_delivery", "arrived_at_customer"])));
    if (affected(r) !== 1) return false;
    await tx.insert(orderStatusHistory).values({ orderId, status: "delivered", note: "Delivered", actorId });
    const [a] = await tx.select().from(deliveryAssignments).where(eq(deliveryAssignments.id, assignmentId)).for("update");
    await tx.update(deliveryAssignments).set({ status: "completed", completedAt: new Date(), proofNote: proofNote ?? "OTP verified" }).where(eq(deliveryAssignments.id, assignmentId));

    // Stock: consume reservation and draw down batches first-expiry-first-out.
    const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, orderId));
    for (const it of items) {
      const [inv] = await tx
        .select()
        .from(vendorInventory)
        .where(and(eq(vendorInventory.vendorId, o.vendorId!), eq(vendorInventory.productId, it.productId)))
        .for("update");
      if (!inv) continue;
      await tx
        .update(vendorInventory)
        .set({ stock: sql`GREATEST(${vendorInventory.stock} - ${it.qty}, 0)`, reserved: sql`GREATEST(${vendorInventory.reserved} - ${it.qty}, 0)` })
        .where(eq(vendorInventory.id, inv.id));
      let need = it.qty;
      const batches = await tx
        .select()
        .from(inventoryBatches)
        .where(and(eq(inventoryBatches.inventoryId, inv.id), sql`${inventoryBatches.expiry} > CURRENT_DATE`, gt(inventoryBatches.qty, 0)))
        .orderBy(asc(inventoryBatches.expiry));
      let firstBatch: (typeof batches)[number] | undefined;
      for (const b of batches) {
        if (need <= 0) break;
        const take = Math.min(need, b.qty);
        await tx.update(inventoryBatches).set({ qty: b.qty - take }).where(eq(inventoryBatches.id, b.id));
        firstBatch ??= b;
        need -= take;
      }
      if (firstBatch) await tx.update(orderItems).set({ batchNo: firstBatch.batchNo, expiry: firstBatch.expiry }).where(eq(orderItems.id, it.id));
      await tx.insert(inventoryAdjustments).values({ inventoryId: inv.id, delta: -it.qty, reason: `Order ${o.code} delivered`, actorId });
    }

    // Partner earnings from the rule snapshot taken at assignment time.
    const waitingMins = a?.arrivedPickupAt && a.pickedUpAt ? Math.round((a.pickedUpAt.getTime() - a.arrivedPickupAt.getTime()) / 60000) : 0;
    const rule = a!.ruleSnapshot as unknown as PayoutRule;
    const bd: PayoutBreakdown = calculatePayout(rule, { pickupKm: Number(a!.pickupKm), dropKm: Number(a!.dropKm), orderValue: o.itemsTotal, waitingMins, badWeather: weather.badWeather, tip: o.tip, at: a!.respondedAt ?? new Date() });
    await tx.insert(deliveryEarnings).values({ assignmentId, partnerId: a!.partnerId, orderId, kind: "delivery", breakdown: bd as unknown as Record<string, unknown>, amount: bd.earnings, tip: bd.tip });

    // Ledger (idempotent): customer money split between vendor, platform and partner.
    const total = toPaise(o.total), items_ = toPaise(o.itemsTotal), comm = toPaise(o.commission), disc = toPaise(o.discount);
    await postLedger(tx, `order:${o.id}:delivered`, "order_delivered", "order", o.id, [
      { account: o.paymentMethod === "cod" ? "cod_receivable" : "customer_payments", debit: total, memo: "Customer payment" },
      { account: "discount_expense", debit: disc, memo: "Platform-funded discount" },
      { account: "vendor_payable", credit: items_ - comm, partyType: "vendor", partyId: o.vendorId!, memo: "Vendor earnings" },
      { account: "platform_commission", credit: comm, memo: "Commission" },
      { account: "delivery_fee_revenue", credit: toPaise(o.deliveryFee), memo: "Customer delivery fee" },
      { account: "platform_fee_revenue", credit: toPaise(o.platformFee), memo: "Platform fee" },
      { account: "platform_fee_revenue", credit: toPaise(o.smallCartFee), memo: "Small cart charge" },
      { account: "delivery_partner_payable", credit: toPaise(o.tip), partyType: "delivery", partyId: a!.partnerId, memo: "Tip (pass-through)" },
      { account: "donations_payable", credit: toPaise(o.donation), memo: "Customer donation (pass-through)" },
    ]);
    await postLedger(tx, `delivery:${assignmentId}:earning`, "delivery_earning", "order", o.id, [
      { account: "delivery_expense", debit: toPaise(bd.earnings), memo: "Partner earnings" },
      { account: "delivery_partner_payable", credit: toPaise(bd.earnings), partyType: "delivery", partyId: a!.partnerId, memo: "Partner earnings" },
    ]);
    return true;
  });
  if (done) await notify(o.userId, "order_delivered", { code: o.code }, `/account/orders/${o.code}`);
}

async function returnToVendor(orderId: number, assignmentId: number, actorId: number) {
  const [o] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!o?.vendorId || o.status !== "delivery_failed") throw conflict("Only failed deliveries can be returned");
  await db.transaction(async (tx) => {
    await release(tx, o.vendorId!, o.id);
    await setStatus(tx, o.id, "returned_to_vendor", "Returned to pharmacy", actorId);
    const [a] = await tx.select().from(deliveryAssignments).where(eq(deliveryAssignments.id, assignmentId)).limit(1);
    const rule = a!.ruleSnapshot as unknown as PayoutRule;
    const comp = toPaise(rule.returnComp);
    if (comp > 0) {
      await tx.insert(deliveryEarnings).values({ assignmentId, partnerId: a!.partnerId, orderId, kind: "return", breakdown: { lines: [{ key: "return", label: "Return delivery compensation", amount: rule.returnComp }] }, amount: rule.returnComp });
      await postLedger(tx, `delivery:${assignmentId}:return`, "delivery_return_comp", "order", o.id, [
        { account: "delivery_expense", debit: comp },
        { account: "delivery_partner_payable", credit: comp, partyType: "delivery", partyId: a!.partnerId },
      ]);
    }
  });
  if (["paid", "partially_refunded"].includes(o.paymentStatus)) {
    const { refundOrder } = await import("./payments");
    await refundOrder(null, o.id, null, "Delivery failed — returned to pharmacy");
  }
}

/* ------------------------------------------------------------------ cancellation */

const CUSTOMER_CANCELLABLE: OrderStatus[] = ["pending_payment", "rx_review", "awaiting_vendor", "vendor_accepted", "preparing"];

export async function cancelOrder(actor: Actor | null, orderId: number, reason: string, system = false) {
  const [o] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!o) throw notFound();
  if (["delivered", "cancelled", "returned_to_vendor"].includes(o.status)) throw conflict("Order can no longer be cancelled");
  if (!system && actor?.role === "customer") {
    if (o.userId !== actor.id) throw notFound();
    if (!CUSTOMER_CANCELLABLE.includes(o.status)) throw conflict("Order is already on its way and can't be cancelled. Contact support.");
  }
  const picked = ["picked_up", "out_for_delivery", "arrived_at_customer", "delivery_failed"].includes(o.status);
  await db.transaction(async (tx) => {
    const r = await tx.update(orders).set({ status: "cancelled", cancelReason: reason }).where(and(eq(orders.id, orderId), notInArray(orders.status, ["delivered", "cancelled", "returned_to_vendor"])));
    if (affected(r) !== 1) throw conflict("Order state changed, please refresh");
    await tx.insert(orderStatusHistory).values({ orderId, status: "cancelled", note: reason, actorId: actor?.id ?? null });
    if (o.vendorId && !picked) await release(tx, o.vendorId, o.id);
    await tx.update(vendorAssignments).set({ status: "cancelled" }).where(and(eq(vendorAssignments.orderId, orderId), eq(vendorAssignments.status, "offered")));
    const accepted = await tx.select().from(deliveryAssignments).where(and(eq(deliveryAssignments.orderId, orderId), inArray(deliveryAssignments.status, ["offered", "accepted"])));
    for (const a of accepted) {
      await tx.update(deliveryAssignments).set({ status: "cancelled" }).where(eq(deliveryAssignments.id, a.id));
      const rule = a.ruleSnapshot as unknown as PayoutRule;
      if (a.status === "accepted" && toPaise(rule.cancellationComp) > 0) {
        await tx.insert(deliveryEarnings).values({ assignmentId: a.id, partnerId: a.partnerId, orderId, kind: "cancellation", breakdown: { lines: [{ key: "cancellation", label: "Cancellation compensation", amount: rule.cancellationComp }] }, amount: rule.cancellationComp });
        await postLedger(tx, `delivery:${a.id}:cancel`, "delivery_cancel_comp", "order", orderId, [
          { account: "delivery_expense", debit: toPaise(rule.cancellationComp) },
          { account: "delivery_partner_payable", credit: toPaise(rule.cancellationComp), partyType: "delivery", partyId: a.partnerId },
        ]);
      }
    }
    if (o.couponCode) await tx.update(coupons).set({ used: sql`GREATEST(${coupons.used} - 1, 0)` }).where(eq(coupons.code, o.couponCode));
    await tx.update(doctorConsults).set({ status: "ended" }).where(and(eq(doctorConsults.orderId, orderId), inArray(doctorConsults.status, ["waiting", "calling"]))).catch(withoutTable(null));
    await tx.update(spinGifts).set({ usedOrderId: null, usedCost: null }).where(eq(spinGifts.usedOrderId, orderId)).catch(withoutTable(null)); // the customer gets the gift back
  });
  await audit(actor, "order.cancel", "order", orderId, { reason, system });
  if (["paid", "partially_refunded"].includes(o.paymentStatus)) {
    const { refundOrder } = await import("./payments");
    await refundOrder(actor, o.id, null, `Order cancelled: ${reason}`);
  }
  await notify(o.userId, "order_cancelled", { code: o.code, reason }, `/account/orders/${o.code}`);
  await broadcastOrder(orderId);
}

/* ------------------------------------------------------------------ timeouts & sweeps */

/** Expires stale vendor/partner offers and retries partner search. Called by the worker and opportunistically by APIs. */
export async function expireStaleOffers() {
  const now = new Date();
  const staleVendor = await db.select().from(vendorAssignments).where(and(eq(vendorAssignments.status, "offered"), lte(vendorAssignments.expiresAt, now))).limit(50);
  for (const a of staleVendor) await expireVendorOffer(a.id);
  const staleDelivery = await db.select().from(deliveryAssignments).where(and(eq(deliveryAssignments.status, "offered"), lte(deliveryAssignments.expiresAt, now))).limit(50);
  for (const a of staleDelivery) await expireDeliveryOffer(a.id);
  // Orders still waiting for a partner (none online earlier) — try again.
  const waiting = await db
    .select({ id: orders.id })
    .from(orders)
    .where(
      and(
        inArray(orders.status, ["vendor_accepted", "preparing", "ready_for_pickup", "searching_partner"]),
        sql`NOT EXISTS (SELECT 1 FROM ${deliveryAssignments} d WHERE d.order_id = ${orders.id} AND d.status IN ('offered','accepted'))`,
      ),
    )
    .limit(25);
  for (const w of waiting) await searchPartner(w.id);
}

export async function expireVendorOffer(assignmentId: number) {
  const res = await db.transaction(async (tx) => {
    const [a] = await tx.select().from(vendorAssignments).where(eq(vendorAssignments.id, assignmentId)).for("update");
    if (!a || a.status !== "offered" || a.expiresAt > new Date()) return null;
    await tx.update(vendorAssignments).set({ status: "expired", respondedAt: new Date(), reason: "No response" }).where(eq(vendorAssignments.id, a.id));
    const [o] = await tx.select().from(orders).where(eq(orders.id, a.orderId)).for("update");
    if (o?.status === "awaiting_vendor" && o.vendorId === a.vendorId) {
      await release(tx, a.vendorId, o.id);
      await tx.insert(orderStatusHistory).values({ orderId: o.id, status: "awaiting_vendor", note: "Pharmacy did not respond in time. Finding another pharmacy" });
      return o.id;
    }
    return null;
  });
  if (res) await reassignVendor(res);
}

/** Ends all requests of the order whose time is over, then asks again. */
export async function expireDeliveryOffer(assignmentId: number) {
  const [a] = await db.select({ orderId: deliveryAssignments.orderId }).from(deliveryAssignments).where(eq(deliveryAssignments.id, assignmentId)).limit(1);
  if (!a) return;
  const ended = await db.transaction(async (tx) => {
    await tx.select({ id: orders.id }).from(orders).where(eq(orders.id, a.orderId)).for("update"); // same order of locks as an accepting rider
    const r = await tx.update(deliveryAssignments).set({ status: "expired", respondedAt: new Date() }).where(and(eq(deliveryAssignments.orderId, a.orderId), eq(deliveryAssignments.status, "offered"), lte(deliveryAssignments.expiresAt, new Date())));
    return affected(r) > 0;
  });
  if (ended) await searchPartner(a.orderId, { retry: true });
}

/* ------------------------------------------------------------------ partner location */

export async function partnerSetOnline(userId: number, online: boolean, loc?: LatLng) {
  const p = await partnerForUser(userId);
  if (online && p.kycStatus !== "approved") throw forbidden("Your account is awaiting approval");
  if (!online) {
    const [busy] = await db.select({ id: deliveryAssignments.id }).from(deliveryAssignments).where(and(eq(deliveryAssignments.partnerId, p.id), eq(deliveryAssignments.status, "accepted"))).limit(1);
    if (busy) throw conflict("Finish your active delivery before going offline");
  }
  await db
    .update(deliveryPartners)
    .set({ online, ...(loc ? { lastLat: String(loc.lat), lastLng: String(loc.lng), lastSeenAt: new Date() } : online ? { lastSeenAt: new Date() } : {}) })
    .where(eq(deliveryPartners.id, p.id));
  await audit({ id: userId, role: "delivery" }, online ? "delivery.online" : "delivery.offline", "delivery_partner", p.id);
  await publish("admin", "partner_status", { partnerId: p.id });
  if (online) await expireStaleOffers();
}

/** Riders for the live map: online, seen a short while ago and still signed in on some device. */
export async function liveRiders() {
  const { partnerSeenMinutes } = await getSetting("assignment");
  const now = new Date();
  const signedIn = db.select({ id: sessions.id }).from(sessions).where(and(eq(sessions.userId, deliveryPartners.userId), gt(sessions.expiresAt, now)));
  return db
    .select({ id: deliveryPartners.id, name: deliveryPartners.name, lat: deliveryPartners.lastLat, lng: deliveryPartners.lastLng, seen: deliveryPartners.lastSeenAt })
    .from(deliveryPartners)
    .where(and(eq(deliveryPartners.online, true), gt(deliveryPartners.lastSeenAt, new Date(now.getTime() - partnerSeenMinutes * 60_000)), exists(signedIn)));
}

/**
 * A rider signed out: off the live map and offline. Old logins on other devices don't count, because phones leave many
 * behind. With an order in hand the rider stays online but unseen, so the first location after signing in brings them back.
 */
export async function partnerSignedOut(userId: number) {
  const [p] = await db.select({ id: deliveryPartners.id }).from(deliveryPartners).where(eq(deliveryPartners.userId, userId)).limit(1);
  if (!p) return;
  const [busy] = await db.select({ id: deliveryAssignments.id }).from(deliveryAssignments).where(and(eq(deliveryAssignments.partnerId, p.id), eq(deliveryAssignments.status, "accepted"))).limit(1);
  await db.update(deliveryPartners).set(busy ? { lastSeenAt: null } : { online: false }).where(eq(deliveryPartners.id, p.id));
  await audit({ id: userId, role: "delivery" }, busy ? "delivery.signed_out" : "delivery.offline", "delivery_partner", p.id);
  await publish("admin", "partner_status", { partnerId: p.id });
}

/** Location ping — ignored while offline (we never track offline partners). */
export async function partnerPing(userId: number, loc: LatLng) {
  const p = await partnerForUser(userId);
  if (!p.online) return { recorded: false };
  await db.update(deliveryPartners).set({ lastLat: String(loc.lat), lastLng: String(loc.lng), lastSeenAt: new Date() }).where(eq(deliveryPartners.id, p.id));
  const [active] = await db
    .select({ orderId: deliveryAssignments.orderId })
    .from(deliveryAssignments)
    .where(and(eq(deliveryAssignments.partnerId, p.id), eq(deliveryAssignments.status, "accepted")))
    .limit(1);
  if (active) {
    await db.insert(deliveryPartnerLocations).values({ partnerId: p.id, orderId: active.orderId, lat: String(loc.lat), lng: String(loc.lng) });
    await publish([`order:${active.orderId}`, "admin"], "partner_location", { orderId: active.orderId, partnerId: p.id, lat: loc.lat, lng: loc.lng });
  }
  return { recorded: true };
}

const ENDED: OrderStatus[] = ["delivered", "cancelled", "returned_to_vendor", "delivery_failed"];

/**
 * Orders a customer is waiting for, newest first, small enough to be asked every few seconds. An order that has just ended
 * stays for 15 minutes, so the customer sees how it ended. An unpaid one counts only while its UPI payment is being checked.
 */
export async function liveOrders(userId: number) {
  const now = Date.now();
  const justEnded = db.select({ id: orderStatusHistory.id }).from(orderStatusHistory).where(and(eq(orderStatusHistory.orderId, orders.id), eq(orderStatusHistory.status, orders.status), gt(orderStatusHistory.createdAt, new Date(now - 15 * 60_000))));
  const utrSent = db.select({ id: payments.id }).from(payments).where(and(eq(payments.refType, "order"), eq(payments.refId, orders.id), like(payments.providerPaymentId, "UTR:%")));
  return db
    .select({ code: orders.code, status: orders.status, etaMins: orders.etaMins, consult: sql<number>`EXISTS (SELECT 1 FROM ${prescriptions} WHERE ${prescriptions.id} = ${orders.prescriptionId} AND ${prescriptions.storageKey} = 'consult' AND ${prescriptions.status} <> 'approved')` })
    .from(orders)
    .where(and(
      eq(orders.userId, userId),
      gt(orders.createdAt, new Date(now - 2 * 86400_000)),
      or(notInArray(orders.status, [...ENDED, "pending_payment"]), and(inArray(orders.status, ENDED), exists(justEnded)), and(eq(orders.status, "pending_payment"), exists(utrSent))),
    ))
    .orderBy(desc(orders.id))
    .limit(5);
}

export async function orderTracking(orderId: number) {
  const [o] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!o) return null;
  const [v] = o.vendorId ? await db.select({ name: vendors.businessName, lat: vendors.lat, lng: vendors.lng, address: vendors.address, phone: vendors.phone }).from(vendors).where(eq(vendors.id, o.vendorId)).limit(1) : [];
  const [a] = await db
    .select({ status: deliveryAssignments.status, partnerName: deliveryPartners.name, phone: deliveryPartners.phone, vehicle: deliveryPartners.vehicleType, lat: deliveryPartners.lastLat, lng: deliveryPartners.lastLng, seen: deliveryPartners.lastSeenAt, rating: deliveryPartners.rating })
    .from(deliveryAssignments)
    .innerJoin(deliveryPartners, eq(deliveryPartners.id, deliveryAssignments.partnerId))
    .where(and(eq(deliveryAssignments.orderId, orderId), inArray(deliveryAssignments.status, ["accepted", "completed"])))
    .orderBy(desc(deliveryAssignments.id))
    .limit(1);
  const history = await db.select().from(orderStatusHistory).where(eq(orderStatusHistory.orderId, orderId)).orderBy(asc(orderStatusHistory.id));
  const path = await db.select({ lat: deliveryPartnerLocations.lat, lng: deliveryPartnerLocations.lng }).from(deliveryPartnerLocations).where(eq(deliveryPartnerLocations.orderId, orderId)).orderBy(desc(deliveryPartnerLocations.id)).limit(100);
  let etaMins: number | null = o.etaMins;
  if (a?.lat && a.lng && ["out_for_delivery", "arrived_at_customer"].includes(o.status)) {
    const r = await roadProvider().route({ lat: Number(a.lat), lng: Number(a.lng) }, { lat: Number(o.deliveryLat), lng: Number(o.deliveryLng) });
    etaMins = r.minutes;
  }
  return {
    order: o,
    vendor: v ? { ...v, lat: Number(v.lat), lng: Number(v.lng) } : null,
    // The number is there while the order is on its way, so that both can call each other, and gone afterwards.
    partner: a ? { name: a.partnerName.split(" ")[0], phone: a.status === "accepted" ? a.phone : null, vehicle: a.vehicle, rating: a.rating, lat: a.lat ? Number(a.lat) : null, lng: a.lng ? Number(a.lng) : null, lastSeenAt: a.seen } : null,
    history,
    path: path.reverse().map((pt) => ({ lat: Number(pt.lat), lng: Number(pt.lng) })),
    etaMins,
  };
}
