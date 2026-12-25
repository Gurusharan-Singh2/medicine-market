/**
 * Background worker (BullMQ — optional for self-hosted/Docker runs; Vercel deployments use QStash /api/jobs/*).
 *  - notifications: delivers SMS / email / push / WhatsApp through provider adapters (mock in development)
 *  - timeouts: vendor & delivery offer expiry → reassignment
 *  - periodic sweep: expires stale offers, retries partner search, publishes scheduled CMS posts, data retention
 */
import { Worker } from "bullmq";
import {
  bullConnection,
  describeError,
  expireStaleOffers,
  markNotificationFailed,
  processNotificationJob,
  processTimeoutJob,
  QUEUE_NOTIFICATIONS,
  QUEUE_TIMEOUTS,
  runHousekeeping,
  runRefillReminders,
  type NotificationJob,
  type TimeoutJob,
} from "@medical/core";

const connection = bullConnection();

const notifWorker = new Worker<NotificationJob>(
  QUEUE_NOTIFICATIONS,
  async (job) => {
    await processNotificationJob(job.data);
  },
  { connection, concurrency: 10 },
);
notifWorker.on("failed", async (job, err) => {
  console.error(`[worker] notification ${job?.id} failed:`, err.message);
  if (job && job.attemptsMade >= (job.opts.attempts ?? 1)) {
    await markNotificationFailed(job.data.notificationId);
  }
});

const timeoutWorker = new Worker<TimeoutJob>(
  QUEUE_TIMEOUTS,
  async (job) => {
    await processTimeoutJob(job.data);
  },
  { connection, concurrency: 5 },
);
timeoutWorker.on("failed", (job, err) => console.error(`[worker] timeout ${job?.id} failed:`, err.message));

async function sweep() {
  try {
    await expireStaleOffers();
  } catch (e) {
    console.error("[worker] sweep failed", e);
  }
}

async function housekeeping() {
  try {
    await runHousekeeping();
  } catch (e) {
    console.error("[worker] housekeeping failed", e);
  }
}

/** Every hour between 10 am and 8 pm in India. Reminders already sent are skipped, so extra runs do no harm. */
async function refills() {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hour12: false }).format(new Date()));
  if (hour < 10 || hour >= 20) return;
  try {
    await runRefillReminders();
  } catch (e) {
    console.error("[worker] refill reminders failed", describeError(e));
  }
}

setInterval(refills, 3600_000);
setInterval(sweep, 15_000);
setInterval(housekeeping, 6 * 3600_000);
void sweep();
void housekeeping();
void refills();
console.log("[worker] started: notifications, timeouts, sweeps");

const shutdown = async () => {
  await Promise.all([notifWorker.close(), timeoutWorker.close()]);
  process.exit(0);
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
