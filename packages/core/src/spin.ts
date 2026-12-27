/**
 * Spin the wheel: every order gives one spin, every spin wins, and the server picks the gift. A gift belongs to one
 * customer, starts when the order that gave it is delivered (a cancelled order gives nothing) and works once.
 */
import { randomInt } from "node:crypto";
import { db, orders, settings, spinGifts, type OrderStatus } from "@medical/database";
import { and, asc, desc, eq, gt, gte, isNull, sql } from "drizzle-orm";
import { humanCode } from "./codes";
import { conflict } from "./errors";
import type { CouponLike, GiftLike } from "./fees";
import { fromPaise, toPaise } from "./money";
import { getSetting, type SpinGift, type SpinSettings } from "./settings";

const NO_SPIN: OrderStatus[] = ["pending_payment", "cancelled", "delivery_failed", "returned_to_vendor"];

export interface WonGift extends CouponLike {
  id: number;
  code: string;
  kind: SpinGift["kind"];
  expiresAt: Date;
  used: boolean;
  /** The order was delivered, so the gift can be used. */
  started: boolean;
}

/** A gift on the wheel, as the customer sees it; `chance` is the real chance in percent. */
export type WheelGift = Pick<SpinGift, "id" | "kind" | "type" | "value" | "maxDiscount" | "minOrder" | "chance">;

export interface SpinState {
  /** Gifts on the wheel while the spin is open. */
  gifts: WheelGift[];
  won: WonGift | null;
}

type SpinOrder = Pick<typeof orders.$inferSelect, "id" | "userId" | "status" | "itemsTotal" | "createdAt">;

const wonColumns = { id: spinGifts.id, code: spinGifts.code, kind: spinGifts.kind, type: spinGifts.type, value: spinGifts.value, maxDiscount: spinGifts.maxDiscount, minOrder: spinGifts.minOrder, expiresAt: spinGifts.expiresAt, usedOrderId: spinGifts.usedOrderId };

/** The most a gift can cost, in ₹. */
export const giftCost = (g: SpinGift, maxDeliveryFee: number) => (g.kind === "free_delivery" ? maxDeliveryFee : g.type === "flat" ? g.value : g.maxDiscount);

/** Gifts still inside their monthly limit and the monthly budget, with the chances of what is left scaled to 100%. */
export function openGifts(s: Pick<SpinSettings, "gifts" | "monthlyBudget">, month: { cost: number; counts: Map<string, number> }, maxDeliveryFee: number): SpinGift[] {
  const left = s.gifts.filter((g) => g.chance > 0 && (g.monthlyLimit === null || (month.counts.get(g.id) ?? 0) < g.monthlyLimit) && month.cost + giftCost(g, maxDeliveryFee) <= s.monthlyBudget);
  const sum = left.reduce((n, g) => n + g.chance, 0);
  return left.map((g) => ({ ...g, chance: Math.round((g.chance / sum) * 1000) / 10 }));
}

/** Picks by chance; `roll` is from 0 up to (not including) 1. */
export function pickGift<G extends { chance: number }>(gifts: G[], roll: number): number {
  let at = roll * gifts.reduce((n, g) => n + g.chance, 0);
  for (let i = 0; i < gifts.length; i++) if ((at -= gifts[i]!.chance) < 0) return i;
  return gifts.length - 1;
}

/** First moment of the current month in the business time zone (India has no summer time). */
export function monthStart(now = new Date()) {
  const [y, m] = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit" }).format(now).split("-");
  return new Date(`${y}-${m}-01T00:00:00+05:30`);
}

/** Until migration 0008 has run there are no gifts, and cart, checkout and cancelling must still work. */
export function withoutTable<T>(fallback: T) {
  return (e: unknown): T => {
    const code = (x: unknown) => (x as { code?: string } | null)?.code;
    if (code(e) === "ER_NO_SUCH_TABLE" || code((e as { cause?: unknown } | null)?.cause) === "ER_NO_SUCH_TABLE") return fallback;
    throw e;
  };
}

type Exec = Pick<typeof db, "select">;

/** What this month's gifts cost at most. Gifts of cancelled orders and unused expired ones cost nothing. */
async function monthSoFar(exec: Exec) {
  const rows = await exec
    .select({
      key: spinGifts.giftKey,
      n: sql<string>`COUNT(*)`,
      used: sql<string>`SUM(${spinGifts.usedOrderId} IS NOT NULL)`,
      given: sql<string>`COALESCE(SUM(${spinGifts.usedCost}), 0)`,
      cost: sql<string>`COALESCE(SUM(CASE WHEN ${spinGifts.usedOrderId} IS NOT NULL THEN ${spinGifts.usedCost} WHEN ${spinGifts.expiresAt} <= ${new Date()} OR ${orders.status} = 'cancelled' THEN 0 ELSE ${spinGifts.maxCost} END), 0)`,
    })
    .from(spinGifts)
    .innerJoin(orders, eq(orders.id, spinGifts.orderId))
    .where(gte(spinGifts.createdAt, monthStart()))
    .groupBy(spinGifts.giftKey);
  const sum = (k: "n" | "used" | "given" | "cost") => rows.reduce((a, r) => a + Number(r[k]), 0);
  return { counts: new Map(rows.map((r) => [r.key, Number(r.n)])), cost: sum("cost"), spins: sum("n"), used: sum("used"), given: sum("given") };
}

