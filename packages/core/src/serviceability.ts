import { memoize } from "./redis";
/**
 * Location & serviceability engine.
 * 0. The location must be in an active serviceable PIN code (service_pincodes).
 * 1. Resolve the city/zone for a point.
 * 2. Effective radius = min(global max, city max, zone max, vendor radius).
 * 3. Straight-line distance (ST_Distance_Sphere) shortlists vendors; road distance decides final eligibility.
 */
import { cities, db, vendorLicences, vendors, zones } from "@medical/database";
import { and, eq, sql } from "drizzle-orm";
import { boundingBox, haversineKm, pointInPolygon, roadProvider, type LatLng } from "./geo";
import { getSetting } from "./settings";
import { pincodeReason, resolvePincode } from "./pincodes";

export interface Serviceability {
  serviceable: boolean;
  reason?: string;
  /** "pincode" = we don't deliver to this PIN code/location at all (customer must pick another location). */
  code?: "pincode";
  pincode?: string | null;
  areaName?: string;
  city?: { id: number; name: string; slug: string };
  zone?: { id: number; name: string } | null;
  maxRadiusKm: number;
  nearestVendorKm?: number;
  etaMins?: number;
  vendorCount: number;
}

async function resolveAreaUncached(p: LatLng) {
  const cityRows = await db.select().from(cities).where(eq(cities.active, true));
  const svc = await getSetting("service");
  let best: { city: (typeof cityRows)[number]; km: number } | null = null;
  for (const c of cityRows) {
    const km = haversineKm(p, { lat: Number(c.lat), lng: Number(c.lng) });
    if (km <= 30 && (!best || km < best.km)) best = { city: c, km };
  }
  if (!best) return null;
  const zoneRows = await db.select().from(zones).where(and(eq(zones.cityId, best.city.id), eq(zones.active, true)));
  let zone: (typeof zoneRows)[number] | null = null;
  let zoneKm = Infinity;
  for (const z of zoneRows) {
    const inside = z.polygon && z.polygon.length >= 3 ? pointInPolygon(p, z.polygon) : haversineKm(p, { lat: Number(z.centerLat), lng: Number(z.centerLng) }) <= Number(z.radiusKm);
    const km = haversineKm(p, { lat: Number(z.centerLat), lng: Number(z.centerLng) });
    if (inside && km < zoneKm) {
      zone = z;
      zoneKm = km;
    }
  }
  const caps = [svc.maxRadiusKm, best.city.maxRadiusKm ? Number(best.city.maxRadiusKm) : Infinity, zone?.maxRadiusKm ? Number(zone.maxRadiusKm) : Infinity];
  return { city: best.city, zone, maxRadiusKm: Math.min(...caps) };
}

export interface NearbyVendor {
  id: number;
  businessName: string;
  lat: number;
  lng: number;
  straightKm: number;
  radiusKm: number;
  avgPrepMins: number;
  rating: number;
  acceptanceRate: number;
  openTime: string;
  closeTime: string;
  open24x7: boolean;
  userId: number;
}

export function isOpenNow(v: { openTime: string; closeTime: string; open24x7: boolean }, at = new Date(), timeZone = "Asia/Kolkata"): boolean {
  if (v.open24x7) return true;
  const hm = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hour12: false }).format(at).replace("24:", "00:");
  return v.openTime <= v.closeTime ? hm >= v.openTime && hm < v.closeTime : hm >= v.openTime || hm < v.closeTime;
}

/** Approved, retail-licensed, accepting vendors whose own radius and the area radius cover the point. */
async function nearbyRetailVendorsUncached(p: LatLng, maxRadiusKm: number): Promise<NearbyVendor[]> {
  const bb = boundingBox(p, maxRadiusKm);
  const dist = sql<number>`ST_Distance_Sphere(POINT(${vendors.lng}, ${vendors.lat}), POINT(${p.lng}, ${p.lat})) / 1000`;
  const rows = await db
    .select({
      id: vendors.id,
      userId: vendors.userId,
      businessName: vendors.businessName,
      lat: vendors.lat,
      lng: vendors.lng,
      radiusKm: vendors.serviceRadiusKm,
      avgPrepMins: vendors.avgPrepMins,
      rating: vendors.rating,
      acceptanceRate: vendors.acceptanceRate,
      openTime: vendors.openTime,
      closeTime: vendors.closeTime,
      open24x7: vendors.open24x7,
      straightKm: dist,
    })
    .from(vendors)
    .where(
      and(
        eq(vendors.kycStatus, "approved"),
        eq(vendors.acceptingOrders, true),
        sql`${vendors.lat} BETWEEN ${bb.minLat} AND ${bb.maxLat}`,
        sql`${vendors.lng} BETWEEN ${bb.minLng} AND ${bb.maxLng}`,
        sql`EXISTS (SELECT 1 FROM ${vendorLicences} vl WHERE vl.vendor_id = ${vendors.id} AND vl.type = 'retail' AND vl.verified = 1 AND vl.valid_to >= CURRENT_DATE)`,
      ),
    )
    .orderBy(dist);
  return rows
    .map((r) => ({ ...r, lat: Number(r.lat), lng: Number(r.lng), straightKm: Number(r.straightKm), radiusKm: Number(r.radiusKm), rating: Number(r.rating), acceptanceRate: Number(r.acceptanceRate) }))
    .filter((r) => r.straightKm <= Math.min(maxRadiusKm, r.radiusKm));
}

async function checkServiceabilityUncached(p: LatLng & { pincode?: string | null }): Promise<Serviceability> {
  const pc = await resolvePincode(p);
  if (!pc.active) return { serviceable: false, code: "pincode", pincode: pc.pincode, reason: pincodeReason(pc.pincode), maxRadiusKm: 0, vendorCount: 0 };
  const area = await resolveArea(p);
  if (!area) return { serviceable: false, reason: "We are not in your city yet.", maxRadiusKm: 0, vendorCount: 0 };
  const svc = await getSetting("service");
  const vs = (await nearbyRetailVendors(p, area.maxRadiusKm)).filter((v) => isOpenNow(v, new Date(), svc.timeZone));
  const base = { pincode: pc.pincode, areaName: pc.info?.areaName, city: { id: area.city.id, name: area.city.name, slug: area.city.slug }, zone: area.zone ? { id: area.zone.id, name: area.zone.name } : null, maxRadiusKm: area.maxRadiusKm };
  if (!vs.length) return { ...base, serviceable: false, reason: "No partner pharmacy is open within delivery range right now.", vendorCount: 0 };
  const nearest = vs[0]!;
  const route = await roadProvider().route({ lat: nearest.lat, lng: nearest.lng }, p);
  if (route.km > area.maxRadiusKm * 1.5) return { ...base, serviceable: false, reason: "Address is outside the delivery area.", vendorCount: 0 };
  // ETA = vendor prep + partner reaching pharmacy (~5 min) + ride time
  const etaMins = nearest.avgPrepMins + 5 + route.minutes;
  return { ...base, serviceable: true, nearestVendorKm: Math.round(nearest.straightKm * 10) / 10, etaMins, vendorCount: vs.length };
}

/** Cached for 300s (memory + Redis). */
export const resolveArea = memoize("area", 300, resolveAreaUncached);

/** Cached for 60s (memory + Redis). */
export const nearbyRetailVendors = memoize("nearby", 60, nearbyRetailVendorsUncached);

/** Cached for 60s (memory + Redis). */
export const checkServiceability = memoize("svc", 60, checkServiceabilityUncached);
