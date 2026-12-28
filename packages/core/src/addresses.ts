import { addresses, db, users } from "@medical/database";
import { eq } from "drizzle-orm";
import { haversineKm } from "./geo";
import { pincodeInfo } from "./pincodes";

/**
 * A place that was only searched has no house number yet (and new customers no name or number). It is kept with those
 * fields empty; nothing can be delivered there until the customer fills them in.
 */
export const addressComplete = (a: { line1: string; recipientName: string; phone: string }) => !!(a.line1.trim() && a.recipientName.trim() && a.phone.trim());

export interface PickedPlace {
  lat: number;
  lng: number;
  label: string;
  pincode?: string | null;
}

/** Two pins this close together are the same address. */
const SAME_PLACE_KM = 0.1;

/**
 * Keeps the delivery place a customer picked in their address book. Only places in PIN codes we serve are kept, and
 * places they already have are not added again. A place still without a house number is replaced by the next pick, so
 * looking around does not fill the list. Returns true when the address book changed.
 */
export async function savePickedPlace(userId: number, place: PickedPlace): Promise<boolean> {
  const info = place.pincode ? await pincodeInfo(place.pincode) : null;
  if (!info?.active) return false;
  const mine = await db.select().from(addresses).where(eq(addresses.userId, userId));
  if (mine.some((a) => a.pincode === info.pincode && haversineKm(place, { lat: Number(a.lat), lng: Number(a.lng) }) <= SAME_PLACE_KM)) return false;
  // Only the PIN code was picked, not a street: an address there says more.
  if (haversineKm(place, info) <= SAME_PLACE_KM && mine.some((a) => a.pincode === info.pincode && addressComplete(a))) return false;

  const name = place.label.trim();
  const area = (!name || name === "Current location" || name === "Selected location" ? info.areaName : name.endsWith(`, ${info.city}`) ? name.slice(0, -info.city.length - 2) : name).slice(0, 255);
  const where = { line2: area, landmark: null, city: info.city, pincode: info.pincode, lat: String(place.lat), lng: String(place.lng) };
  const unfinished = mine.find((a) => !addressComplete(a) && !a.line1.trim());
  if (unfinished) {
    await db.update(addresses).set(where).where(eq(addresses.id, unfinished.id));
    return true;
  }
  const [u] = await db.select({ name: users.name, phone: users.phone }).from(users).where(eq(users.id, userId)).limit(1);
  await db.insert(addresses).values({
    ...where,
    userId,
    label: mine.some((a) => a.label.toLowerCase() === "home") ? "Other" : "Home",
    recipientName: u?.name ?? "",
    phone: u?.phone ?? "",
    line1: "",
    isDefault: !mine.length,
  });
  return true;
}