export async function spinStats() {
  const { spins, used, given, cost } = await monthSoFar(db).catch(withoutTable({ spins: 0, used: 0, given: 0, cost: 0 }));
  return { spins, used, given, cost };
}

const allowed = (s: SpinSettings, o: SpinOrder) => s.enabled && !!s.since && o.createdAt >= new Date(s.since) && !NO_SPIN.includes(o.status) && toPaise(o.itemsTotal) >= s.minOrder * 100;

async function wonFor(exec: Exec, o: SpinOrder): Promise<WonGift | null> {
  const [g] = await exec.select(wonColumns).from(spinGifts).where(eq(spinGifts.orderId, o.id)).limit(1);
  if (!g) return null;
  const { usedOrderId, ...rest } = g;
  return { ...rest, used: usedOrderId !== null, started: o.status === "delivered" };
}

const forCustomer = ({ id, kind, type, value, maxDiscount, minOrder, chance }: SpinGift): WheelGift => ({ id, kind, type, value, maxDiscount, minOrder, chance });

/** The wheel of an order for its customer: open, already won, or null when there is none. */
export async function spinState(o: SpinOrder): Promise<SpinState | null> {
  if (NO_SPIN.includes(o.status)) return null;
  const won = await wonFor(db, o).catch(withoutTable(undefined));
  if (won === undefined) return null;
  if (won) return { gifts: [], won };
  const s = await getSetting("spin");
  if (!allowed(s, o)) return null;
  const gifts = openGifts(s, await monthSoFar(db), (await getSetting("checkout")).deliveryFee.maxFee);
  return gifts.length ? { gifts: gifts.map(forCustomer), won: null } : null;
}

/** Spins the wheel of an order. A second call returns the same gift. `index` is the place of the gift in `gifts`. */
export async function spinWheel(o: SpinOrder): Promise<{ gifts: WheelGift[]; index: number; won: WonGift }> {
  const [s, checkout] = [await getSetting("spin"), await getSetting("checkout")];
  return db.transaction(async (tx) => {
    // One spin at a time, so that the limits and the budget hold when many customers spin together.
    await tx.select({ key: settings.key }).from(settings).where(eq(settings.key, "spin")).for("update");
    const before = await wonFor(tx, o);
    if (before) return { gifts: [], index: -1, won: before };
    const gifts = allowed(s, o) ? openGifts(s, await monthSoFar(tx), checkout.deliveryFee.maxFee) : [];
    if (!gifts.length) throw conflict("There is no spin for this order any more");
    const index = pickGift(gifts, randomInt(0, 1_000_000) / 1_000_000);
    const g = gifts[index]!;
    await tx.insert(spinGifts).values({
      userId: o.userId,
      orderId: o.id,
      code: humanCode("SPIN", 7),
      giftKey: g.id,
      kind: g.kind,
      type: g.type,
      value: g.value.toFixed(2),
      maxDiscount: g.kind !== "free_delivery" && g.type === "percent" ? g.maxDiscount.toFixed(2) : null,
      minOrder: g.minOrder.toFixed(2),
      maxCost: giftCost(g, checkout.deliveryFee.maxFee).toFixed(2),
      expiresAt: new Date(Date.now() + s.validDays * 86_400_000),
    });
    return { gifts: gifts.map(forCustomer), index, won: (await wonFor(tx, o))! };
  });
}

export type ActiveGift = Omit<WonGift, "used" | "started">;

/** Gifts the customer can use now, the ones that end first at the top. */
export async function activeGifts(userId?: number | null): Promise<ActiveGift[]> {
  if (!userId) return [];
  const rows = await db
    .select(wonColumns)
    .from(spinGifts)
    .innerJoin(orders, eq(orders.id, spinGifts.orderId))
    .where(and(eq(spinGifts.userId, userId), isNull(spinGifts.usedOrderId), gt(spinGifts.expiresAt, new Date()), eq(orders.status, "delivered")))
    .orderBy(asc(spinGifts.expiresAt), desc(spinGifts.id))
    .limit(50)
    .catch(withoutTable([]));
  return rows.map(({ usedOrderId: _, ...g }) => g);
}

export const autoGifts = (gifts: ActiveGift[]) => gifts.filter((g): g is ActiveGift & GiftLike => g.kind !== "coupon");

/** A gift that applies by itself, as the cart shows it. */
export interface GiftOffer extends Omit<ActiveGift, "code"> {
  /** applied: in this total. later: the customer keeps it for another order. add: the cart is too small, `gap` ₹ more. */
  state: "applied" | "later" | "add";
  gap: string;
}

/** Gifts to show in the cart: the applied ones, the ones kept for later, and otherwise the one closest to being usable. */
export function giftOffers(gifts: ReturnType<typeof autoGifts>, itemsTotal: number, applied: number[], later: number[]): GiftOffer[] {
  const all = gifts.map(({ code: _, ...g }) => {
    const missing = Math.max(0, toPaise(g.minOrder) - itemsTotal);
    return { ...g, gap: fromPaise(missing), missing, state: applied.includes(g.id) ? ("applied" as const) : later.includes(g.id) ? ("later" as const) : missing > 0 ? ("add" as const) : null };
  });
  const show = all.filter((g) => g.state === "applied" || g.state === "later");
  const next = all.filter((g) => g.state === "add" && !show.some((x) => x.kind === g.kind)).sort((a, b) => a.missing - b.missing)[0];
  return [...show, ...(next ? [next] : [])].slice(0, 4).map(({ missing: _, state, ...g }) => ({ ...g, state: state! }));
}
