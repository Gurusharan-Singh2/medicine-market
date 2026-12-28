/**
 * Payments: provider-agnostic with Admin-controlled Dev / Live toggle (settings.payments).
 * - Dev mode: creates "mock" payments (no real money moves; simulate success/failure buttons).
 * - Live + Direct UPI: creates "upi_direct" payments with dynamic QR + GPay/PhonePe/Paytm intent + UTR proof.
 * - Live + Razorpay: creates real Razorpay orders when RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET are configured.
 * Card data never touches our servers — customers pay on the provider's hosted checkout.
 * Webhooks are signature-verified and processed idempotently (payment_webhook_events primary key).
 */
import { db, labBookings, orders, paymentWebhookEvents, payments, refunds } from "@medical/database";
import { and, desc, eq, inArray, type SQL } from "drizzle-orm";
import { audit, type Actor } from "./audit";
import { hmac, randomToken, safeEqual } from "./crypto";
import { badRequest, conflict, notFound, unauthorized } from "./errors";
import { postLedger } from "./ledger";
import { fromPaise, toPaise } from "./money";
import { notify } from "./notifications";
import { getSetting } from "./settings";

export const hasRazorpayKeys = () => !!(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);

export function paymentProvider(): "mock" | "razorpay" {
  return hasRazorpayKeys() ? "razorpay" : "mock";
}

export async function paymentConfigStatus() {
  const cfg = await getSetting("payments");
  return {
    razorpay: hasRazorpayKeys(),
    upiDirect: /^[\w.\-]{2,}@[\w.\-]{2,}$/i.test((cfg.upiId ?? "").trim()),
    mode: cfg.mode,
    provider: cfg.provider,
  };
}

function webhookSecret(provider?: string) {
  if (provider === "razorpay" && process.env.RAZORPAY_WEBHOOK_SECRET) {
    return process.env.RAZORPAY_WEBHOOK_SECRET;
  }
  return process.env.PAYMENT_WEBHOOK_SECRET ?? process.env.RAZORPAY_WEBHOOK_SECRET ?? "dev-mock-webhook-secret";
}

export function buildUpiUri({ upiId, upiName, amount, note }: { upiId: string; upiName: string; amount: string; note: string }) {
  const params = new URLSearchParams({
    pa: upiId.trim(),
    pn: upiName.trim() || "Nearwell",
    am: Number(amount).toFixed(2),
    cu: "INR",
    tn: note.slice(0, 50),
  });
  return `upi://pay?${params.toString()}`;
}

export async function createPayment(refType: "order" | "lab_booking" | "appointment", refId: number, userId: number, amount: string, method: "upi" | "card" | "netbanking") {
  const idempotencyKey = `${refType}:${refId}:${amount}`;
  const [existing] = await db.select().from(payments).where(eq(payments.idempotencyKey, idempotencyKey)).limit(1);
  if (existing) return existing;

  const cfg = await getSetting("payments");
  let provider: "mock" | "upi_direct" | "razorpay" = "mock";
  let providerOrderId = `mock_order_${randomToken(12)}`;

  if (cfg.mode === "live") {
    if (cfg.provider === "razorpay" && hasRazorpayKeys()) {
      provider = "razorpay";
      const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
      const res = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
        body: JSON.stringify({ amount: toPaise(amount), currency: "INR", receipt: idempotencyKey, notes: { refType, refId: String(refId) } }),
      });
      if (!res.ok) throw badRequest("Payment gateway error. Please try again.");
      providerOrderId = ((await res.json()) as { id: string }).id;
    } else if (method === "upi" || cfg.provider === "upi_direct") {
      provider = "upi_direct";
      providerOrderId = `upi_${randomToken(10)}`;
    } else {
      throw badRequest("Card / NetBanking requires Razorpay keys. Please choose UPI or Cash on delivery.");
    }
  }

  await db.insert(payments).values({ refType, refId, userId, amount, method, provider, providerOrderId, status: "created", idempotencyKey });
  const [row] = await db.select().from(payments).where(eq(payments.idempotencyKey, idempotencyKey)).limit(1);
  return row!;
}

