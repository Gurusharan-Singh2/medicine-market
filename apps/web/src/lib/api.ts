import "server-only";
import { AppError, can, getSessionUser, recordLog, type Permission, type SessionUser } from "@medical/core";
import type { Role } from "@medical/database";
import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { z, type ZodType } from "zod";

export const SESSION_COOKIE = "mh_session";

export function clientIp(h: Headers): string {
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "local").trim();
}

/** Session from the httpOnly cookie, or a Bearer token (for future Capacitor mobile apps). */
export async function currentUser(): Promise<SessionUser | null> {
  const h = await headers();
  const auth = h.get("authorization");
  if (auth?.startsWith("Bearer ")) return getSessionUser(auth.slice(7));
  const c = await cookies();
  return getSessionUser(c.get(SESSION_COOKIE)?.value);
}

function sameOrigin(req: Request): boolean {
  if (req.headers.get("authorization")?.startsWith("Bearer ")) return true; // token clients are not CSRF-prone
  const origin = req.headers.get("origin") ?? req.headers.get("referer");
  if (!origin) return false;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    const o = new URL(origin);
    const allowed = (process.env.ALLOWED_ORIGINS ?? "").split(",").filter(Boolean);
    return o.host === host || allowed.includes(o.origin);
  } catch {
    return false;
  }
}

interface Options<S extends ZodType | undefined> {
  auth?: boolean;
  roles?: Role[];
  permission?: Permission;
  body?: S;
  /** Skip the Origin check (only for server-to-server endpoints like signed webhooks). */
  csrfExempt?: boolean;
}

type Ctx<S> = { req: Request; user: SessionUser | null; body: S extends ZodType ? z.infer<S> : undefined; ip: string; params: Record<string, string> };

/** API route wrapper: auth, RBAC, CSRF origin check, Zod validation and uniform JSON errors. */
export function route<S extends ZodType | undefined = undefined>(opts: Options<S>, handler: (ctx: Ctx<S>) => Promise<unknown>) {
  return async (req: Request, routeCtx: { params: Promise<Record<string, string>> }) => {
    const startedAt = Date.now();
    const url = new URL(req.url);
    let userId: number | undefined;
    /**
     * One log line per request. Never add the request body, the query string or the response here: they hold phone numbers,
     * login codes, addresses and patient details.
     */
    const log = (status: number, extra: { code?: string; fields?: string[]; err?: unknown } = {}) => {
      if (url.pathname === "/api/v1/admin/logs" && status < 500) return;
      const level = status >= 500 ? "error" : status >= 400 ? "warn" : "info";
      recordLog(level, `${req.method} ${url.pathname} ${status}${extra.code ? ` ${extra.code}` : ""}`, { method: req.method, path: url.pathname, status, durationMs: Date.now() - startedAt, userId, ...extra });
    };
    try {
      const mutating = !["GET", "HEAD", "OPTIONS"].includes(req.method);
      if (mutating && !opts.csrfExempt && !sameOrigin(req)) throw new AppError(403, "csrf", "Request origin not allowed");
      const needsAuth = opts.auth || opts.roles || opts.permission;
      const user = await currentUser();
      userId = user?.id;
      if (needsAuth && !user) throw new AppError(401, "unauthorized", "Please log in");
      if (opts.roles && user && !opts.roles.includes(user.role)) throw new AppError(403, "forbidden", "You do not have access to this resource");
      if (opts.permission && user && !can(user.role, opts.permission)) throw new AppError(403, "forbidden", "You do not have permission for this action");
      let body: unknown = undefined;
      if (opts.body) {
        const raw = req.method === "GET" ? Object.fromEntries(url.searchParams) : await req.json().catch(() => ({}));
        const parsed = opts.body.safeParse(raw);
        if (!parsed.success) throw new AppError(400, "validation", parsed.error.issues[0]?.message ?? "Invalid input", z.flattenError(parsed.error).fieldErrors);
        body = parsed.data;
      }
      const params = (await routeCtx?.params) ?? {};
      const result = await handler({ req, user, body: body as Ctx<S>["body"], ip: clientIp(req.headers), params });
      if (result instanceof Response) {
        log(result.status);
        return result;
      }
      log(200);
      return NextResponse.json(result ?? { ok: true }, { headers: { "Cache-Control": "no-store" } });
    } catch (e) {
      if (e instanceof AppError) {
        // For wrong input, the names of the fields help to find the cause; their values stay out.
        log(e.status, { code: e.code, fields: e.code === "validation" && e.details ? Object.keys(e.details) : undefined });
        return NextResponse.json({ error: { code: e.code, message: e.message, details: e.details } }, { status: e.status });
      }
      log(500, { code: "unhandled", err: e });
      return NextResponse.json({ error: { code: "server_error", message: "Something went wrong. Please try again." } }, { status: 500 });
    }
  };
}

export function sessionCookieOptions(expires: Date) {
  return { httpOnly: true, sameSite: "lax" as const, secure: process.env.COOKIE_SECURE === "true" || (process.env.NODE_ENV === "production" && process.env.COOKIE_SECURE !== "false"), path: "/", expires };
}

export function intParam(v: string | undefined): number {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) throw new AppError(400, "bad_request", "Invalid id");
  return n;
}
