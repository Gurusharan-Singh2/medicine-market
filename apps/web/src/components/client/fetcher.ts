"use client";
import { portalOfPath, PORTALS } from "@/lib/portals";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: Record<string, string[]>,
  ) {
    super(message);
  }
}

export async function api<T = unknown>(url: string, init: { method?: string; body?: unknown; form?: FormData } = {}): Promise<T> {
  const portal = portalOfPath(location.pathname);
  const res = await fetch(url, {
    method: init.method ?? (init.body || init.form ? "POST" : "GET"),
    headers: { "x-portal": portal, ...(init.form ? {} : { "Content-Type": "application/json" }) },
    body: init.form ?? (init.body !== undefined ? JSON.stringify(init.body) : undefined),
    credentials: "same-origin",
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as { error?: { code: string; message: string; details?: Record<string, string[]> } };
  // A portal without a login can do nothing, so go back to its login page when the session has ended.
  if (res.status === 401 && json.error?.code === "unauthorized" && portal !== "shop" && location.pathname !== PORTALS[portal].login && !url.includes("/auth/")) location.assign(PORTALS[portal].login);
  if (!res.ok) throw new ApiError(res.status, json.error?.code ?? "error", json.error?.message ?? "Request failed", json.error?.details);
  return json as T;
}
