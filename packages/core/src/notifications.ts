/**
 * Centralised notifications: every event writes an in-app notification, then queues external channels
 * (SMS / email / push / WhatsApp). Local development uses mock providers in the worker that log messages.
 */
import { db, notifications, users } from "@medical/database";
import { eq } from "drizzle-orm";
import { enqueueNotification } from "./queues";
import { describeError, logger } from "./logger";
import { publish } from "./redis";

export const TEMPLATES = {
  otp_login: { title: "Your login code", body: "Your {brand} login code is {code}. It expires in 5 minutes. Do not share it.", channels: ["sms"] },
  order_placed: { title: "Order placed", body: "Order {code} is placed. We'll notify you as it progresses.", channels: ["sms", "push"] },
  vendor_order_received: { title: "New order", body: "New order {code} — please accept within {seconds}s.", channels: ["push"] },
  prescription_approved: { title: "Prescription approved", body: "Your prescription for order {code} was approved.", channels: ["sms", "push"] },
  prescription_rejected: { title: "Prescription needs attention", body: "Prescription for order {code}: {reason}", channels: ["sms", "push"] },
  order_accepted: { title: "Order accepted", body: "{vendor} accepted order {code} and is preparing it.", channels: ["push"] },
  delivery_request: { title: "New delivery request", body: "Pickup at {vendor} · ₹{earnings} estimated.", channels: ["push"] },
  partner_assigned: { title: "Delivery partner assigned", body: "{partner} will deliver order {code}.", channels: ["push"] },
  order_picked_up: { title: "Order picked up", body: "Order {code} has been picked up.", channels: ["push"] },
  out_for_delivery: { title: "Out for delivery", body: "Order {code} is on the way. Share OTP {otp} only at delivery.", channels: ["sms", "push"] },
  order_delivered: { title: "Delivered", body: "Order {code} was delivered. Get well soon!", channels: ["sms", "push"] },
  order_cancelled: { title: "Order cancelled", body: "Order {code} was cancelled. {reason}", channels: ["sms", "push"] },
  refund_processed: { title: "Refund processed", body: "Refund of ₹{amount} for {code} has been processed.", channels: ["sms", "email"] },
  lab_test_booked: { title: "Lab test booked", body: "{test} booked for {date} {time}. Booking {code}.", channels: ["sms", "email"] },
  sample_collection_scheduled: { title: "Sample collection scheduled", body: "{name} will collect your sample for {code}.", channels: ["sms"] },
  lab_report_available: { title: "Report ready", body: "Your report for booking {code} is ready to download.", channels: ["sms", "email", "push"] },
  appointment_confirmed: { title: "Appointment confirmed", body: "Appointment with {doctor} on {date} at {time} is confirmed.", channels: ["sms", "email"] },
  payout_processed: { title: "Payout processed", body: "₹{amount} has been paid out to your account.", channels: ["sms"] },
  generic: { title: "{title}", body: "{body}", channels: [] },
} as const satisfies Record<string, { title: string; body: string; channels: readonly ("sms" | "email" | "push" | "whatsapp")[] }>;

export type TemplateKey = keyof typeof TEMPLATES;

function render(t: string, vars: Record<string, string | number>) {
  return t.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""));
}

export async function notify(userId: number, template: TemplateKey, vars: Record<string, string | number> = {}, link?: string) {
  const t = TEMPLATES[template];
  const allVars = { brand: process.env.NEXT_PUBLIC_BRAND_NAME ?? "Nearwell", ...vars };
  const title = render(t.title, allVars);
  const body = render(t.body, allVars);
  try {
    const [res] = await db.insert(notifications).values({ userId, channel: "in_app", template, title, body, link: link ?? null, status: "sent" });
    await publish(`user:${userId}`, "notification", { id: res.insertId, title, body, link });
    if (t.channels.length) {
      const [u] = await db.select({ phone: users.phone, email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
      for (const ch of t.channels) {
        const to = ch === "email" ? u?.email : u?.phone;
        if (!to) continue;
        const [r] = await db.insert(notifications).values({ userId, channel: ch, template, title, body, link: link ?? null, status: "queued" });
        const queued = await enqueueNotification({ notificationId: r.insertId, channel: ch, to, title, body });
        if (!queued) {
          // The message can hold a delivery OTP, so its text is shown on a developer's computer only.
          if (process.env.NODE_ENV === "production") logger.warn({ channel: ch, template, notificationId: r.insertId }, "notification not sent: no queue");
          else console.info(`[notify:${ch}] (no queue) ${title}: ${body}`);
        }
      }
    }
  } catch (e) {
    logger.error({ template, userId, err: describeError(e) }, "notify failed");
  }
}
