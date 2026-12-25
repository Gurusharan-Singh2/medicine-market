import { Queue } from "bullmq";
import { bullConnection, getRedis } from "./redis";

export const QUEUE_NOTIFICATIONS = "notifications";
export const QUEUE_TIMEOUTS = "timeouts";

const g = globalThis as unknown as { __medicalQueues?: Map<string, Queue> };

function queue(name: string): Queue | null {
  const r = getRedis();
  if (!r || r.status !== "ready") return null;
  g.__medicalQueues ??= new Map();
  let q = g.__medicalQueues.get(name);
  if (!q) {
    q = new Queue(name, { connection: bullConnection(), defaultJobOptions: { attempts: 3, backoff: { type: "exponential", delay: 2000 }, removeOnComplete: 500, removeOnFail: 1000 } });
    g.__medicalQueues.set(name, q);
  }
  return q;
}

export type TimeoutJob = { kind: "vendor_offer"; assignmentId: number } | { kind: "delivery_offer"; assignmentId: number } | { kind: "publish_scheduled_posts" };

/** Enqueue a delayed timeout check. If Redis is unavailable, the API-side sweeps (expireStaleOffers) still handle it. */
export async function scheduleTimeout(job: TimeoutJob, delayMs: number) {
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
}

export async function enqueueNotification(job: NotificationJob) {
  const q = queue(QUEUE_NOTIFICATIONS);
  if (!q) return false;
  try {
    await q.add(job.channel, job);
    return true;
  } catch {
    return false;
  }
}
