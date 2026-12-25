import { clearRecentLogs, getRecentLogs, type LogLevel } from "@medical/core";
import { route } from "@/lib/api";

export const runtime = "nodejs";

const LEVELS = new Set<LogLevel>(["debug", "info", "warn", "error"]);

export const GET = route(
  { roles: ["admin"], permission: "audit.view" },
  async ({ req }) => {
    const sp = new URL(req.url).searchParams;
    const limit = Math.min(200, Math.max(1, Number(sp.get("limit") ?? 100) || 100));
    const levelParam = sp.get("level") as LogLevel | null;
    const level = levelParam && LEVELS.has(levelParam) ? levelParam : undefined;
    const logs = getRecentLogs(limit, level);
    return { count: logs.length, note: "Shows recent logs from the current server instance; full history is in Vercel Runtime Logs (pino JSON).", logs };
  },
);

export const DELETE = route(
  { roles: ["admin"], permission: "settings.manage" },
  async () => {
    const cleared = clearRecentLogs();
    return { ok: true, cleared };
  },
);
