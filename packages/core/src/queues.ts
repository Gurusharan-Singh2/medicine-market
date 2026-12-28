import { Client, Receiver } from "@upstash/qstash";
import { Queue } from "bullmq";
import { bullConnection, getRedis } from "./redis";

export const QUEUE_NOTIFICATIONS = "notifications";
export const QUEUE_TIMEOUTS = "timeouts";

const g = globalThis as unknown as {
  __medicalQueues?: Map<string, Queue>;
  __medicalQStash?: Client | null;
  __medicalQStashReceiver?: Receiver | null;
};

function qstashClient(): Client | null {
  if (g.__medicalQStash === undefined) {
    const token = process.env.QSTASH_TOKEN;
    g.__medicalQStash = token ? new Client({ token, baseUrl: process.env.QSTASH_URL || undefined }) : null;
  }
  return g.__medicalQStash;
}

function qstashBaseUrl(): string | null {
  const raw =
    process.env.QSTASH_CALLBACK_BASE_URL ||
    // The address of a single deployment can ask for a Vercel login, which QStash does not have.
    (process.env.VERCEL_ENV === "production" && process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "") ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : process.env.NEXT_PUBLIC_SITE_URL);
  if (!raw) return null;
  const trimmed = raw.replace(/\/+$/, "");
  // QStash cloud cannot reach localhost; fall back to BullMQ/API sweeps during local dev.
  const isLocalQStash = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(process.env.QSTASH_URL ?? "");
  if (!isLocalQStash && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(trimmed)) return null;
  return trimmed;
}

/** Verify an incoming Upstash QStash webhook signature and return the raw body text, or null if invalid. */
export async function verifyQStashSignature(req: Request): Promise<string | null> {
  const currentSigningKey = process.env.QSTASH_CURRENT_SIGNING_KEY;
  const nextSigningKey = process.env.QSTASH_NEXT_SIGNING_KEY;
  if (!currentSigningKey || !nextSigningKey) return null;
  const signature = req.headers.get("upstash-signature");
  if (!signature) return null;
  const body = await req.text();
  if (!g.__medicalQStashReceiver) {
    g.__medicalQStashReceiver = new Receiver({ currentSigningKey, nextSigningKey });
  }
  const ok = await g.__medicalQStashReceiver.verify({ signature, body, url: req.url }).catch(() => false);
  return ok ? body : null;
}

function queue(name: string): Queue | null {
  const r = getRedis();
  if (!r || r.status !== "ready") return null;
  g.__medicalQueues ??= new Map();
  let q = g.__medicalQueues.get(name);
  if (!q) {
    q = new Queue(name, {
      connection: bullConnection(),
      defaultJobOptions: { attempts: 3, backoff: { type: "exponential", delay: 2000 }, removeOnComplete: 500, removeOnFail: 1000 },
    });
    g.__medicalQueues.set(name, q);
  }
  return q;
}

export type TimeoutJob =
  | { kind: "vendor_offer"; assignmentId: number }
  | { kind: "delivery_offer"; assignmentId: number }
  /** Nobody was free: look for a rider again. */
  | { kind: "partner_search"; orderId: number }
  | { kind: "publish_scheduled_posts" };

/** Enqueue a delayed timeout check via QStash (when configured) or BullMQ. API sweeps still act as fallback. */
export async function scheduleTimeout(job: TimeoutJob, delayMs: number) {
  const qs = qstashClient();
  const base = qstashBaseUrl();
  if (qs && base) {
    try {
      await qs.publishJSON({
        url: `${base}/api/jobs/timeout`,
        body: job,
        delay: Math.max(1, Math.ceil(delayMs / 1000)),
        retries: 3,
      });
      return;
    } catch {
      /* fall through to BullMQ / API sweep */
    }
  }
  const q = queue(QUEUE_TIMEOUTS);
  if (!q) return;
  try {
    await q.add(job.kind, job, { delay: delayMs });
  } catch {
    /* best effort */
  }
}

export interface NotificationJob {
  notificationId: number;
  channel: "sms" | "email" | "push" | "whatsapp";
  to: string;
  title: string;
  body: string;
  /** Needed for push, which goes to the browsers of a customer. */
  userId?: number;
  link?: string | null;
  /** Name of the message, for the providers that need an approved template per message. */
  template?: string;
  vars?: Record<string, string | number>;
}

/** Enqueue an external notification via QStash (when configured) or BullMQ. */
export async function enqueueNotification(job: NotificationJob) {
  const qs = qstashClient();
  const base = qstashBaseUrl();
  if (qs && base) {
    try {
      await qs.publishJSON({
        url: `${base}/api/jobs/notify`,
        body: job,
        retries: 3,
      });
      return true;
    } catch {
      /* fall through */
    }
  }
  const q = queue(QUEUE_NOTIFICATIONS);
  if (!q) return false;
  try {
    await q.add(job.channel, job);
    return true;
  } catch {
    return false;
  }
}
