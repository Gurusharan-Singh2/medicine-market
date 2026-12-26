import { route } from "@/lib/api";
import { reverseGeocode } from "@/lib/geocode";
import { LOCATION_COOKIE } from "@/lib/location";
import { checkServiceability, PINCODE_RE } from "@medical/core";
import { z } from "zod";
import { cookies } from "next/headers";

const body = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  label: z.string().trim().max(120).default("Selected location"),
  pincode: z.string().regex(PINCODE_RE).optional(),
});

/**
 * Checks a delivery location and, when we deliver to its PIN code, saves it (coordinates, label and PIN code only)
 * in a first-party cookie. Locations outside our PIN codes are not saved, so the customer has to pick another one.
 */
export const POST = route({ body }, async ({ body, ip }) => {
  let { pincode, label } = body;
  if (!pincode) {
    const rev = await reverseGeocode(body.lat, body.lng, ip);
    pincode = rev.pincode;
    if (rev.area && label === "Current location") label = rev.city ? `${rev.area}, ${rev.city}` : rev.area;
  }
  const svc = await checkServiceability({ lat: body.lat, lng: body.lng, pincode });
  const saved = svc.code !== "pincode";
  if (saved) {
    const pin = svc.pincode ?? pincode;
    (await cookies()).set(LOCATION_COOKIE, encodeURIComponent(JSON.stringify({ lat: Math.round(body.lat * 1e5) / 1e5, lng: Math.round(body.lng * 1e5) / 1e5, label: label.slice(0, 80), pincode: pin })), { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 90 });
  }
  return { ...svc, saved, label };
});

export const GET = route({}, async ({ req }) => {
  const u = new URL(req.url);
  const pincode = u.searchParams.get("pincode") ?? undefined;
  return checkServiceability({ lat: Number(u.searchParams.get("lat")), lng: Number(u.searchParams.get("lng")), pincode: pincode && PINCODE_RE.test(pincode) ? pincode : undefined });
});
