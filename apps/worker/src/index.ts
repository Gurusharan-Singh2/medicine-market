/**
 * Background worker (BullMQ):
 *  - notifications: delivers SMS / email / push / WhatsApp through provider adapters (mock in development)
 *  - timeouts: vendor & delivery offer expiry → reassignment
 *  - periodic sweep: expires stale offers, retries partner search, publishes scheduled CMS posts, data retention
 */
import { Worker } from "bullmq";
import { bullConnection, expireDeliveryOffer, expireStaleOffers, expireVendorOffer, QUEUE_NOTIFICATIONS, QUEUE_TIMEOUTS, type NotificationJob, type TimeoutJob } from "@medical/core";
import { db, deliveryPartnerLocations, notifications, otpCodes, sessions } from "@medical/database";
import { eq, lt, sql } from "drizzle-orm";
import { providers } from "./providers";

const connection = bullConnection();

const notifWorker = new Worker<NotificationJob>(
  QUEUE_NOTIFICATIONS,
  async (job) => {
    const p = providers[job.data.channel];
    await p.send(job.data.to, job.data.title, job.data.body);
    await db.update(notifications).set({ status: "sent", attempts: sql`${notifications.attempts} + 1` }).where(eq(notifications.id, job.data.notificationId));
  },
  { connection, concurrency: 10 },
);
notifWorker.on("failed", async (job, err) => {
  console.error(`[worker] notification ${job?.id} failed:`, err.message);
  if (job && job.attemptsMade >= (job.opts.attempts ?? 1)) await db.update(notifications).set({ status: "failed" }).where(eq(notifications.id, job.data.notificationId));
});

const timeoutWorker = new Worker<TimeoutJob>(
  QUEUE_TIMEOUTS,
  async (job) => {
    if (job.data.kind === "vendor_offer") await expireVendorOffer(job.data.assignmentId);
    else if (job.data.kind === "delivery_offer") await expireDeliveryOffer(job.data.assignmentId);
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
    const { getSetting } = await import("@medical/core");
    const r = await getSetting("retention");
    await db.delete(deliveryPartnerLocations).where(lt(deliveryPartnerLocations.createdAt, new Date(Date.now() - r.locationPingsDays * 86400000)));
    await db.delete(otpCodes).where(lt(otpCodes.expiresAt, new Date(Date.now() - 86400000)));
    await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  } catch (e) {
    console.error("[worker] housekeeping failed", e);
  }
}

setInterval(sweep, 15_000);
setInterval(housekeeping, 6 * 3600_000);
void sweep();
void housekeeping();
console.log("[worker] started: notifications, timeouts, sweeps");

const shutdown = async () => {
  await Promise.all([notifWorker.close(), timeoutWorker.close()]);
  process.exit(0);
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
