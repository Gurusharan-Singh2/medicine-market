import {
  describeError,
  getMongoDb,
  getRedis,
  isMongoConfigured,
  pingStorage,
  recordLog,
  safeEqual,
  verifyQStashSignature,
} from "@medical/core";
import { db } from "@medical/database";
import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 30;

interface CheckResult {
  ok: boolean;
  ms: number;
  skipped?: boolean;
  detail?: string | number;
  error?: string;
}

async function check(fn: () => Promise<Partial<CheckResult>>): Promise<CheckResult> {
  const started = Date.now();
  try {
    const res = await fn();
    return { ok: true, ms: Date.now() - started, ...res };
  } catch (e) {
    const info = describeError(e);
    return {
      ok: false,
      ms: Date.now() - started,
      error: typeof info.message === "string" ? info.message : "Failed",
    };
  }
}

async function runHealthCheck() {
  const [mysql, mongodb, redis, storage] = await Promise.all([
    check(async () => {
      await db.execute(sql`SELECT 1`);
      return {};
    }),
    check(async () => {
      if (!isMongoConfigured()) return { ok: true, skipped: true, detail: "not configured" };
      const mdb = await getMongoDb();
      if (!mdb) throw new Error("MongoDB unavailable");
      await mdb.command({ ping: 1 });
      const count = await mdb.collection("products").estimatedDocumentCount();
      return { detail: `${count} products` };
    }),
    check(async () => {
      const r = getRedis();
      if (!r) throw new Error("Redis client unavailable");
      if (r.status !== "ready") {
        await new Promise<void>((resolve, reject) => {
          const t = setTimeout(() => {
            cleanup();
            reject(new Error(`Redis status: ${r.status}`));
          }, 4000);
          const onReady = () => {
            cleanup();
            resolve();
          };
          const onErr = (e: Error) => {
            cleanup();
            reject(e);
          };
          const cleanup = () => {
            clearTimeout(t);
            r.off("ready", onReady);
            r.off("error", onErr);
          };
          r.once("ready", onReady);
          r.once("error", onErr);
        });
      }
      const pong = await r.ping();
      return { detail: pong };
    }),
    check(async () => {
      const res = await pingStorage();
      if (!res.configured) return { ok: true, skipped: true, detail: "local disk" };
      return { detail: res.bucket };
    }),
  ]);

  const resources = { mysql, mongodb, redis, storage };
  const ok = Object.values(resources).every((r) => r.ok);
  const payload = { ok, checkedAt: new Date().toISOString(), resources };

  recordLog(ok ? "info" : "warn", "health check", payload);
  return NextResponse.json(payload, { status: ok ? 200 : 503 });
}

/** Every 3 hours from Upstash QStash. */
export async function POST(req: Request) {
  if ((await verifyQStashSignature(req)) === null) {
    return NextResponse.json({ error: "Invalid QStash signature" }, { status: 401 });
  }
  return runHealthCheck();
}

/** Manual/Vercel Cron check using CRON_SECRET. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !safeEqual(req.headers.get("authorization") ?? "", `Bearer ${secret}`)) {
    return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  }
  return runHealthCheck();
}
