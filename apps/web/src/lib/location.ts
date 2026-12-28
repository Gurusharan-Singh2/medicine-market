import "server-only";
import { cookies } from "next/headers";
import { addressTitle, checkServiceability, logger, nearbyRetailVendors, resolveArea, savePickedPlace } from "@medical/core";
import { addresses, db } from "@medical/database";
import { eq } from "drizzle-orm";
import { cache } from "react";
import { etaText } from "./utils";

export interface SavedLocation {
  lat: number;
  lng: number;
  label: string;
  pincode?: string;
  /** Customer whose address book already has this place, so that a later login does not bring back a deleted address. */
  keptFor?: number;
  /** The saved address of that customer that is selected. */
  addressId?: number;
}

export const LOCATION_COOKIE = "mh_loc";

export const getLocation = cache(async (): Promise<SavedLocation | null> => {
  const raw = (await cookies()).get(LOCATION_COOKIE)?.value;
  if (!raw) return null;
  try {
    const v = JSON.parse(decodeURIComponent(raw)) as SavedLocation;
    if (typeof v.lat === "number" && typeof v.lng === "number") return { lat: v.lat, lng: v.lng, label: String(v.label ?? "").slice(0, 80), pincode: /^\d{6}$/.test(String(v.pincode)) ? String(v.pincode) : undefined, ...(Number.isInteger(v.keptFor) ? { keptFor: v.keptFor, ...(Number.isInteger(v.addressId) ? { addressId: v.addressId } : {}) } : {}) };
  } catch {
    /* ignore */
  }
  return null;
});

/** Remembers the delivery place in this browser. */
export async function setLocation(loc: SavedLocation) {
  const v = { ...loc, lat: Math.round(loc.lat * 1e5) / 1e5, lng: Math.round(loc.lng * 1e5) / 1e5, label: loc.label.slice(0, 80) };
  (await cookies()).set(LOCATION_COOKIE, encodeURIComponent(JSON.stringify(v)), { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 90 });
}

/** Id of the saved address the customer has selected as delivery place. */
export async function selectedAddressId(userId: number | undefined): Promise<number | null> {
  const loc = await getLocation();
  return userId && loc?.keptFor === userId ? (loc.addressId ?? null) : null;
}

/**
 * Makes a picked place the delivery place of a customer, by way of the address that stands for it. The place then has
 * exactly the position of that address, so that the cart and checkout ask the same delivery charge.
 */
export async function selectForCustomer(userId: number, place: { lat: number; lng: number; label: string; pincode?: string }): Promise<SavedLocation & { added: boolean }> {
  const { id, added } = await savePickedPlace(userId, place);
  const [a] = id && !added ? await db.select().from(addresses).where(eq(addresses.id, id)).limit(1) : [];
  const loc: SavedLocation = { ...(a ? { lat: Number(a.lat), lng: Number(a.lng), label: addressTitle(a), pincode: a.pincode } : place), keptFor: userId, addressId: id ?? undefined };
  await setLocation(loc);
  return { ...loc, added };
}

/** After a login: the place picked as a guest goes to the customer's address book. A problem here never stops the login. */
export async function keepLocationAfterLogin(user: { id: number; role: string }): Promise<SavedLocation | null> {
  if (user.role !== "customer") return null;
  try {
    const loc = await getLocation();
    if (!loc || loc.keptFor === user.id) return loc;
    return await selectForCustomer(user.id, loc);
  } catch (e) {
    logger.warn({ err: e instanceof Error ? e.message : String(e) }, "picked place not saved at login");
  }
  return null;
}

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