export function signWebhook(body: string, provider?: string) {
  return hmac(webhookSecret(provider), body);
}

export function verifyWebhookSignature(body: string, signature: string | null, provider?: string) {
  return !!signature && safeEqual(signWebhook(body, provider), signature);
}

interface WebhookPayload {
  id: string;
  type: "payment.captured" | "payment.failed";
  providerOrderId: string;
  providerPaymentId: string;
  amount: string;
}

/** Normalises Razorpay/mock webhook bodies, verifies the signature, then applies the event exactly once. */
export async function handleWebhook(rawBody: string, signature: string | null) {
  const body = JSON.parse(rawBody) as Record<string, unknown>;
  const isRazorpay = typeof body.event === "string";
  const prov = isRazorpay ? "razorpay" : "mock";
  if (!verifyWebhookSignature(rawBody, signature, prov)) throw unauthorized("Invalid webhook signature");
  let evt: WebhookPayload;
  if (isRazorpay) {
    // Razorpay format
    const ent = (body.payload as { payment?: { entity?: Record<string, unknown> } })?.payment?.entity ?? {};
    evt = {
      id: String((body as { id?: string }).id ?? `${ent.id}:${body.event}`),
      type: body.event === "payment.captured" ? "payment.captured" : "payment.failed",
      providerOrderId: String(ent.order_id),
      providerPaymentId: String(ent.id),
      amount: fromPaise(Number(ent.amount)),
    };
  } else evt = body as unknown as WebhookPayload;

  try {
    await db.insert(paymentWebhookEvents).values({ id: evt.id, provider: prov, type: evt.type, payload: body });
  } catch {
    return { duplicate: true };
  }
  const [p] = await db.select().from(payments).where(eq(payments.providerOrderId, evt.providerOrderId)).limit(1);
  if (!p) throw notFound("Payment not found");
  if (evt.type === "payment.captured") {
    if (toPaise(evt.amount) !== toPaise(p.amount)) throw conflict("Amount mismatch");
    if (p.status !== "paid") {
      await db.transaction(async (tx) => {
        await tx.update(payments).set({ status: "paid", providerPaymentId: evt.providerPaymentId }).where(eq(payments.id, p.id));
        if (p.refType === "order") await tx.update(orders).set({ paymentStatus: "paid" }).where(eq(orders.id, p.refId));
        if (p.refType === "lab_booking") await tx.update(labBookings).set({ paymentStatus: "paid", status: "confirmed" }).where(eq(labBookings.id, p.refId));
      });
      if (p.refType === "order") {
        const { releaseToFulfilment } = await import("./orders");
        const [o] = await db.select({ status: orders.status }).from(orders).where(eq(orders.id, p.refId)).limit(1);
        if (o?.status === "pending_payment") await releaseToFulfilment(p.refId);
        await refundIfCancelled(null, p.refId, o?.status);
      }
    }
  } else {
    await db.update(payments).set({ status: "failed", providerPaymentId: evt.providerPaymentId }).where(and(eq(payments.id, p.id), eq(payments.status, "created")));
    if (p.refType === "order") await db.update(orders).set({ paymentStatus: "failed" }).where(and(eq(orders.id, p.refId), eq(orders.paymentStatus, "pending")));
    if (p.refType === "lab_booking") await db.update(labBookings).set({ paymentStatus: "failed" }).where(eq(labBookings.id, p.refId));
  }
  await db.update(paymentWebhookEvents).set({ processedAt: new Date() }).where(eq(paymentWebhookEvents.id, evt.id));
  return { ok: true, refType: p.refType, refId: p.refId };
}

