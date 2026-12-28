import { cached, PINCODE_RE, rateLimit } from "@medical/core";

export interface MapPlace { pincode?: string; city?: string; area?: string }

/**
 * Best-effort address of a point on the map (LocationIQ / Geoapify when configured, falling back to OpenStreetMap
 * reverse geocoding unless GEOCODER=none). Everything is optional: the service can be down or lack a PIN code.
 */
export async function reverseGeocode(lat: number, lng: number, ip: string): Promise<MapPlace> {
  if ((process.env.GEOCODER ?? "").toLowerCase() === "none" || !(await rateLimit(`georev:${ip}`, 30, 60))) return {};
  const ua = `${process.env.NEXT_PUBLIC_BRAND_NAME ?? "Nearwell"}/1.0`;
  const key = `georev2:${lat.toFixed(3)},${lng.toFixed(3)}`;
  const fromAddress = (a: Record<string, string | undefined>): MapPlace => {
    const pc = (a.postcode ?? "").replace(/\D/g, "");
    const area = [...new Set([a.neighbourhood ?? a.residential, a.suburb ?? a.village ?? a.hamlet])].filter(Boolean).join(", ");
    // Outside towns, the district is what people write as the city.
    const city = a.city ?? a.town ?? a.state_district ?? a.county ?? a.village;
    return { pincode: PINCODE_RE.test(pc) ? pc : undefined, city: city?.replace(/ (district|tahsil|tehsil)$/i, ""), area: area || undefined };
  };
  try {
    // Errors are thrown out of cached(), so that a short outage is not remembered for a day.
    return await cached(key, 86400, async () => {
      if (process.env.LOCATIONIQ_API_KEY) {
        try {
          const u = `https://us1.locationiq.com/v1/reverse?key=${encodeURIComponent(process.env.LOCATIONIQ_API_KEY)}&lat=${lat}&lon=${lng}&format=json`;
          const r = await fetch(u, { headers: { "User-Agent": ua }, signal: AbortSignal.timeout(4000) });
          if (r.ok) {
            const a = ((await r.json()) as { address?: Record<string, string | undefined> }).address ?? {};
            const out = fromAddress(a);
            if (out.pincode || out.city || out.area) return out;
          }
        } catch {
          // fall through
        }
      }
      if (process.env.GEOAPIFY_API_KEY) {
        try {
          const u = `https://api.geoapify.com/v1/geocode/reverse?lat=${lat}&lon=${lng}&format=json&apiKey=${encodeURIComponent(process.env.GEOAPIFY_API_KEY)}`;
          const r = await fetch(u, { signal: AbortSignal.timeout(4000) });
          if (r.ok) {
            const row = ((await r.json()) as { results?: Record<string, string | undefined>[] }).results?.[0];
            if (row) {
              const pc = (row.postcode ?? "").replace(/\D/g, "");
              const area = [...new Set([row.suburb, row.district, row.neighbourhood])].filter(Boolean).join(", ");
              const city = row.city ?? row.county ?? row.state_district;
              if (pc || city || area) return { pincode: PINCODE_RE.test(pc) ? pc : undefined, city: city?.replace(/ (district|tahsil|tehsil)$/i, ""), area: area || undefined };
            }
          }
        } catch {
          // fall through
        }
      }
      const u = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&addressdetails=1&accept-language=en&lat=${lat}&lon=${lng}`;
      const r = await fetch(u, { headers: { "User-Agent": ua }, signal: AbortSignal.timeout(4000) });
      if (!r.ok) throw new Error(`Geocoder answered ${r.status}`);
      const a = ((await r.json()) as { address?: Record<string, string | undefined> }).address ?? {};
      return fromAddress(a);
    });
  } catch {
    return {};
  }
}

export interface PincodeFound {
  /** Best guess of the area name, then other names used in this PIN code. */
  areaName?: string;
  names: string[];
  city?: string;
  state?: string;
  lat?: number;
  lng?: number;
  /** Middle of the district, when the position of the PIN code itself is not known. */
  near?: { lat: number; lng: number };
}

const get = async (url: string) => {
  const r = await fetch(url, { headers: { "User-Agent": `${process.env.NEXT_PUBLIC_BRAND_NAME ?? "Nearwell"}-admin/0.1` }, signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error(`${r.status}`);
  return r.json() as Promise<unknown>;
};

/** What is known about an Indian PIN code: names from the India Post list, position from OpenStreetMap. Either may be missing. */
export async function lookupPincode(pincode: string): Promise<PincodeFound> {
  if ((process.env.GEOCODER ?? "").toLowerCase() === "none") return { names: [] };
  try {
    return await cached(`pinlookup2:${pincode}`, 30 * 86400, async () => {
      type Office = { Name: string; BranchType: string; DeliveryStatus: string; District: string; State: string };
      type Spot = { lat: string; lon: string; address?: Record<string, string | undefined> };
      const [post, map] = await Promise.allSettled([
        get(`https://api.postalpincode.in/pincode/${pincode}`) as Promise<{ PostOffice: Office[] | null }[]>,
        get(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=1&accept-language=en&countrycodes=in&postalcode=${pincode}`) as Promise<Spot[]>,
      ]);
      const offices = (post.status === "fulfilled" && post.value[0]?.PostOffice) || [];
      const spot = map.status === "fulfilled" ? map.value[0] : undefined;
      if (!offices.length && !spot) throw new Error("not found"); // thrown, so that an outage is not remembered
      // The delivery office names the area best: "Aliganj S.O (Lucknow)" -> "Aliganj".
      const rank = (o: Office) => (o.DeliveryStatus === "Delivery" ? 0 : 2) + (o.BranchType === "Branch Post Office" ? 1 : 0);
      const names = [...offices].sort((a, b) => rank(a) - rank(b)).map((o) => o.Name.replace(/\s*\(.*?\)/g, "").trim().replace(/\s+(G\.?\s?P|[SBH])\.?\s?O\.?$/i, ""));
      const a = spot?.address ?? {};
      const fromMap = a.suburb ?? a.neighbourhood ?? a.village ?? a.town;
      const all = [...new Set([fromMap, ...names].filter((n): n is string => !!n))];
      const city = offices[0]?.District ?? a.city ?? a.state_district?.replace(/ district$/i, "");
      const state = offices[0]?.State ?? a.state;
      let near: PincodeFound["near"];
      if (!spot && map.status === "fulfilled" && city) {
        await new Promise((r) => setTimeout(r, 1100)); // the service allows one question per second
        const [d] = (await get(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&accept-language=en&countrycodes=in&q=${encodeURIComponent([city, state].filter(Boolean).join(", "))}`)) as Spot[];
        if (d) near = { lat: Number(d.lat), lng: Number(d.lon) };
      }
      return {
        areaName: all[0],
        names: all.slice(0, 6),
        city,
        state,
        near,
        ...(spot ? { lat: Number(spot.lat), lng: Number(spot.lon) } : {}),
      };
    });
  } catch {
    return { names: [] };
  }
}
