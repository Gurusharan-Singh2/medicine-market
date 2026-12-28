import { route } from "@/lib/api";
import { reverseGeocode } from "@/lib/geocode";
import { setLocation } from "@/lib/location";
import { checkServiceability, PINCODE_RE, savePickedPlace } from "@medical/core";
import { z } from "zod";

const body = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  label: z.string().trim().max(120).default("Selected location"),
  pincode: z.string().regex(PINCODE_RE).optional(),
});

/**
 * Checks a delivery location and, when we deliver to its PIN code, saves it (coordinates, label and PIN code only)
 * in a first-party cookie, and for a logged-in customer in "My addresses". Locations outside our PIN codes are not saved, so the customer has to pick another one.
 */
export const POST = route({ body }, async ({ body, ip, user }) => {
  let { pincode, label } = body;
  if (!pincode) {
    const rev = await reverseGeocode(body.lat, body.lng, ip);
    pincode = rev.pincode;
    if (rev.area && label === "Current location") label = rev.city ? `${rev.area}, ${rev.city}` : rev.area;
  }
  const svc = await checkServiceability({ lat: body.lat, lng: body.lng, pincode });
  const saved = svc.code !== "pincode";
  let addressSaved = false;
  if (saved) {
    const pin = svc.pincode ?? pincode;
    // Logged in: the place also goes to the address book. The location still counts when that fails.
    const customer = user?.role === "customer" ? user : null;
    if (customer) addressSaved = await savePickedPlace(customer.id, { lat: body.lat, lng: body.lng, label, pincode: pin }).catch(() => false);
    await setLocation({ lat: body.lat, lng: body.lng, label, pincode: pin ?? undefined, ...(customer ? { keptFor: customer.id } : {}) });
  }
  return { ...svc, saved, addressSaved, label };
});

export const GET = route({}, async ({ req }) => {
  const u = new URL(req.url);
  const pincode = u.searchParams.get("pincode") ?? undefined;
  return checkServiceability({ lat: Number(u.searchParams.get("lat")), lng: Number(u.searchParams.get("lng")), pincode: pincode && PINCODE_RE.test(pincode) ? pincode : undefined });
});