/** Sandbox / Dev payment mode only: simulates the provider calling our webhook after the customer pays or fails. */
export async function mockComplete(providerOrderId: string, outcome: "success" | "failure") {
  const [p] = await db.select().from(payments).where(eq(payments.providerOrderId, providerOrderId)).limit(1);
  if (!p) throw notFound("Payment not found");
  if (p.provider !== "mock") throw badRequest("Simulated payments are only allowed in Dev payment mode");
  const body = JSON.stringify({ id: `evt_${randomToken(10)}`, type: outcome === "success" ? "payment.captured" : "payment.failed", providerOrderId, providerPaymentId: `mock_pay_${randomToken(10)}`, amount: p.amount });
  return handleWebhook(body, signWebhook(body, "mock"));
}

/** Direct UPI: saves the customer's 12-digit UTR / Transaction ID for Admin verification. */
export async function submitUpiUtr(providerOrderId: string, userId: number, rawUtr: string) {
  const utr = rawUtr.trim().replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z0-9]{10,22}$/.test(utr)) throw badRequest("Please enter a valid 12-digit UTR / Transaction ID.");
  const [p] = await db.select().from(payments).where(and(eq(payments.providerOrderId, providerOrderId), eq(payments.userId, userId))).limit(1);
  if (!p) throw notFound("Payment not found");
  if (p.provider !== "upi_direct") throw badRequest("UTR submission is only for Direct UPI payments.");
  if (p.status === "paid") throw conflict("This payment is already verified.");
  await db.update(payments).set({ providerPaymentId: `UTR:${utr}` }).where(eq(payments.id, p.id));
  return { ok: true, utr };
}

/** Admin 1-tap verification for Direct UPI (or pending online) orders. */
export async function markOrderPaid(actor: Actor | null, orderId: number, note?: string) {
  const [o] = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  if (!o) throw notFound("Order not found");
  if (["paid", "partially_refunded", "refunded"].includes(o.paymentStatus)) return { ok: true, alreadyPaid: true };
  const [p] = await db.select().from(payments).where(and(eq(payments.refType, "order"), eq(payments.refId, orderId))).limit(1);
  await db.transaction(async (tx) => {
    if (p) await tx.update(payments).set({ status: "paid", providerPaymentId: p.providerPaymentId ?? `MANUAL:${actor?.id ?? "admin"}` }).where(eq(payments.id, p.id));
    await tx.update(orders).set({ paymentStatus: "paid" }).where(eq(orders.id, orderId));
  });
  if (o.status === "pending_payment") {
    const { releaseToFulfilment } = await import("./orders");
    await releaseToFulfilment(orderId);
  }
  await audit(actor, "payment.mark_paid", "order", orderId, { amount: o.total, note, provider: p?.provider ?? "manual", ref: p?.providerPaymentId ?? null });
  await refundIfCancelled(actor, orderId, o.status);
  return { ok: true };
}

type Refund = typeof refunds.$inferSelect;
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const REFUND_FROM = ["paid", "partially_refunded"] as const;
const paise = (rows: { amount: string }[]) => rows.reduce((sum, r) => sum + toPaise(r.amount), 0);

/** The online payment of an order, locked so that two refunds can't be made at the same time. */
async function lockPayment(tx: Tx, where: SQL) {
  const [p] = await tx.select().from(payments).where(where).orderBy(desc(payments.id)).limit(1).for("update");
  return p;
}

/**
 * Notes that an online payment has to go back to the customer. No gateway sends money back by itself, so the refund stays
 * "requested" until an admin has sent it (completeRefund). `amount` null means everything that is left. Safe to call again.
 */
