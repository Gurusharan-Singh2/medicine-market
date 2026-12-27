/**
 * Refill reminders. A product bought on two or more days is "regular": how fast the customer uses it is worked out from
 * the earlier orders, which tells when the last one will finish. Nothing is ordered or charged by itself: the customer
 * gets a reminder and orders with one tap. Reminders go out only for products the customer switched them on for.
 */
import { db, orderItems, orders, productCategories, products, refillPreferences, refillSubscriptions, users, SHOP_SECTION } from "@medical/database";
import { and, asc, desc, eq, gt, gte, inArray, isNull, notInArray, or, sql } from "drizzle-orm";
import { cartLines, getOrCreateCart, MAX_QTY, setCartQty } from "./cart";
import { availability, listCategories } from "./catalogue";
import { badRequest } from "./errors";
import { describeError, logger } from "./logger";
import { notify, type Channel } from "./notifications";
import { getSetting } from "./settings";

const DAY = 86_400_000;
export const MIN_CYCLE = 3;
export const MAX_CYCLE = 180;
/** A customer who starts a reminder after one order gets this until there are two orders to work with. */
const FIRST_GUESS = 30;

/** Day in the business time zone (YYYY-MM-DD). */
export const dayOf = (d: Date, timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone }).format(d);
const plusDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);

export interface Purchase {
  day: string;
  qty: number;
}

export interface RefillEstimate {
  /** Days the last order lasts. */
  cycleDays: number;
  finishOn: string;
  lastDay: string;
  lastQty: number;
  /** Worked out from at least two orders. */
  regular: boolean;
}

/**
 * Use per day = everything bought before the last order ÷ the days it lasted. Example: 2 strips on 1 March and 2 strips on
 * 31 March is 2 strips in 30 days; an order of 4 strips then lasts 60 days. The last 6 purchases count, so it follows a changed dose.
 */
export function estimateRefill(purchases: Purchase[], customDays?: number | null): RefillEstimate | null {
  const perDay = new Map<string, number>();
  for (const p of purchases) if (p.qty > 0) perDay.set(p.day, (perDay.get(p.day) ?? 0) + p.qty);
  const days = [...perDay].map(([day, qty]) => ({ day, qty })).sort((a, b) => a.day.localeCompare(b.day)).slice(-6);
  const last = days.at(-1);
  if (!last) return null;
  const span = daysBetween(days[0]!.day, last.day);
  const used = days.slice(0, -1).reduce((s, d) => s + d.qty, 0);
  // Two orders within a few days are a forgotten item, not regular use.
  const regular = days.length >= 2 && span / (days.length - 1) >= MIN_CYCLE + 2;
  const guess = regular ? Math.round((last.qty * span) / used) : FIRST_GUESS;
  const cycleDays = Math.min(MAX_CYCLE, Math.max(MIN_CYCLE, customDays ?? guess));
  return { cycleDays, finishOn: plusDays(last.day, cycleDays), lastDay: last.day, lastQty: last.qty, regular };
}

/** 0: nothing to send, 1: first reminder, 2: last reminder. */
export function reminderStage(e: { finishOn: string }, today: string, sent: { remindedFor: string | null; remindedStage: number }, cfg: { daysBefore: number; lastDaysBefore: number }): 0 | 1 | 2 {
  const left = daysBetween(today, e.finishOn);
  // Long finished: the customer stopped or buys elsewhere, so leave them alone.
  if (left > cfg.daysBefore || left < -7) return 0;
  const stage = left <= cfg.lastDaysBefore ? 2 : 1;
  return sent.remindedFor === e.finishOn && sent.remindedStage >= stage ? 0 : stage;
}

const NOT_BOUGHT = ["pending_payment", "cancelled", "delivery_failed", "returned_to_vendor"] as const;
/** Bought once and used for years, or nobody's business on a phone screen: never suggested. */
const NOT_REGULAR_FORMS = ["Device", "Test Kit", "Condom"];
const PRIVATE_CATEGORY = "sexual-wellness";

async function privateCategoryIds() {
  const all = await listCategories();
  const root = all.find((c) => c.slug === PRIVATE_CATEGORY);
  return root ? all.filter((c) => c.id === root.id || c.parentId === root.id).map((c) => c.id) : [];
}

