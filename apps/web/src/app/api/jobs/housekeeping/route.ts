import { NextResponse } from "next/server";
import { runHousekeeping, verifyQStashSignature } from "@medical/core";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const raw = await verifyQStashSignature(req);
  if (raw === null) return NextResponse.json({ error: "Invalid QStash signature" }, { status: 401 });

  await runHousekeeping();
  return NextResponse.json({ ok: true });
}
