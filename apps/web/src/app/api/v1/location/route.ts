import { route } from "@/lib/api";
import { reverseGeocode } from "@/lib/geocode";
import { selectForCustomer, setLocation } from "@/lib/location";
import { addressTitle, checkServiceability, notFound, PINCODE_RE, savedAddressNear } from "@medical/core";
import { addresses, db } from "@medical/database";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

const body = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  label: z.string().trim().max(120).default("Selected location"),
  pincode: z.string().regex(PINCODE_RE).optional(),
  /** A saved address of the customer; its own position counts. */
  addressId: z.number().int().positive().optional(),
  /** The position comes from the device, `accuracy` metres exact. */
  detected: z.boolean().optional(),
  accuracy: z.number().min(0).optional(),
});

/**
 * Checks a delivery location and, when we deliver to its PIN code, saves it (coordinates, label and PIN code only)
 * in a first-party cookie, and for a logged-in customer in "My addresses". Locations outside our PIN codes are not saved, so the customer has to pick another one.
 */
export const POST = route({ body }, async ({ body, ip, user }) => {
  const customer = user?.role === "customer" ? user : null;
  let { lat, lng, pincode, label } = body;

  // A saved address: chosen from the list, or the one where the customer is standing now.
  let address = null;
  if (customer && body.addressId) {
    [address] = await db.select().from(addresses).where(and(eq(addresses.id, body.addressId), eq(addresses.userId, customer.id))).limit(1);
    if (!address) throw notFound("This address was deleted");
  } else if (customer && body.detected) {
    address = await savedAddressNear(customer.id, body, Math.min(1, Math.max(0.2, (body.accuracy ?? 0) / 1000)));
  }
  if (address) {
    [lat, lng, pincode, label] = [Number(address.lat), Number(address.lng), address.pincode, addressTitle(address)];
  } else if (!pincode) {
    const rev = await reverseGeocode(lat, lng, ip);
    pincode = rev.pincode;
    if (rev.area && label === "Current location") label = rev.city ? `${rev.area}, ${rev.city}` : rev.area;
  }

  const svc = await checkServiceability({ lat, lng, pincode });
  const saved = svc.code !== "pincode";
  let addressId = address?.id ?? null;
  let addressSaved = false;
  if (saved) {
    const pin = svc.pincode ?? pincode ?? undefined;
    if (customer && !address) {
      // A new place also goes to the address book. The location still counts when that fails.
      const place = { lat, lng, label, pincode: pin };
      const kept = await selectForCustomer(customer.id, place).catch(() => null);
      if (kept) [addressId, addressSaved, label] = [kept.addressId ?? null, kept.added, kept.label];
      else await setLocation(place);
    } else await setLocation({ lat, lng, label, pincode: pin, ...(customer && addressId ? { keptFor: customer.id, addressId } : {}) });
  }
  return { ...svc, saved, addressId, addressSaved, label };
});

export const GET = route({}, async ({ req }) => {
  const u = new URL(req.url);
  const pincode = u.searchParams.get("pincode") ?? undefined;
  return checkServiceability({ lat: Number(u.searchParams.get("lat")), lng: Number(u.searchParams.get("lng")), pincode: pincode && PINCODE_RE.test(pincode) ? pincode : undefined });
});
