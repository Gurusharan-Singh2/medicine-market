import "server-only";
import { cookies } from "next/headers";
import { checkServiceability, nearbyRetailVendors, resolveArea } from "@medical/core";
import { cache } from "react";
import { etaText } from "./utils";

export interface SavedLocation {
  lat: number;
  lng: number;
  label: string;
  pincode?: string;
}

export const LOCATION_COOKIE = "mh_loc";

export const getLocation = cache(async (): Promise<SavedLocation | null> => {
  const raw = (await cookies()).get(LOCATION_COOKIE)?.value;
  if (!raw) return null;
  try {
    const v = JSON.parse(decodeURIComponent(raw)) as SavedLocation;
    if (typeof v.lat === "number" && typeof v.lng === "number") return { lat: v.lat, lng: v.lng, label: String(v.label ?? "").slice(0, 80), pincode: /^\d{6}$/.test(String(v.pincode)) ? String(v.pincode) : undefined };
  } catch {
    /* ignore */
  }
  return null;
});

/** Vendor ids that can serve the saved location (for location-based availability and pricing). */
export const servingVendorIds = cache(async (loc: SavedLocation | null): Promise<number[] | undefined> => {
  if (!loc) return undefined;
  const area = await resolveArea(loc);
  if (!area) return [];
  return (await nearbyRetailVendors(loc, area.maxRadiusKm)).map((v) => v.id);
});


/** Delivery time in minutes ("38", or "17–40" when only the PIN code is known) for the saved location — memoised per request. */
export const deliveryEta = cache(async (): Promise<string | undefined> => {
  const loc = await getLocation();
  if (!loc) return undefined;
  const s = await checkServiceability(loc).catch(() => null);
  return s?.serviceable ? etaText(s) : undefined;
});