/** Products that can have a reminder. */
async function refillable() {
  const hidden = await privateCategoryIds();
  return and(
    eq(products.active, true),
    eq(products.sectionId, SHOP_SECTION),
    eq(products.restricted, false),
    notInArray(products.form, NOT_REGULAR_FORMS),
    hidden.length ? notInArray(products.categoryId, hidden) : undefined,
    hidden.length ? sql`NOT EXISTS (SELECT 1 FROM ${productCategories} WHERE ${productCategories.productId} = ${products.id} AND ${inArray(productCategories.categoryId, hidden)})` : undefined,
  );
}

/** Purchases of these customers in the last year, by "user:product". An order that is still on its way counts too. */
async function purchasesOf(userIds: number[], productIds?: number[]) {
  const out = new Map<string, Purchase[]>();
  if (!userIds.length || productIds?.length === 0) return out;
  const { timeZone } = await getSetting("service");
  const rows = await db
    .select({ userId: orders.userId, productId: orderItems.productId, qty: orderItems.qty, at: sql<Date>`COALESCE(${orders.deliveredAt}, ${orders.createdAt})`.mapWith(orders.createdAt) })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .innerJoin(products, eq(products.id, orderItems.productId))
    .where(and(inArray(orders.userId, userIds), productIds ? inArray(orderItems.productId, productIds) : undefined, notInArray(orders.status, [...NOT_BOUGHT]), gte(orders.createdAt, new Date(Date.now() - 365 * DAY)), await refillable()));
  for (const r of rows) {
    const k = `${r.userId}:${r.productId}`;
    out.set(k, [...(out.get(k) ?? []), { day: dayOf(r.at, timeZone), qty: r.qty }]);
  }
  return out;
}

export interface CustomerRefill extends RefillEstimate {
  productId: number;
  name: string;
  slug: string;
  packSize: string;
  form: string;
  imageUrl: string | null;
  rxRequired: boolean;
  /** The reminder is on. */
  active: boolean;
  customDays: number | null;
  daysLeft: number;
}

/** Everything on the customer's refill page: products with a reminder, then regular ones, then other products bought before. */
export async function customerRefills(userId: number): Promise<CustomerRefill[]> {
  const [bought, subs, { timeZone }] = await Promise.all([purchasesOf([userId]), db.select().from(refillSubscriptions).where(eq(refillSubscriptions.userId, userId)), getSetting("service")]);
  const ids = [...bought.keys()].map((k) => Number(k.split(":")[1]));
  if (!ids.length) return [];
  const rows = await db.select({ productId: products.id, name: products.name, slug: products.slug, packSize: products.packSize, form: products.form, imageUrl: products.imageUrl, rxRequired: products.rxRequired }).from(products).where(inArray(products.id, ids));
  const sub = new Map(subs.map((s) => [s.productId, s]));
  const today = dayOf(new Date(), timeZone);
  return rows
    .flatMap((p) => {
      const s = sub.get(p.productId);
      const e = estimateRefill(bought.get(`${userId}:${p.productId}`) ?? [], s?.cycleDays);
      return e ? [{ ...p, ...e, active: !!s?.active, customDays: s?.cycleDays ?? null, daysLeft: daysBetween(today, e.finishOn) }] : [];
    })
    .sort((a, b) => Number(b.active) - Number(a.active) || Number(b.regular) - Number(a.regular) || a.daysLeft - b.daysLeft);
}

/** Regular, and bought recently enough to still be in use. */
export const isCurrent = (r: Pick<CustomerRefill, "regular" | "daysLeft">) => r.regular && r.daysLeft > -45;

export async function setRefill(userId: number, productId: number, v: { active: boolean; cycleDays?: number | null }) {
  if (v.active && !(await purchasesOf([userId], [productId])).size) throw badRequest("Reminders are for items you have ordered before");
  const set = { active: v.active, ...(v.cycleDays !== undefined ? { cycleDays: v.cycleDays } : {}) };
  if (v.active) await db.insert(refillSubscriptions).values({ userId, productId, ...set }).onDuplicateKeyUpdate({ set });
  else await db.update(refillSubscriptions).set(set).where(and(eq(refillSubscriptions.userId, userId), eq(refillSubscriptions.productId, productId)));
}

export type RefillChannels = Record<Channel, boolean>;
export const DEFAULT_CHANNELS: RefillChannels = { push: true, sms: true, email: false, whatsapp: false };

export async function refillPreferencesOf(userId: number): Promise<RefillChannels & { discountPct: number }> {
  const [p] = await db.select().from(refillPreferences).where(eq(refillPreferences.userId, userId)).limit(1);
  return p ? { push: p.push, sms: p.sms, email: p.email, whatsapp: p.whatsapp, discountPct: Number(p.discountPct) } : { ...DEFAULT_CHANNELS, discountPct: 0 };
}

