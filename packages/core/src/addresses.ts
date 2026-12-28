import { addresses, db, orders, servicePincodes, users } from "@medical/database";
import { and, eq } from "drizzle-orm";
import { AppError } from "./errors";
import { haversineKm, type LatLng } from "./geo";
import { listServicePincodes, pincodeInfo, type PincodeInfo } from "./pincodes";

/**
 * A place that was only searched has no house number yet (and new customers no name or number). It is kept with those
 * fields empty; nothing can be delivered there until the customer fills them in.
 */
export const addressComplete = (a: { line1: string; recipientName: string; phone: string }) => !!(a.line1.trim() && a.recipientName.trim() && a.phone.trim());

/** Active PIN codes with their centres, to judge addresses with. */
export const servedPins = () => listServicePincodes("", 1000);

/**
 * Has somebody put the pin on the house? Typing a PIN code moves the pin to the centre of its area, and riders would be
 * sent there. A pin on such a centre, or far outside its own PIN code, was therefore never placed.
 */
export function pinPlaced(a: LatLng & { pincode: string }, pins: PincodeInfo[]): boolean {
  const own = pins.find((p) => p.pincode === a.pincode);
  return !(own && haversineKm(a, own) > 15) && !pins.some((p) => haversineKm(a, p) <= 0.03);
}

export type AddressTodo = "house" | "contact" | "pin" | null;

/** What the customer still has to add before anything can be delivered to this address. */
export function addressTodo(a: { line1: string; recipientName: string; phone: string; pincode: string; lat: string | number; lng: string | number }, pins: PincodeInfo[]): AddressTodo {
  if (!a.line1.trim()) return "house";
  if (!addressComplete(a)) return "contact";
  return pinPlaced({ lat: Number(a.lat), lng: Number(a.lng), pincode: a.pincode }, pins) ? null : "pin";
}

export async function assertPinPlaced(a: LatLng & { pincode: string }) {
  if (!pinPlaced(a, await servedPins())) throw new AppError(422, "pin_needed", "Put the map pin of this address on the house, so that the delivery partner finds it");
}

/** Name of an address in the header: "Home - 12, Mill Colony". */
export const addressTitle = (a: { label: string; line1: string; line2: string | null }) => `${a.label} - ${a.line1 || a.line2 || ""}`;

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
 * looking around does not fill the list. `id` is the address that stands for the place, if there is one.
 */
export async function savePickedPlace(userId: number, place: PickedPlace): Promise<{ id: number | null; added: boolean }> {
  const info = place.pincode ? await pincodeInfo(place.pincode) : null;
  if (!info?.active) return { id: null, added: false };
  const mine = await db.select().from(addresses).where(eq(addresses.userId, userId));
  const same = nearest(mine.filter((a) => a.pincode === info.pincode), place, SAME_PLACE_KM);
  if (same) return { id: same.id, added: false };
  // Only the PIN code was picked, not a street: an address there says more.
  if (haversineKm(place, info) <= SAME_PLACE_KM) {
    const known = mine.filter((a) => a.pincode === info.pincode && addressComplete(a));
    const best = known.find((a) => a.isDefault) ?? known[0];
    if (best) return { id: best.id, added: false };
  }

  const name = place.label.trim();
  const area = (!name || name === "Current location" || name === "Selected location" ? info.areaName : name.endsWith(`, ${info.city}`) ? name.slice(0, -info.city.length - 2) : name).slice(0, 255);
  const where = { line2: area, landmark: null, city: info.city, pincode: info.pincode, lat: String(place.lat), lng: String(place.lng) };
  const unfinished = mine.find((a) => !addressComplete(a) && !a.line1.trim());
  if (unfinished) {
    await db.update(addresses).set(where).where(eq(addresses.id, unfinished.id));
    return { id: unfinished.id, added: true };
  }
  const [u] = await db.select({ name: users.name, phone: users.phone }).from(users).where(eq(users.id, userId)).limit(1);
  const [r] = await db.insert(addresses).values({
    ...where,
    userId,
    label: mine.some((a) => a.label.toLowerCase() === "home") ? "Other" : "Home",
    recipientName: u?.name ?? "",
    phone: u?.phone ?? "",
    line1: "",
    isDefault: !mine.length,
  });
  return { id: r.insertId, added: true };
}

type Address = typeof addresses.$inferSelect;

function nearest(list: Address[], place: { lat: number; lng: number }, maxKm: number): Address | null {
  const [best] = list
    .map((a) => ({ a, km: haversineKm(place, { lat: Number(a.lat), lng: Number(a.lng) }) }))
    .filter((x) => x.km <= maxKm)
    .sort((x, y) => x.km - y.km);
  return best?.a ?? null;
}

/** The saved address where the customer is standing, among those we deliver to. A position from GPS or Wi-Fi is never exact, so `maxKm` says how far off it may be. */
export async function savedAddressNear(userId: number, at: { lat: number; lng: number }, maxKm: number): Promise<Address | null> {
  const rows = await db.select({ a: addresses }).from(addresses).innerJoin(servicePincodes, and(eq(servicePincodes.pincode, addresses.pincode), eq(servicePincodes.active, true))).where(eq(addresses.userId, userId));
  return nearest(rows.map((r) => r.a), at, maxKm);
}

/** Deletes an address of the customer. Orders keep their own copy of it (`addressSnapshot`), so only their link to it goes. */
export async function deleteAddress(userId: number, id: number) {
  await db.transaction(async (tx) => {
    const [a] = await tx.select({ id: addresses.id }).from(addresses).where(and(eq(addresses.id, id), eq(addresses.userId, userId))).limit(1).for("update");
    if (!a) return;
    await tx.update(orders).set({ addressId: null }).where(eq(orders.addressId, id));
    await tx.delete(addresses).where(eq(addresses.id, id));
  });
}
