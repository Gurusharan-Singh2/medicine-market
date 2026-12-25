/**
 * Payments: provider-agnostic. Development uses the "mock" sandbox gateway; Razorpay is supported when
 * RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET / RAZORPAY_WEBHOOK_SECRET are configured (docs/integrations.md).
 * Card data never touches our servers — customers pay on the provider's hosted checkout.
 * Webhooks are signature-verified and processed idempotently (payment_webhook_events primary key).
 */
import { db, labBookings, orders, paymentWebhookEvents, payments, refunds } from "@medical/database";
import { and, eq } from "drizzle-orm";
import { audit, type Actor } from "./audit";
import { hmac, randomToken, safeEqual } from "./crypto";
import { badRequest, conflict, notFound, unauthorized } from "./errors";
import { postLedger } from "./ledger";
import { fromPaise, toPaise } from "./money";
import { notify } from "./notifications";

export function paymentProvider(): "mock" | "razorpay" {
  return process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET ? "razorpay" : "mock";
}

function webhookSecret() {
  return process.env.PAYMENT_WEBHOOK_SECRET ?? process.env.RAZORPAY_WEBHOOK_SECRET ?? "dev-mock-webhook-secret";
}

export async function createPayment(refType: "order" | "lab_booking" | "appointment", refId: number, userId: number, amount: string, method: "upi" | "card" | "netbanking") {
  const provider = paymentProvider();
  const idempotencyKey = `${refType}:${refId}:${amount}`;
  const [existing] = await db.select().from(payments).where(eq(payments.idempotencyKey, idempotencyKey)).limit(1);
  if (existing) return existing;
  let providerOrderId = `mock_order_${randomToken(12)}`;
  if (provider === "razorpay") {
    const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
    const res = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
      body: JSON.stringify({ amount: toPaise(amount), currency: "INR", receipt: idempotencyKey, notes: { refType, refId: String(refId) } }),
    });
    if (!res.ok) throw badRequest("Payment gateway error. Please try again.");
    providerOrderId = ((await res.json()) as { id: string }).id;
  }
  await db.insert(payments).values({ refType, refId, userId, amount, method, provider, providerOrderId, status: "created", idempotencyKey });
  const [row] = await db.select().from(payments).where(eq(payments.idempotencyKey, idempotencyKey)).limit(1);
  return row!;
}

export function signWebhook(body: string) {
  return hmac(webhookSecret(), body);
}

export function verifyWebhookSignature(body: string, signature: string | null) {
  return !!signature && safeEqual(signWebhook(body), signature);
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
  if (!verifyWebhookSignature(rawBody, signature)) throw unauthorized("Invalid webhook signature");
  const body = JSON.parse(rawBody) as Record<string, unknown>;
  let evt: WebhookPayload;
  if (typeof body.event === "string") {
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
    await db.insert(paymentWebhookEvents).values({ id: evt.id, provider: paymentProvider(), type: evt.type, payload: body });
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

/** Sandbox only: simulates the provider calling our webhook after the customer pays or fails. */
export async function mockComplete(providerOrderId: string, outcome: "success" | "failure") {
  if (paymentProvider() !== "mock") throw badRequest("Mock payments are disabled when a real gateway is configured");
  const [p] = await db.select().from(payments).where(eq(payments.providerOrderId, providerOrderId)).limit(1);
  if (!p) throw notFound("Payment not found");
  const body = JSON.stringify({ id: `evt_${randomToken(10)}`, type: outcome === "success" ? "payment.captured" : "payment.failed", providerOrderId, providerPaymentId: `mock_pay_${randomToken(10)}`, amount: p.amount });
  return handleWebhook(body, signWebhook(body));
}

export async function refundOrder(actor: Actor | null, orderId: number, amount: string, reason: string) {
  const [p] = await db.select().from(payments).where(and(eq(payments.refType, "order"), eq(payments.refId, orderId), eq(payments.status, "paid"))).limit(1);
  if (!p) return null;
  const idempotencyKey = `refund:order:${orderId}:${amount}`;
  const [exists] = await db.select().from(refunds).where(eq(refunds.idempotencyKey, idempotencyKey)).limit(1);
  if (exists) return exists;
  const full = toPaise(amount) >= toPaise(p.amount);
  await db.transaction(async (tx) => {
    await tx.insert(refunds).values({ paymentId: p.id, amount, reason, status: "processed", idempotencyKey, actorId: actor?.id ?? null, processedAt: new Date() });
    await tx.update(payments).set({ status: full ? "refunded" : "partially_refunded" }).where(eq(payments.id, p.id));
    await tx.update(orders).set({ paymentStatus: full ? "refunded" : "partially_refunded" }).where(eq(orders.id, orderId));
    await postLedger(tx, idempotencyKey, "refund", "order", orderId, [
      { account: "refunds", debit: toPaise(amount), memo: reason },
      { account: "customer_payments", credit: toPaise(amount), memo: reason },
    ]);
  });
  await audit(actor, "payment.refund", "order", orderId, { amount, reason, provider: p.provider });
  const [o] = await db.select({ code: orders.code, userId: orders.userId }).from(orders).where(eq(orders.id, orderId)).limit(1);
  if (o) await notify(o.userId, "refund_processed", { amount, code: o.code });
  return { refunded: amount };
}