export async function setRefillChannels(userId: number, c: RefillChannels) {
  await db.insert(refillPreferences).values({ userId, ...c }).onDuplicateKeyUpdate({ set: c });
}

export async function setRefillDiscount(userId: number, pct: number) {
  const discountPct = pct.toFixed(2);
  await db.insert(refillPreferences).values({ userId, discountPct }).onDuplicateKeyUpdate({ set: { discountPct } });
}

/** The customer's discount and the products it applies to. Checkout must work without this feature, so problems give no discount. */
export async function refillDiscount(userId: number | null | undefined): Promise<{ pct: number; productIds: Set<number> } | null> {
  if (!userId) return null;
  try {
    const rows = await db
      .select({ pct: refillPreferences.discountPct, productId: refillSubscriptions.productId })
      .from(refillPreferences)
      .innerJoin(refillSubscriptions, and(eq(refillSubscriptions.userId, refillPreferences.userId), eq(refillSubscriptions.active, true)))
      .where(and(eq(refillPreferences.userId, userId), gt(refillPreferences.discountPct, "0")));
    return rows.length ? { pct: Number(rows[0]!.pct), productIds: new Set(rows.map((r) => r.productId)) } : null;
  } catch (e) {
    logger.warn({ err: describeError(e) }, "refill discount not available");
    return null;
  }
}

/** One tap: puts the usual quantity of these products in the cart. A second tap does not add them again. */
export async function refillToCart(userId: number, productIds: number[]) {
  const bought = await purchasesOf([userId], productIds);
  const avail = await availability(productIds);
  const { cartId } = await getOrCreateCart(userId, null);
  const now = new Map((await cartLines(cartId)).map((l) => [l.productId, l.qty]));
  let added = 0;
  for (const id of new Set(productIds)) {
    const e = estimateRefill(bought.get(`${userId}:${id}`) ?? []);
    if (!e || !avail.has(id)) continue;
    await setCartQty(cartId, id, Math.min(MAX_QTY, Math.max(now.get(id) ?? 0, e.lastQty)));
    added++;
  }
  return { added, skipped: new Set(productIds).size - added };
}

const whenText = (left: number) => (left <= 0 ? "now" : left === 1 ? "tomorrow" : `in about ${left} days`);

/**
 * Daily job: one message per customer, however many products are due. Safe to run twice: a reminder is marked as sent
 * before it goes out, and only the run that marked it sends it. Product names stay out of the messages, because they
 * show on locked phones.
 */
export async function runRefillReminders(now = new Date()): Promise<{ customers: number; products: number; invited: number }> {
  const result = { customers: 0, products: 0, invited: 0 };
  const [cfg, { timeZone }] = await Promise.all([getSetting("refills"), getSetting("service")]);
  if (!cfg.enabled) return result;
  const today = dayOf(now, timeZone);
  for (let after = 0; ; ) {
    const page = await db
      .select({ userId: refillSubscriptions.userId })
      .from(refillSubscriptions)
      .innerJoin(users, eq(users.id, refillSubscriptions.userId))
      .where(and(eq(refillSubscriptions.active, true), eq(users.status, "active"), gt(refillSubscriptions.userId, after)))
      .groupBy(refillSubscriptions.userId)
      .orderBy(asc(refillSubscriptions.userId))
      .limit(200);
    if (!page.length) break;
    const ids = page.map((p) => p.userId);
    after = ids.at(-1)!;
    const [subs, bought] = await Promise.all([db.select().from(refillSubscriptions).where(and(inArray(refillSubscriptions.userId, ids), eq(refillSubscriptions.active, true))), purchasesOf(ids)]);
    const estimateOf = (s: (typeof subs)[number]) => estimateRefill(bought.get(`${s.userId}:${s.productId}`) ?? [], s.cycleDays);
    const stageOf = (s: (typeof subs)[number]) => {
      const e = estimateOf(s);
      return e ? reminderStage(e, today, s, cfg) : 0;
    };
    for (const userId of ids) {
      if (!subs.some((x) => x.userId === userId && stageOf(x) > 0)) continue;
      // All products of one customer are claimed together, with their rows locked: when the job runs twice at once, the
      // second run waits here, finds nothing left to do, and the customer gets one message instead of two.
      const claimed = await db.transaction(async (tx) => {
        const mine = await tx.select().from(refillSubscriptions).where(and(eq(refillSubscriptions.userId, userId), eq(refillSubscriptions.active, true))).orderBy(asc(refillSubscriptions.id)).for("update");
        const finish: string[] = [];
        for (const s of mine) {
          const stage = stageOf(s);
          if (!stage) continue;
          const { finishOn } = estimateOf(s)!;
          await tx.update(refillSubscriptions).set({ remindedFor: finishOn, remindedStage: stage }).where(eq(refillSubscriptions.id, s.id));
          finish.push(finishOn);
        }
        return finish;
      });
      const due = claimed.length;
      const left = Math.min(...claimed.map((day) => daysBetween(today, day)));
      if (!due) continue;
      const p = await refillPreferencesOf(userId);
      const channels = (["push", "sms", "email", "whatsapp"] as const).filter((c) => p[c]);
      await notify(userId, "refill_due", { when: whenText(left) }, "/account/refills", { channels, direct: true });
      result.customers++;
      result.products += due;
    }
  }
  result.invited = await inviteRegulars();
  return result;
}

