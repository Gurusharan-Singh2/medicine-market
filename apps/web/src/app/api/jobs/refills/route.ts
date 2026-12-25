import { describeError, logger, runRefillReminders, safeEqual, verifyQStashSignature } from "@medical/core";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 300;

async function run() {
  try {
    const result = await runRefillReminders();
    logger.info(result, "refill reminders sent");
    return NextResponse.json(result);
  } catch (e) {
    logger.error({ err: describeError(e) }, "refill reminders failed");
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}

/** Daily, from an Upstash QStash schedule. */
export async function POST(req: Request) {
  if ((await verifyQStashSignature(req)) === null) return NextResponse.json({ error: "Invalid QStash signature" }, { status: 401 });
  return run();
}

/** Daily, from Vercel Cron, which sends CRON_SECRET. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !safeEqual(req.headers.get("authorization") ?? "", `Bearer ${secret}`)) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  return run();
}
