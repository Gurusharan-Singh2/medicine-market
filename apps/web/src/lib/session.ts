import "server-only";
import { can, type Permission, type SessionUser } from "@medical/core";
import type { Role } from "@medical/database";
import { redirect } from "next/navigation";
import { currentUser } from "./api";
import { portalOfRole, PORTALS } from "./portals";

/** Server-component guard: redirects to the login page of the portal that these roles belong to (the shop without roles). */
export async function requireUser(opts: { roles?: Role[]; permission?: Permission; next?: string } = {}): Promise<SessionUser> {
  const portal = opts.roles?.length ? portalOfRole(opts.roles[0]!) : "shop";
  const { home, login } = PORTALS[portal];
  const u = await currentUser(portal);
  if (!u) redirect(opts.next === home && portal !== "shop" ? login : `${login}?next=${encodeURIComponent(opts.next ?? home)}`);
  if ((opts.roles && !opts.roles.includes(u.role)) || (opts.permission && !can(u.role, opts.permission))) redirect(home);
  return u;
}
