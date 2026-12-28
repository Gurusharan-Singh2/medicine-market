import { memoize } from "./redis";
/**
 * Location & serviceability engine.
 * 0. The location must be in an active serviceable PIN code (service_pincodes).
 * 1. Resolve the city/zone for a point.
 * 2. Effective radius = min(global max, city max, zone max, vendor radius).
 *    A pharmacy that reaches the centre of a PIN code we serve delivers in all of that PIN code, up to PIN_REACH_KM away.
 * 3. Straight-line distance (ST_Distance_Sphere) shortlists vendors; road distance decides final eligibility.
 */
import { cities, db, servicePincodes, vendorLicences, vendors, zones, SHOP_SECTION } from "@medical/database";
import { and, asc, eq, sql } from "drizzle-orm";
import { boundingBox, deliveryTime, haversineKm, pointInPolygon, roadProvider, type LatLng } from "./geo";
import { getSetting } from "./settings";
import { pincodeInfo, pincodeReason, resolvePincode } from "./pincodes";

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
  /** Set when only the PIN code is known: the delivery takes etaMins to etaMaxMins. */
  etaMaxMins?: number;
  vendorCount: number;
}

type City = typeof cities.$inferSelect;
type Zone = typeof zones.$inferSelect;

/** City (centre within 30 km) and zone of a point, and how far pharmacies may deliver there. Expects active rows only. */
function areaOf(p: LatLng, cityRows: City[], zoneRows: Zone[], globalMaxKm: number) {
  let best: { city: City; km: number } | null = null;
  for (const c of cityRows) {
    const km = haversineKm(p, { lat: Number(c.lat), lng: Number(c.lng) });
    if (km <= 30 && (!best || km < best.km)) best = { city: c, km };
  }
  if (!best) return null;
  let zone: Zone | null = null;
  let zoneKm = Infinity;
  for (const z of zoneRows) {
    if (z.cityId !== best.city.id) continue;
    const km = haversineKm(p, { lat: Number(z.centerLat), lng: Number(z.centerLng) });
    const inside = z.polygon && z.polygon.length >= 3 ? pointInPolygon(p, z.polygon) : km <= Number(z.radiusKm);
    if (inside && km < zoneKm) {
      zone = z;
      zoneKm = km;
    }
  }
  const caps = [globalMaxKm, best.city.maxRadiusKm ? Number(best.city.maxRadiusKm) : Infinity, zone?.maxRadiusKm ? Number(zone.maxRadiusKm) : Infinity];
  return { city: best.city, zone, maxRadiusKm: Math.min(...caps) };
}

async function resolveAreaUncached(p: LatLng) {
  const [cityRows, zoneRows, svc] = await Promise.all([db.select().from(cities).where(eq(cities.active, true)), db.select().from(zones).where(eq(zones.active, true)), getSetting("service")]);
  return areaOf(p, cityRows, zoneRows, svc.maxRadiusKm);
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

/** Village PIN codes are wider than the usual radius: how far (straight line) a pharmacy goes inside a PIN code whose centre it covers. */
export const PIN_REACH_KM = 12;

/**
 * Approved, retail-licensed, accepting vendors whose own radius and the area radius cover the point, or the centre of
 * its PIN code when we serve that one (then up to PIN_REACH_KM from the point). Nearest first.
 */
async function nearbyRetailVendorsUncached(p: LatLng & { pincode?: string | null }, maxRadiusKm: number): Promise<NearbyVendor[]> {
  const pin = p.pincode ? await pincodeInfo(p.pincode) : null;
  const centre = pin?.active ? pin : null;
  const bb = boundingBox(p, centre ? Math.max(maxRadiusKm, PIN_REACH_KM) : maxRadiusKm);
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
        eq(vendors.sectionId, SHOP_SECTION),
        eq(vendors.acceptingOrders, true),
        sql`${vendors.lat} BETWEEN ${bb.minLat} AND ${bb.maxLat}`,
        sql`${vendors.lng} BETWEEN ${bb.minLng} AND ${bb.maxLng}`,
        sql`EXISTS (SELECT 1 FROM ${vendorLicences} vl WHERE vl.vendor_id = ${vendors.id} AND vl.type = 'retail' AND vl.verified = 1 AND vl.valid_to >= CURRENT_DATE)`,
      ),
    )
    .orderBy(dist);
  return rows
    .map((r) => ({ ...r, lat: Number(r.lat), lng: Number(r.lng), straightKm: Number(r.straightKm), radiusKm: Number(r.radiusKm), rating: Number(r.rating), acceptanceRate: Number(r.acceptanceRate) }))
    .filter((r) => {
      const reach = Math.min(maxRadiusKm, r.radiusKm);
      return r.straightKm <= reach || (!!centre && r.straightKm <= PIN_REACH_KM && haversineKm(r, centre) <= reach);
    });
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
  if (route.km > Math.max(area.maxRadiusKm, nearest.straightKm) * 1.5) return { ...base, serviceable: false, reason: "Address is outside the delivery area.", vendorCount: 0 };
  const eta = deliveryTime(p, pc.info, nearest.avgPrepMins, route.minutes, Math.min(area.maxRadiusKm, nearest.radiusKm));
  return { ...base, serviceable: true, nearestVendorKm: Math.round(nearest.straightKm * 10) / 10, ...eta, vendorCount: vs.length };
}

