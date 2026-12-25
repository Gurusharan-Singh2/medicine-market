import { cities, db, servicePincodes } from "@medical/database";
import { and, asc, eq, sql } from "drizzle-orm";
import { haversineKm, type LatLng } from "./geo";

export interface PincodeInfo {
  pincode: string;
  areaName: string;
  city: string;
  lat: number;
  lng: number;
  active: boolean;
}

export const PINCODE_RE = /^\d{6}$/;

const cols = { pincode: servicePincodes.pincode, areaName: servicePincodes.areaName, city: cities.name, lat: servicePincodes.lat, lng: servicePincodes.lng, active: servicePincodes.active };
const map = (r: { pincode: string; areaName: string; city: string; lat: string; lng: string; active: boolean }): PincodeInfo => ({ ...r, lat: Number(r.lat), lng: Number(r.lng) });

/** Looks up a PIN code in the serviceable list (returns inactive ones too; null when we have never listed it). */
export async function pincodeInfo(pincode: string): Promise<PincodeInfo | null> {
  if (!PINCODE_RE.test(pincode)) return null;
  const [r] = await db.select(cols).from(servicePincodes).innerJoin(cities, eq(cities.id, servicePincodes.cityId)).where(eq(servicePincodes.pincode, pincode)).limit(1);
  return r ? map(r) : null;
}

/** Active PIN codes we deliver to, optionally filtered by area name or PIN prefix. */
export async function listServicePincodes(q = "", limit = 20): Promise<PincodeInfo[]> {
  const term = q.trim().slice(0, 60);
  const where = term ? and(eq(servicePincodes.active, true), sql`(${servicePincodes.areaName} LIKE ${`%${term}%`} OR ${servicePincodes.pincode} LIKE ${`${term}%`} OR ${cities.name} LIKE ${`%${term}%`})`) : eq(servicePincodes.active, true);
  const rows = await db.select(cols).from(servicePincodes).innerJoin(cities, eq(cities.id, servicePincodes.cityId)).where(where).orderBy(asc(servicePincodes.areaName)).limit(limit);
  return rows.map(map);
}

/** Nearest listed PIN code centre within maxKm — a fallback when a location has no PIN code (e.g. GPS without reverse geocoding). */
export async function nearestPincode(p: LatLng, maxKm = 5): Promise<PincodeInfo | null> {
  const d = 0.06 * maxKm;
  const rows = await db
    .select(cols)
    .from(servicePincodes)
    .innerJoin(cities, eq(cities.id, servicePincodes.cityId))
    .where(sql`${servicePincodes.lat} BETWEEN ${p.lat - d} AND ${p.lat + d} AND ${servicePincodes.lng} BETWEEN ${p.lng - d} AND ${p.lng + d}`);
  let best: PincodeInfo | null = null;
  let bestKm = maxKm;
  for (const r of rows.map(map)) {
    const km = haversineKm(p, r);
    if (km <= bestKm) {
      best = r;
      bestKm = km;
    }
  }
  return best;
}

/** Resolves the PIN code for a location (given explicitly, or the nearest listed one) and whether we deliver there. */
export async function resolvePincode(p: LatLng & { pincode?: string | null }): Promise<{ pincode: string | null; active: boolean; info: PincodeInfo | null }> {
  if (p.pincode && PINCODE_RE.test(p.pincode)) {
    const info = await pincodeInfo(p.pincode);
    return { pincode: p.pincode, active: !!info?.active, info };
  }
  const info = await nearestPincode(p);
  return { pincode: info?.pincode ?? null, active: !!info?.active, info };
}

export function pincodeReason(pincode: string | null) {
  return pincode ? `We don't deliver to PIN code ${pincode} yet.` : "We are not available at this location yet.";
}
