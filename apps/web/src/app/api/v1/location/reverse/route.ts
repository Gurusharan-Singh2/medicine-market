import { route } from "@/lib/api";
import { reverseGeocode } from "@/lib/geocode";
import { nearestPincode } from "@medical/core";
import { z } from "zod";

const body = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });

/** PIN code, city and area of a point picked on the map, to fill in an address. POST keeps the position out of access logs. */
export const POST = route({ body }, async ({ body, ip }) => {
  const place = await reverseGeocode(body.lat, body.lng, ip);
  if (place.pincode) return place;
  // The map service did not know: use one of our own PIN codes, if its centre is close by.
  const near = await nearestPincode(body, 2);
  return near ? { area: place.area, city: place.city ?? near.city, pincode: near.pincode } : place;
});
