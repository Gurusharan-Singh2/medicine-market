import { route } from "@/lib/api";
import { LOCATION_COOKIE } from "@/lib/location";
import { cached, checkServiceability, PINCODE_RE, rateLimit } from "@medical/core";
import { z } from "zod";
import { cookies } from "next/headers";

const body = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  label: z.string().trim().max(120).default("Selected location"),
  pincode: z.string().regex(PINCODE_RE).optional(),
});

/** Best-effort PIN code for a GPS point (OpenStreetMap reverse geocoding in development). Falls back to the nearest listed PIN code. */
async function reversePincode(lat: number, lng: number, ip: string): Promise<{ pincode?: string; label?: string }> {
  if ((process.env.GEOCODER ?? "nominatim") !== "nominatim" || !(await rateLimit(`georev:${ip}`, 20, 60))) return {};
  return cached(`georev:${lat.toFixed(3)},${lng.toFixed(3)}`, 86400, async () => {
    try {
      const u = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&addressdetails=1&lat=${lat}&lon=${lng}`;
      const r = await fetch(u, { headers: { "User-Agent": `${process.env.NEXT_PUBLIC_BRAND_NAME ?? "Nearwell"}-dev/0.1 (local development)` }, signal: AbortSignal.timeout(4000) });
      const j = (await r.json()) as { address?: { postcode?: string; suburb?: string; neighbourhood?: string; city?: string } };
      const pc = (j.address?.postcode ?? "").replace(/\D/g, "");
      const area = j.address?.suburb ?? j.address?.neighbourhood;
      return { pincode: PINCODE_RE.test(pc) ? pc : undefined, label: area ? `${area}${j.address?.city ? `, ${j.address.city}` : ""}` : undefined };
    } catch {
      return {};
    }
  });
}

/**
 * Checks a delivery location and, when we deliver to its PIN code, saves it (coordinates, label and PIN code only)
 * in a first-party cookie. Locations outside our PIN codes are not saved, so the customer has to pick another one.
 */
export const POST = route({ body }, async ({ body, ip }) => {
  let { pincode, label } = body;
  if (!pincode) {
    const rev = await reversePincode(body.lat, body.lng, ip);
    pincode = rev.pincode;
    if (rev.label && label === "Current location") label = rev.label;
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
