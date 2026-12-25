import { Redis } from "ioredis";

const g = globalThis as unknown as { __medicalRedis?: Redis | null; __medicalRedisWarned?: boolean };

export function redisUrl() {
  return process.env.REDIS_URL ?? "redis://127.0.0.1:6380";
}

/** Shared Redis client. Never throws on connect: features degrade gracefully when Redis is down. */
export function getRedis(): Redis | null {
  if (g.__medicalRedis === undefined) {
    try {
      const r = new Redis(redisUrl(), { lazyConnect: false, maxRetriesPerRequest: 1, enableOfflineQueue: false, retryStrategy: (n) => Math.min(n * 500, 5000) });
      r.on("error", (e) => {
        if (!g.__medicalRedisWarned) {
          console.warn("[redis] unavailable:", e.message);
          g.__medicalRedisWarned = true;
        }
      });
      r.on("ready", () => (g.__medicalRedisWarned = false));
      g.__medicalRedis = r;
    } catch {
      g.__medicalRedis = null;
    }
  }
  return g.__medicalRedis ?? null;
}

export function bullConnection() {
  const u = new URL(redisUrl());
  return {
    host: u.hostname,
    port: Number(u.port || 6379),
    username: u.username ? decodeURIComponent(u.username) : undefined,
    password: u.password ? decodeURIComponent(u.password) : undefined,
    tls: u.protocol === "rediss:" ? {} : undefined,
    maxRetriesPerRequest: null as null,
  };
}

/** Publish an event to Socket.IO rooms via the realtime service (Redis pub/sub channel "rt"). */
export async function publish(rooms: string | string[], event: string, data: Record<string, unknown> = {}): Promise<void> {
  const r = getRedis();
  if (!r || r.status !== "ready") return;
  try {
    await r.publish("rt", JSON.stringify({ rooms: Array.isArray(rooms) ? rooms : [rooms], event, data, at: Date.now() }));
  } catch {
    /* realtime is best-effort; clients also poll */
  }
}

/** Fixed-window rate limiter (Redis, with in-memory fallback). Returns true when allowed. */
const memBuckets = new Map<string, { n: number; reset: number }>();
export async function rateLimit(key: string, limit: number, windowSec: number): Promise<boolean> {
  const r = getRedis();
  if (r && r.status === "ready") {
    try {
      const k = `rl:${key}`;
      const n = await r.incr(k);
      if (n === 1) await r.expire(k, windowSec);
      return n <= limit;
    } catch {
      /* fall through */
    }
  }
  const now = Date.now();
  const b = memBuckets.get(key);
  if (!b || b.reset < now) {
    memBuckets.set(key, { n: 1, reset: now + windowSec * 1000 });
    return true;
  }
  b.n += 1;
  return b.n <= limit;
}

/** Small JSON cache helper (Redis). */
export async function cached<T>(key: string, ttlSec: number, fn: () => Promise<T>): Promise<T> {
  const r = getRedis();
  if (r && r.status === "ready") {
    try {
      const hit = await r.get(`c:${key}`);
      if (hit) return JSON.parse(hit) as T;
      const v = await fn();
      await r.set(`c:${key}`, JSON.stringify(v), "EX", ttlSec);
      return v;
    } catch {
      /* fall through */
    }
  }
  return fn();
}
