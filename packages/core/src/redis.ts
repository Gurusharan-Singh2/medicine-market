import { Redis } from "ioredis";
import { logger } from "./logger";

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
          logger.warn({ err: e.message }, "[redis] unavailable");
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

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
const revive = (_k: string, v: unknown) => (typeof v === "string" && ISO.test(v) ? new Date(v) : v);

/** Per-instance memory cache (JSON strings, so callers can never mutate a cached value). */
const mem = new Map<string, { exp: number; json: string }>();
const inflight = new Map<string, Promise<unknown>>();
const MEM_MAX = 1000;

function memGet(key: string): string | null {
  const e = mem.get(key);
  if (!e) return null;
  if (e.exp < Date.now()) {
    mem.delete(key);
    return null;
  }
  return e.json;
}
function memSet(key: string, json: string, ttlSec: number) {
  if (mem.size >= MEM_MAX) mem.delete(mem.keys().next().value!);
  mem.set(key, { exp: Date.now() + ttlSec * 1000, json });
}

/** Drops cached entries whose key starts with `prefix` (memory and Redis), e.g. after an admin edit. */
export async function invalidate(prefix = ""): Promise<{ memoryCleared: number; redisCleared: number }> {
  let memoryCleared = 0;
  for (const k of mem.keys()) {
    if (k.startsWith(prefix)) {
      mem.delete(k);
      memoryCleared++;
    }
  }
  let redisCleared = 0;
  const r = getRedis();
  if (r && r.status === "ready") {
    try {
      const keys = await r.keys(`c:${prefix}*`);
      if (keys.length) redisCleared = await r.del(...keys);
    } catch (e) {
      logger.warn({ err: e instanceof Error ? e.message : String(e), prefix }, "[redis] invalidate failed");
    }
  }
  return { memoryCleared, redisCleared };
}

/** Briefly wait for a cold Redis client to reach "ready" so serverless cold starts hit cache instead of MySQL. */
async function readyRedis(timeoutMs = 1500): Promise<Redis | null> {
  const r = getRedis();
  if (!r) return null;
  if (r.status === "ready") return r;
  if (r.status !== "connecting" && r.status !== "connect" && r.status !== "wait") return null;
  return new Promise<Redis | null>((resolve) => {
    const t = setTimeout(() => {
      cleanup();
      resolve(null);
    }, timeoutMs);
    const onReady = () => {
      cleanup();
      resolve(r);
    };
    const onClose = () => {
      cleanup();
      resolve(null);
    };
    const cleanup = () => {
      clearTimeout(t);
      r.off("ready", onReady);
      r.off("error", onClose);
      r.off("close", onClose);
    };
    r.once("ready", onReady);
    r.once("error", onClose);
    r.once("close", onClose);
  });
}

/**
 * Two-level JSON cache: per-instance memory first, then Redis (when connected), then `fn`.
 * Concurrent misses for the same key share one call. Values must be plain JSON (Dates are revived).
 */
export async function cached<T>(key: string, ttlSec: number, fn: () => Promise<T>): Promise<T> {
  const m = memGet(key);
  if (m !== null) return JSON.parse(m, revive) as T;
  const running = inflight.get(key);
  if (running) return JSON.parse(JSON.stringify(await running), revive) as T;
  const job = (async () => {
    const r = await readyRedis(1500);
    if (r && r.status === "ready") {
      try {
        const hit = await r.get(`c:${key}`);
        if (hit) {
          memSet(key, hit, Math.min(ttlSec, 30));
          return JSON.parse(hit, revive) as T;
        }
      } catch {
        /* fall through to fn */
      }
    }
    const v = await fn();
    const json = JSON.stringify(v);
    memSet(key, json, ttlSec);
    if (r && r.status === "ready") r.set(`c:${key}`, json, "EX", ttlSec).catch(() => {});
    return v;
  })();
  inflight.set(key, job);
  try {
    const v = await job;
    return JSON.parse(JSON.stringify(v), revive) as T;
  } finally {
    inflight.delete(key);
  }
}

/** Stable cache key for function arguments (coordinates rounded to ~100 m). */
export function argKey(args: unknown[]): string {
  return JSON.stringify(args, (_k, v) => (typeof v === "number" && !Number.isInteger(v) ? Number(v.toFixed(3)) : v));
}

/** Wraps an async function with `cached` (key = prefix + arguments). */
export function memoize<A extends unknown[], R>(prefix: string, ttlSec: number, fn: (...a: A) => Promise<R>): (...a: A) => Promise<R> {
  return (...a: A) => cached(`${prefix}:${argKey(a)}`, ttlSec, () => fn(...a));
}
