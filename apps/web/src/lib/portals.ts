import type { Role } from "@medical/database";

/** Each portal has its own login page and its own cookie, so one browser can be signed in to several at the same time. */
export type Portal = "shop" | "admin" | "vendor" | "delivery" | "lab" | "doctor";

export const PORTALS: Record<Portal, { home: string; login: string; cookie: string; roles: Role[] }> = {
  shop: { home: "/account", login: "/login", cookie: "mh_session", roles: ["customer"] },
  admin: { home: "/admin", login: "/admin/login", cookie: "mh_admin", roles: ["admin", "support"] },
  vendor: { home: "/vendor", login: "/vendor/login", cookie: "mh_vendor", roles: ["vendor"] },
  delivery: { home: "/delivery-partner", login: "/delivery-partner/login", cookie: "mh_delivery", roles: ["delivery"] },
  lab: { home: "/lab-partner", login: "/lab-partner/login", cookie: "mh_lab", roles: ["lab"] },
  doctor: { home: "/doctor", login: "/doctor/login", cookie: "mh_doctor", roles: ["doctor"] },
};

/** Colour of the login page, also used for the browser bar of a phone. */
export const LOGIN_COLOR: Record<Exclude<Portal, "shop">, string> = { delivery: "#12338f", vendor: "#075450", admin: "#101a2c", lab: "#4a2a7d", doctor: "#6b2342" };

export const isPortal = (v: unknown): v is Portal => typeof v === "string" && Object.hasOwn(PORTALS, v);

export function portalOfRole(role: Role): Portal {
  return (Object.keys(PORTALS) as Portal[]).find((p) => PORTALS[p].roles.includes(role)) ?? "shop";
}

/** The portal that a page belongs to. /doctor is the doctors' own portal, /doctor/<name> is a public page of the shop. */
export function portalOfPath(path: string): Portal {
  if (path === "/doctor" || path === "/doctor/login") return "doctor";
  return (["admin", "vendor", "delivery", "lab"] as const).find((p) => path === PORTALS[p].home || path.startsWith(`${PORTALS[p].home}/`)) ?? "shop";
}

/** A page to open after login: only one inside the same portal. */
export function safeNext(portal: Portal, next: string | undefined): string | undefined {
  if (!next?.startsWith("/") || next.startsWith("//") || next.includes("\\")) return undefined;
  const path = next.split(/[?#]/)[0]!;
  return portalOfPath(path) === portal && path !== PORTALS[portal].login ? next : undefined;
}
