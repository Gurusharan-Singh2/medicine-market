import pino from "pino";

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogEntry {
  id: number;
  time: string;
  level: LogLevel;
  msg: string;
  data?: Record<string, unknown>;
}

const MAX_LOG_ENTRIES = 200;
const SENSITIVE_KEY = /password|passwd|secret|token|otp|authorization|cookie|api[-_]?key|access[-_]?key|card|cvv|pan|aadhaar|bank/i;

const g = globalThis as unknown as { __medicalLogBuffer?: LogEntry[]; __medicalLogSeq?: number };
g.__medicalLogBuffer ??= [];
g.__medicalLogSeq ??= 0;

/** Structured JSON logger (safe for Vercel serverless — no worker-thread transports). */
export const logger = pino({
  level: process.env.LOG_LEVEL ?? (process.env.NODE_ENV === "production" ? "info" : "debug"),
  base: { service: "medical" },
  redact: {
    paths: ["password", "token", "secret", "otp", "authorization", "cookie", "*.password", "*.token", "*.secret", "*.otp"],
    censor: "[redacted]",
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});

/** Database errors repeat the values of the query ("params: 98765…", "Duplicate entry 'a@b.c'"): keep the kind of error, drop the values. */
const withoutValues = (message: string) => message.split(/\n\s*params:/)[0]!.replace(/'[^']*'/g, "'…'").slice(0, 500);

/** What is safe to log about an error: its kind, the message without customer values, and where it happened. */
export function describeError(e: unknown): Record<string, unknown> {
  if (!(e instanceof Error)) return { message: "Unknown error" };
  const code = (e as { code?: unknown }).code;
  return {
    name: e.name,
    ...(typeof code === "string" ? { code } : {}),
    message: withoutValues(e.message),
    // Only the lines with a place in the code: the first lines of a stack repeat the message.
    stack: e.stack?.split("\n").filter((l) => /^\s+at /.test(l)).slice(0, 8).join("\n"),
    ...(e.cause instanceof Error ? { cause: describeError(e.cause) } : {}),
  };
}

/** Recursively redact sensitive keys and truncate large strings/arrays before storing or logging. */
export function sanitizeForLog(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (depth > 4) return "[truncated]";
  if (typeof value === "string") {
    return value.length > 1000 ? `${value.slice(0, 1000)}… (+${value.length - 1000} chars)` : value;
  }
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (value instanceof Error) {
    return describeError(value);
  }
  if (Array.isArray(value)) {
    const slice = value.slice(0, 20).map((item) => sanitizeForLog(item, depth + 1));
    return value.length > 20 ? [...slice, `… (+${value.length - 20} items)`] : slice;
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    let count = 0;
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (count++ >= 40) {
        out._truncated = true;
        break;
      }
      out[k] = SENSITIVE_KEY.test(k) ? "[redacted]" : sanitizeForLog(v, depth + 1);
    }
    return out;
  }
  return String(value);
}

/** Write a structured entry to both Pino (Vercel Runtime Logs) and the in-memory admin ring buffer. */
export function recordLog(level: LogLevel, msg: string, data?: Record<string, unknown>): void {
  const safeData = data ? (sanitizeForLog(data) as Record<string, unknown>) : undefined;
  const entry: LogEntry = {
    id: ++g.__medicalLogSeq!,
    time: new Date().toISOString(),
    level,
    msg,
    ...(safeData ? { data: safeData } : {}),
  };
  const buf = g.__medicalLogBuffer!;
  buf.push(entry);
  if (buf.length > MAX_LOG_ENTRIES) buf.splice(0, buf.length - MAX_LOG_ENTRIES);

  if (safeData) logger[level](safeData, msg);
  else logger[level](msg);
}

export function getRecentLogs(limit = 100, level?: LogLevel): LogEntry[] {
  const buf = g.__medicalLogBuffer ?? [];
  const filtered = level ? buf.filter((e) => e.level === level) : buf;
  return filtered.slice(-Math.min(MAX_LOG_ENTRIES, Math.max(1, limit))).reverse();
}

export function clearRecentLogs(): number {
  const buf = g.__medicalLogBuffer ?? [];
  const count = buf.length;
  buf.length = 0;
  return count;
}