/** Tells customers with regular products about reminders: once, and only inside the site. */
async function inviteRegulars(): Promise<number> {
  const rows = await db
    .select({ userId: orders.userId })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .innerJoin(users, eq(users.id, orders.userId))
    .leftJoin(refillPreferences, eq(refillPreferences.userId, orders.userId))
    .where(and(eq(users.status, "active"), isNull(refillPreferences.invitedAt), notInArray(orders.status, [...NOT_BOUGHT]), gte(orders.createdAt, new Date(Date.now() - 180 * DAY)), sql`NOT EXISTS (SELECT 1 FROM ${refillSubscriptions} WHERE ${refillSubscriptions.userId} = ${orders.userId})`))
    .groupBy(orders.userId, orderItems.productId)
    .having(sql`COUNT(DISTINCT DATE(${orders.createdAt})) >= 2`)
    .limit(1000);
  let invited = 0;
  for (const userId of new Set(rows.map((r) => r.userId))) {
    if (!(await customerRefills(userId)).some(isCurrent)) continue;
    // Only the run that sets the date sends the invitation.
    await db.insert(refillPreferences).values({ userId }).onDuplicateKeyUpdate({ set: { userId } });
    const [r] = await db.update(refillPreferences).set({ invitedAt: new Date() }).where(and(eq(refillPreferences.userId, userId), isNull(refillPreferences.invitedAt)));
    if (r.affectedRows !== 1) continue;
    await notify(userId, "refill_invite", {}, "/account/refills");
    invited++;
  }
  return invited;
}

/** Customers for the admin page: how much they order and which discount they get. No product names. */
export async function refillCustomers(q = "", limit = 50) {
  const term = `%${q.trim().replace(/[%_]/g, "")}%`;
  const reminders = sql<number>`(SELECT COUNT(*) FROM ${refillSubscriptions} WHERE ${refillSubscriptions.userId} = ${users.id} AND ${refillSubscriptions.active} = 1)`;
  const delivered = and(eq(orders.userId, users.id), eq(orders.status, "delivered"));
  return db
    .select({ id: users.id, name: users.name, phone: users.phone, email: users.email, reminders, orders: sql<number>`COUNT(${orders.id})`, spent: sql<string>`COALESCE(SUM(${orders.total}), 0)`, discountPct: sql<string>`COALESCE(MAX(${refillPreferences.discountPct}), 0)` })
    .from(users)
    .leftJoin(orders, delivered)
    .leftJoin(refillPreferences, eq(refillPreferences.userId, users.id))
    .where(and(eq(users.role, "customer"), eq(users.status, "active"), q.trim() ? or(sql`${users.name} LIKE ${term}`, sql`${users.phone} LIKE ${term}`, sql`${users.email} LIKE ${term}`) : sql`(EXISTS (SELECT 1 FROM ${refillSubscriptions} WHERE ${refillSubscriptions.userId} = ${users.id} AND ${refillSubscriptions.active} = 1) OR ${refillPreferences.discountPct} > 0)`))
    .groupBy(users.id)
    .orderBy(desc(sql`COUNT(${orders.id})`), asc(users.id))
    .limit(limit)
    .then((rows) => rows.map((r) => ({ ...r, reminders: Number(r.reminders), orders: Number(r.orders), spent: Number(r.spent), discountPct: Number(r.discountPct) })));
}
