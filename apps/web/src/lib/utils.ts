import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function inr(v: string | number | null | undefined): string {
  if (v === null || v === undefined || v === "") return "—";
  const n = Number(v);
  return `₹${n.toLocaleString("en-IN", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
}

export const BRAND = process.env.NEXT_PUBLIC_BRAND_NAME ?? "Nearwell";
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3100";

export function statusLabel(s: string) {
  return s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

export function fmtDate(d: Date | string | null | undefined, withTime = true) {
  if (!d) return "—";
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}) }).format(new Date(d));
}

/** Delivery minutes as text: "38", or "17–40" when only the PIN code is known. */
export const etaText = (t: { etaMins?: number; etaMaxMins?: number }) => (t.etaMaxMins ? `${t.etaMins}–${t.etaMaxMins}` : t.etaMins === undefined ? undefined : String(t.etaMins));

/** Button on an address that can't be delivered to yet. */
export const ADDRESS_TODO = { house: "Add house number", contact: "Add name and mobile number", pin: "Check the map pin" };