/** Cached for 300s (memory + Redis). */
export const resolveArea = memoize("area", 300, resolveAreaUncached);

/** Cached for 60s (memory + Redis). */
export const nearbyRetailVendors = memoize("nearby", 60, nearbyRetailVendorsUncached);

/** Cached for 60s (memory + Redis). */
export const checkServiceability = memoize("svc", 60, checkServiceabilityUncached);

export interface PincodeCoverage {
  pincode: string;
  areaName: string;
  cityId: number;
  city: string;
  zoneId: number | null;
  lat: number;
  lng: number;
  active: boolean;
  /** Approved pharmacies with a valid licence that take orders and reach this place (opening hours not counted). */
  pharmacies: number;
  /** Why customers here can't order although the PIN code is on. */
  problem: "city" | "place" | "pharmacy" | null;
  /** The city that the map position really belongs to, if it is not `city`. */
  mapCity: string | null;
}

/** All PIN codes for the admin page, checked with the same distances as an order. */
export async function pincodeCoverage(): Promise<PincodeCoverage[]> {
  const [pins, cityRows, zoneRows, shops, svc] = await Promise.all([
    db.select().from(servicePincodes).orderBy(asc(servicePincodes.pincode)),
    db.select().from(cities),
    db.select().from(zones),
    db
      .select({ lat: vendors.lat, lng: vendors.lng, radiusKm: vendors.serviceRadiusKm })
      .from(vendors)
      .where(and(eq(vendors.kycStatus, "approved"), eq(vendors.sectionId, SHOP_SECTION), eq(vendors.acceptingOrders, true), sql`EXISTS (SELECT 1 FROM ${vendorLicences} vl WHERE vl.vendor_id = ${vendors.id} AND vl.type = 'retail' AND vl.verified = 1 AND vl.valid_to >= CURRENT_DATE)`)),
    getSetting("service"),
  ]);
  return pins.map((p) => {
    const at = { lat: Number(p.lat), lng: Number(p.lng) };
    const area = areaOf(at, cityRows.filter((c) => c.active), zoneRows.filter((z) => z.active), svc.maxRadiusKm);
    const pharmacies = area ? shops.filter((v) => haversineKm(at, { lat: Number(v.lat), lng: Number(v.lng) }) <= Math.min(area.maxRadiusKm, Number(v.radiusKm))).length : 0;
    return { pincode: p.pincode, areaName: p.areaName, cityId: p.cityId, city: cityRows.find((c) => c.id === p.cityId)?.name ?? "", zoneId: p.zoneId, ...at, active: p.active, pharmacies, mapCity: area && area.city.id !== p.cityId ? area.city.name : null, problem: !p.active ? null : !area ? "city" : area.city.id !== p.cityId ? "place" : !pharmacies ? "pharmacy" : null };
  });
}
