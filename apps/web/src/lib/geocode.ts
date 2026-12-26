import { cached, PINCODE_RE, rateLimit } from "@medical/core";

export interface MapPlace { pincode?: string; city?: string; area?: string }

/**
 * Best-effort address of a point on the map (OpenStreetMap reverse geocoding, unless GEOCODER is another value).
 * Everything is optional: the service can be down, or not know the PIN code of the place.
 */
export async function reverseGeocode(lat: number, lng: number, ip: string): Promise<MapPlace> {
  if ((process.env.GEOCODER ?? "nominatim") !== "nominatim" || !(await rateLimit(`georev:${ip}`, 20, 60))) return {};
  const key = `georev2:${lat.toFixed(3)},${lng.toFixed(3)}`;
  try {
    // Errors are thrown out of cached(), so that a short outage is not remembered for a day.
    return await cached(key, 86400, async () => {
      const u = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&addressdetails=1&accept-language=en&lat=${lat}&lon=${lng}`;
      const r = await fetch(u, { headers: { "User-Agent": `${process.env.NEXT_PUBLIC_BRAND_NAME ?? "Nearwell"}-dev/0.1 (local development)` }, signal: AbortSignal.timeout(4000) });
      if (!r.ok) throw new Error(`Geocoder answered ${r.status}`);
      const a = ((await r.json()) as { address?: Record<string, string | undefined> }).address ?? {};
      const pc = (a.postcode ?? "").replace(/\D/g, "");
      const area = [...new Set([a.neighbourhood ?? a.residential, a.suburb ?? a.village ?? a.hamlet])].filter(Boolean).join(", ");
      // Outside towns, the district is what people write as the city.
      const city = a.city ?? a.town ?? a.state_district ?? a.county ?? a.village;
      return { pincode: PINCODE_RE.test(pc) ? pc : undefined, city: city?.replace(/ (district|tahsil|tehsil)$/i, ""), area: area || undefined };
    });
  } catch {
    return {};
  }
}