export async function refundOrder(actor: Actor | null, orderId: number, amount: string | null, reason: string): Promise<Refund | null> {
  const made = await db.transaction(async (tx) => {
    const p = await lockPayment(tx, and(eq(payments.refType, "order"), eq(payments.refId, orderId), inArray(payments.status, [...REFUND_FROM, "refunded"]))!);
    if (!p) return null;
    const rows = await tx.select().from(refunds).where(eq(refunds.paymentId, p.id)).orderBy(desc(refunds.id));
    const all = rows.filter((r) => r.status !== "failed");
    const left = toPaise(p.amount) - paise(all);
    if (left <= 0) return { refund: all[0] ?? null, isNew: false, provider: p.provider };
    const want = amount === null ? left : toPaise(amount);
    if (want > left) throw badRequest(`Only ₹${fromPaise(left)} of this payment is left to refund`);
    const idempotencyKey = `refund:order:${orderId}:${rows.length + 1}`;
    await tx.insert(refunds).values({ paymentId: p.id, amount: fromPaise(want), reason: reason.slice(0, 255), status: "requested", idempotencyKey, actorId: actor?.id ?? null });
    const [refund] = await tx.select().from(refunds).where(eq(refunds.idempotencyKey, idempotencyKey)).limit(1);
    return { refund: refund ?? null, isNew: true, provider: p.provider };
  });
  if (!made?.refund) return null;
  if (made.isNew) {
    await audit(actor, "payment.refund_requested", "order", orderId, { amount: made.refund.amount, reason, provider: made.provider });
    const [o] = await db.select({ code: orders.code, userId: orders.userId }).from(orders).where(eq(orders.id, orderId)).limit(1);
    if (o) await notify(o.userId, "refund_requested", { amount: made.refund.amount, code: o.code }, `/account/orders/${o.code}`);
  }
  return made.refund;
}

/** An admin has sent the money: only now the order counts as refunded, the ledger is posted and the customer is told. */
export async function completeRefund(actor: Actor, refundId: number, reference: string) {
  const ref = reference.trim();
  const [row] = await db.select({ paymentId: refunds.paymentId }).from(refunds).where(eq(refunds.id, refundId)).limit(1);
  if (!row) throw notFound("Refund not found");
  const done = await db.transaction(async (tx) => {
    const p = (await lockPayment(tx, eq(payments.id, row.paymentId)))!;
    const all = await tx.select().from(refunds).where(eq(refunds.paymentId, p.id));
    const r = all.find((x) => x.id === refundId)!;
    if (r.status !== "requested") throw conflict("This refund is already closed");
    const sent = `Sent, ref ${ref}`;
    await tx.update(refunds).set({ status: "processed", processedAt: new Date(), reason: `${r.reason.slice(0, 250 - sent.length)} · ${sent}` }).where(eq(refunds.id, r.id));
    const status = paise(all.filter((x) => x.status === "processed")) + toPaise(r.amount) >= toPaise(p.amount) ? "refunded" : "partially_refunded";
    await tx.update(payments).set({ status }).where(eq(payments.id, p.id));
    await tx.update(orders).set({ paymentStatus: status }).where(eq(orders.id, p.refId));
    await postLedger(tx, r.idempotencyKey, "refund", "order", p.refId, [
      { account: "refunds", debit: toPaise(r.amount), memo: r.reason },
      { account: "customer_payments", credit: toPaise(r.amount), memo: r.reason },
    ]);
    return { orderId: p.refId, amount: r.amount, provider: p.provider };
  });
  await audit(actor, "payment.refund_sent", "order", done.orderId, { refundId, amount: done.amount, reference: ref, provider: done.provider });
  const [o] = await db.select({ code: orders.code, userId: orders.userId }).from(orders).where(eq(orders.id, done.orderId)).limit(1);
  if (o) await notify(o.userId, "refund_processed", { amount: done.amount, code: o.code }, `/account/orders/${o.code}`);
  return { ok: true };
}

/** Refunds of these orders, newest first. */
export async function refundsOf(orderIds: number[]) {
  if (!orderIds.length) return [];
  return db.select({ id: refunds.id, orderId: payments.refId, amount: refunds.amount, status: refunds.status, processedAt: refunds.processedAt }).from(refunds).innerJoin(payments, eq(payments.id, refunds.paymentId)).where(and(eq(payments.refType, "order"), inArray(payments.refId, orderIds))).orderBy(desc(refunds.id));
}

/** Money that arrived for an order that is already cancelled has to go back. */
async function refundIfCancelled(actor: Actor | null, orderId: number, status: string | undefined) {
  if (status === "cancelled" || status === "returned_to_vendor") await refundOrder(actor, orderId, null, "Paid after the order was cancelled");
}
