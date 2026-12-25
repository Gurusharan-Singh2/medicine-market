import { NextResponse } from "next/server";
import { processTimeoutJob, verifyQStashSignature, type TimeoutJob } from "@medical/core";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const raw = await verifyQStashSignature(req);
  if (raw === null) return NextResponse.json({ error: "Invalid QStash signature" }, { status: 401 });

  const job = JSON.parse(raw) as TimeoutJob;
  await processTimeoutJob(job);
  return NextResponse.json({ ok: true });
}
