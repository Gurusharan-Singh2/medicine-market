import { describeError, invalidate, recordLog, syncProductsToMongo, verifyQStashSignature } from "@medical/core";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Scheduled sync from MySQL → MongoDB Atlas (called by Upstash QStash). */
export async function POST(req: Request) {
  if ((await verifyQStashSignature(req)) === null) {
    return NextResponse.json({ error: "Invalid QStash signature" }, { status: 401 });
  }
  try {
    const result = await syncProductsToMongo();
    const cache = await invalidate("");
    recordLog("info", "qstash synced products to MongoDB", { ...result, ...cache });
    return NextResponse.json({ ok: true, ...result, ...cache });
  } catch (e) {
    recordLog("error", "qstash MongoDB sync failed", { err: describeError(e) });
    return NextResponse.json({ error: "Sync failed" }, { status: 500 });
  }
}
