import { NextResponse } from "next/server";
import { markNotificationFailed, processNotificationJob, verifyQStashSignature, type NotificationJob } from "@medical/core";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const raw = await verifyQStashSignature(req);
  if (raw === null) return NextResponse.json({ error: "Invalid QStash signature" }, { status: 401 });

  const job = JSON.parse(raw) as NotificationJob;
  try {
    await processNotificationJob(job);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const retried = Number(req.headers.get("upstash-retried") ?? 0);
    if (retried >= 3 && job.notificationId) {
      await markNotificationFailed(job.notificationId).catch(() => {});
    }
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 500 });
  }
}
