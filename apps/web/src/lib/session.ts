import "server-only";
import { can, PORTAL_HOME, type Permission, type SessionUser } from "@medical/core";
import type { Role } from "@medical/database";
import { redirect } from "next/navigation";
import { currentUser } from "./api";

/** Server-component guard: redirects to login, or to the user's own portal on role mismatch. */
export async function requireUser(opts: { roles?: Role[]; permission?: Permission; next?: string } = {}): Promise<SessionUser> {
  const u = await currentUser();
  if (!u) redirect(`/login?next=${encodeURIComponent(opts.next ?? "/account")}${opts.roles && !opts.roles.includes("customer") ? "&staff=1" : ""}`);
  if (opts.roles && !opts.roles.includes(u.role)) redirect(PORTAL_HOME[u.role]);
  if (opts.permission && !can(u.role, opts.permission)) redirect(PORTAL_HOME[u.role]);
  return u;
}
