/**
 * Shared background job handlers used by both QStash HTTP webhook routes (/api/jobs/*)
 * and the optional BullMQ worker (apps/worker).
 */
import { db, deliveryPartnerLocations, notifications, otpCodes, sessions } from "@medical/database";
import { eq, lt, sql } from "drizzle-orm";
import { expireDeliveryOffer, expireVendorOffer } from "./orders";
import { getSetting } from "./settings";
import type { NotificationJob, TimeoutJob } from "./queues";

export interface Provider {
  name: string;
  send(to: string, title: string, body: string): Promise<void>;
}

const maskTo = (to: string) => to.replace(/.(?=.{3})/g, "•");

const mock = (channel: string): Provider => ({
  name: `mock-${channel}`,
  async send(to, title, body) {
    console.info(`[${channel}:mock] to=${maskTo(to)} | ${title}${process.env.NODE_ENV === "production" ? "" : ` — ${body}`}`);
  },
});

function msg91Sms(): Provider {
  return {
    name: "msg91",
    async send(to, _title, body) {
      const res = await fetch("https://control.msg91.com/api/v5/flow/", {
        method: "POST",
        headers: { authkey: process.env.MSG91_AUTH_KEY!, "Content-Type": "application/json" },
        body: JSON.stringify({ template_id: process.env.MSG91_TEMPLATE_ID, short_url: "0", recipients: [{ mobiles: `91${to}`, message: body }] }),
      });
      if (!res.ok) throw new Error(`MSG91 ${res.status}`);
    },
  };
}

function smtpEmail(): Provider {
  return {
    name: "smtp",
    async send(to, title) {
      console.info(`[email] would send "${title}" to ${maskTo(to)} via ${process.env.SMTP_HOST}`);
    },
  };
}

export const notificationProviders: Record<"sms" | "email" | "push" | "whatsapp", Provider> = {
  sms: process.env.MSG91_AUTH_KEY ? msg91Sms() : mock("sms"),
  email: process.env.SMTP_HOST ? smtpEmail() : mock("email"),
  push: mock("push"),
  whatsapp: mock("whatsapp"),
};

/** Deliver a queued notification and update its status in the database. */
export async function processNotificationJob(job: NotificationJob): Promise<void> {
  const provider = notificationProviders[job.channel];
  await provider.send(job.to, job.title, job.body);
  await db
    .update(notifications)
    .set({ status: "sent", attempts: sql`${notifications.attempts} + 1` })
    .where(eq(notifications.id, job.notificationId));
}

/** Mark a notification as permanently failed after retries are exhausted. */
export async function markNotificationFailed(notificationId: number): Promise<void> {
  await db.update(notifications).set({ status: "failed" }).where(eq(notifications.id, notificationId));
}

/** Execute a delayed vendor or delivery offer timeout check. */
export async function processTimeoutJob(job: TimeoutJob): Promise<void> {
  if (job.kind === "vendor_offer") await expireVendorOffer(job.assignmentId);
  else if (job.kind === "delivery_offer") await expireDeliveryOffer(job.assignmentId);
}

/** Delete expired OTPs, sessions, and old partner location pings per retention settings. */
export async function runHousekeeping(): Promise<void> {
  const r = await getSetting("retention");
  await db.delete(deliveryPartnerLocations).where(lt(deliveryPartnerLocations.createdAt, new Date(Date.now() - r.locationPingsDays * 86400000)));
  await db.delete(otpCodes).where(lt(otpCodes.expiresAt, new Date(Date.now() - 86400000)));
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
}
