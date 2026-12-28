/**
 * Shared background job handlers used by both QStash HTTP webhook routes (/api/jobs/*)
 * and the optional BullMQ worker (apps/worker).
 */
import { db, deliveryPartnerLocations, notifications, otpCodes, sessions } from "@medical/database";
import { eq, lt, sql } from "drizzle-orm";
import { expireDeliveryOffer, expireVendorOffer, searchPartner } from "./orders";
import { getSetting } from "./settings";
import { sendPush, pushReady } from "./push";
import { fcmReady } from "./fcm";
import { fast2smsReady, openwaReady, sendFast2SmsDlt, sendOpenWaText } from "./otp-providers";
import type { NotificationJob, TimeoutJob } from "./queues";
import nodemailer, { type Transporter } from "nodemailer";

export interface Provider {
  name: string;
  send(to: string, title: string, body: string, job: NotificationJob): Promise<void>;
}

const maskTo = (to: string) => to.replace(/.(?=.{3})/g, "•");

const mock = (channel: string): Provider => ({
  name: `mock-${channel}`,
  async send(to, title, body) {
    console.info(`[${channel}:mock] to=${maskTo(to)} | ${title}${process.env.NODE_ENV === "production" ? "" : ` — ${body}`}`);
  },
});

function fast2smsSms(): Provider {
  return {
    name: "fast2sms",
    async send(to, _title, body, job) {
      const vars = job.vars?.code ? String(job.vars.code) : body;
      await sendFast2SmsDlt(to, vars);
    },
  };
}

function msg91Sms(): Provider {
  return {
    name: "msg91",
    async send(to, _title, body, job) {
      const template = job.template === "refill_due" ? process.env.MSG91_REFILL_TEMPLATE_ID || process.env.MSG91_TEMPLATE_ID : process.env.MSG91_TEMPLATE_ID;
      const res = await fetch("https://control.msg91.com/api/v5/flow/", {
        method: "POST",
        headers: { authkey: process.env.MSG91_AUTH_KEY!, "Content-Type": "application/json" },
        body: JSON.stringify({ template_id: template, short_url: "0", recipients: [{ mobiles: `91${to}`, message: job.template === "refill_due" && job.link ? `${body} ${siteUrl(job.link)}` : body }] }),
      });
      if (!res.ok) throw new Error(`MSG91 ${res.status}`);
    },
  };
}

function smtpEmail(): Provider {
  return {
    name: "smtp",
    async send(to, title, body, job) {
      const port = Number(process.env.SMTP_PORT || 587);
      mailer ??= nodemailer.createTransport({ host: process.env.SMTP_HOST, port, secure: port === 465, auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined, connectionTimeout: 10_000 });
      const brand = process.env.NEXT_PUBLIC_BRAND_NAME ?? "Nearwell";
      const url = job.link && !body.includes("http") ? `\n\n${siteUrl(job.link)}` : "";
      await mailer.sendMail({ from: process.env.SMTP_FROM || `"${brand}" <${process.env.SMTP_USER}>`, to, subject: title, text: `${body}${url}\n\n${brand}` });
    },
  };
}

let mailer: Transporter | undefined;

/** Address of a page of the site, for messages that are read outside the browser. */
export function siteUrl(path: string) {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const base = process.env.NEXT_PUBLIC_SITE_URL || (host ? `https://${host}` : "http://localhost:3100");
  return `${base.replace(/\/+$/, "")}${path}`;
}

/** Push to every browser of the customer that allowed it. */
function webPush(): Provider {
  return {
    name: "web-push",
    async send(_to, title, body, job) {
      if (job.userId) await sendPush(job.userId, { title, body, link: job.link ?? "/account/notifications" });
    },
  };
}

/** WhatsApp Cloud API. Businesses may start a chat only with an approved template, so only messages that have one are sent. */
const WHATSAPP_TEMPLATES: Record<string, { env: string; params: string[] }> = { refill_due: { env: "WHATSAPP_REFILL_TEMPLATE", params: ["when"] } };

function whatsappCloud(): Provider {
  return {
    name: "whatsapp-cloud",
    async send(to, _title, _body, job) {
      const t = job.template ? WHATSAPP_TEMPLATES[job.template] : undefined;
      const name = t && process.env[t.env];
      if (!t || !name) throw new Error(`No WhatsApp template for ${job.template}`);
      const res = await fetch(`https://graph.facebook.com/${process.env.WHATSAPP_API_VERSION || "v23.0"}/${process.env.WHATSAPP_PHONE_ID}/messages`, {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({ messaging_product: "whatsapp", to: `91${to}`, type: "template", template: { name, language: { code: process.env.WHATSAPP_LANG || "en" }, components: [{ type: "body", parameters: t.params.map((k) => ({ type: "text", text: String(job.vars?.[k] ?? "") })) }] } }),
      });
      if (!res.ok) throw new Error(`WhatsApp ${res.status}`);
    },
  };
}

/** Messages to our own pharmacies and riders go out as plain WhatsApp texts (OpenWA); customers get templates of the official API. */
const STAFF_MESSAGES = ["vendor_order_received", "vendor_order_assigned", "delivery_request", "delivery_assigned", "delivery_moved"];

function whatsapp(official: Provider): Provider {
  return {
    name: official.name,
    async send(to, title, body, job) {
      if (!STAFF_MESSAGES.includes(job.template ?? "")) return official.send(to, title, body, job);
      if (!openwaReady()) throw new Error("OpenWA is not configured");
      await sendOpenWaText(to.replace(/\D/g, "").slice(-10), `*${title}*\n${body}${job.link ? `\n\n${siteUrl(job.link)}` : ""}`);
    },
  };
}

export const notificationProviders: Record<"sms" | "email" | "push" | "whatsapp", Provider> = {
  sms: fast2smsReady() ? fast2smsSms() : process.env.MSG91_AUTH_KEY ? msg91Sms() : mock("sms"),
  email: process.env.SMTP_HOST ? smtpEmail() : mock("email"),
  push: pushReady() || fcmReady() ? webPush() : mock("push"),
  whatsapp: whatsapp(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID ? whatsappCloud() : mock("whatsapp")),
};

/** Which services are connected, for the admin page. */
export const channelStatus = () => ({
  push: pushReady() || fcmReady(),
  fcm: fcmReady(),
  sms: fast2smsReady() || !!process.env.MSG91_AUTH_KEY,
  fast2sms: fast2smsReady(),
  email: !!process.env.SMTP_HOST,
  whatsapp: !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID && process.env.WHATSAPP_REFILL_TEMPLATE),
});

/** Deliver a queued notification and update its status in the database. */
export async function processNotificationJob(job: NotificationJob): Promise<void> {
  const provider = notificationProviders[job.channel];
  await provider.send(job.to, job.title, job.body, job);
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
  else if (job.kind === "partner_search") await searchPartner(job.orderId, { retry: true });
}

/** Delete expired OTPs, sessions, and old partner location pings per retention settings. */
export async function runHousekeeping(): Promise<void> {
  const r = await getSetting("retention");
  await db.delete(deliveryPartnerLocations).where(lt(deliveryPartnerLocations.createdAt, new Date(Date.now() - r.locationPingsDays * 86400000)));
  await db.delete(otpCodes).where(lt(otpCodes.expiresAt, new Date(Date.now() - 86400000)));
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
}
