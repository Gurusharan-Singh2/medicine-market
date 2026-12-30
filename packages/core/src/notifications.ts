/**
 * Centralised notifications: every event writes an in-app notification, then queues external channels
 * (SMS / email / push / WhatsApp). Local development uses mock providers in the worker that log messages.
 */
import { db, notifications, users } from "@medical/database";
import { eq } from "drizzle-orm";
import { hasPush } from "./push";
import { enqueueNotification, type NotificationJob } from "./queues";
import { describeError, logger } from "./logger";
import { publish } from "./redis";

export const TEMPLATES = {
  otp_login: { title: "Your login code", body: "Your {brand} login code is {code}. It expires in 5 minutes. Do not share it.", channels: ["sms"] },
  order_placed: { title: "Order placed", body: "Order {code} is placed. We'll notify you as it progresses.", channels: ["sms", "push"] },
  vendor_order_received: { title: "New order", body: "New order {code} — please accept within {seconds}s.", channels: ["push"] },
  doctor_call: { title: "A patient is waiting for your call", body: "Order {code} needs a prescription. Open the call list and take the call.", channels: ["push"] },
  doctor_missed: { title: "The doctor could not reach you", body: "The doctor tried to call you for order {code} and will try again. Please keep your phone near.", channels: ["sms", "push"] },
  prescription_approved: { title: "Prescription approved", body: "Your prescription for order {code} was approved.", channels: ["sms", "push"] },
  prescription_rejected: { title: "Prescription needs attention", body: "Prescription for order {code}: {reason}", channels: ["sms", "push"] },
  order_accepted: { title: "Order accepted", body: "{vendor} accepted order {code} and is preparing it.", channels: ["push"] },
  delivery_request: { title: "New delivery request", body: "Pickup at {vendor} · ₹{earnings} estimated.", channels: ["push"] },
  vendor_order_assigned: { title: "Order assigned to you", body: "Order {code} was assigned to your pharmacy. Please prepare it now.", channels: ["push"] },
  delivery_assigned: { title: "Delivery assigned to you", body: "Please pick up order {code} at {vendor}. You earn about ₹{earnings}.", channels: ["push"] },
  delivery_moved: { title: "Delivery given to another rider", body: "You no longer need to deliver order {code}.", channels: ["push"] },
  order_needs_help: { title: "Order needs your help", body: "Order {code}: {reason}", channels: ["push"] },
  partner_assigned: { title: "Delivery partner assigned", body: "{partner} will deliver order {code}.", channels: ["push"] },
  order_picked_up: { title: "Order picked up", body: "Order {code} has been picked up.", channels: ["push"] },
  out_for_delivery: { title: "Out for delivery", body: "Order {code} is on the way. Share OTP {otp} only at delivery.", channels: ["sms", "push"] },
  order_delivered: { title: "Delivered", body: "Order {code} was delivered. Get well soon!", channels: ["sms", "push"] },
  order_cancelled: { title: "Order cancelled", body: "Order {code} was cancelled. {reason}", channels: ["sms", "push"] },
  refund_requested: { title: "Refund pending", body: "We will send back ₹{amount} for order {code}. You get a message when it is sent.", channels: ["push"] },
  refund_processed: { title: "Refund sent", body: "Your refund of ₹{amount} for order {code} has been sent.", channels: ["sms", "email", "push"] },
  lab_test_booked: { title: "Lab test booked", body: "{test} booked for {date} {time}. Booking {code}.", channels: ["sms", "email"] },
  sample_collection_scheduled: { title: "Sample collection scheduled", body: "{name} will collect your sample for {code}.", channels: ["sms"] },
  lab_report_available: { title: "Report ready", body: "Your report for booking {code} is ready to download.", channels: ["sms", "email", "push"] },
  appointment_confirmed: { title: "Appointment confirmed", body: "Appointment with {doctor} on {date} at {time} is confirmed.", channels: ["sms", "email"] },
  payout_processed: { title: "Payout processed", body: "₹{amount} has been paid out to your account.", channels: ["sms"] },
  refill_due: { title: "Time to refill", body: "Some of your regular items may finish {when}. Tap to order again.", channels: [] },
  refill_invite: { title: "Never run out of your regular items", body: "You order some items regularly. Turn on refill reminders and we'll tell you before they finish.", channels: [] },
  generic: { title: "{title}", body: "{body}", channels: [] },
} as const satisfies Record<string, { title: string; body: string; channels: readonly ("sms" | "email" | "push" | "whatsapp")[] }>;

export type TemplateKey = keyof typeof TEMPLATES;

function render(t: string, vars: Record<string, string | number>) {
  return t.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""));
}

export type Channel = "sms" | "email" | "push" | "whatsapp";

/** `direct`: without a queue, send at once and wait for it. For scheduled jobs only, because it is slow. */
export async function notify(userId: number, template: TemplateKey, vars: Record<string, string | number> = {}, link?: string, opts: { channels?: readonly Channel[]; direct?: boolean } = {}) {
  const t = TEMPLATES[template];
  const channels: readonly Channel[] = opts.channels ?? t.channels;
  const allVars = { brand: process.env.NEXT_PUBLIC_BRAND_NAME ?? "Nearwell", ...vars };
  const title = render(t.title, allVars);
  const body = render(t.body, allVars);
  try {
    const [res] = await db.insert(notifications).values({ userId, channel: "in_app", template, title, body, link: link ?? null, status: "sent" });
    await publish(`user:${userId}`, "notification", { id: res.insertId, title, body, link });
    if (channels.length) {
      const [u] = await db.select({ phone: users.phone, email: users.email }).from(users).where(eq(users.id, userId)).limit(1);
      for (const ch of channels) {
        const to = ch === "push" ? `user ${userId}` : ch === "email" ? u?.email : u?.phone;
        if (!to || (ch === "push" && !(await hasPush(userId)))) continue;
        const [r] = await db.insert(notifications).values({ userId, channel: ch, template, title, body, link: link ?? null, status: "queued" });
        const job: NotificationJob = { notificationId: r.insertId, channel: ch, to, title, body, userId, link: link ?? null, template, vars };
        const queued = await enqueueNotification(job);
        if (!queued && (opts.direct || ch === "push")) {
          // Always deliver push notifications immediately when no queue is available (customer status, vendor/rider orders).
          await deliver(job);
          continue;
        }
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

async function deliver(job: NotificationJob) {
  // Loaded here because jobs.ts needs orders.ts, which needs this file.
  const { markNotificationFailed, processNotificationJob } = await import("./jobs");
  try {
    await processNotificationJob(job);
  } catch (e) {
    logger.warn({ channel: job.channel, template: job.template, notificationId: job.notificationId, err: describeError(e) }, "notification failed");
    await markNotificationFailed(job.notificationId);
  }
}
