import { route } from "@/lib/api";
import { cached, listServicePincodes, pincodeInfo, PINCODE_RE, rateLimit } from "@medical/core";

interface Place { label: string; sub?: string; lat: number; lng: number; pincode?: string; deliverable?: boolean }

/**
 * Location search. A 6-digit query is treated as a PIN code. Otherwise it matches our serviceable areas and, when
 * GEOCODER=nominatim (default in development; follow its usage policy), OpenStreetMap places with their PIN codes.
 * Swap for Google Places / Mapbox in production.
 */
export const GET = route({}, async ({ req, ip }) => {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 100);
  if (PINCODE_RE.test(q)) {
    const info = await pincodeInfo(q);
    if (info?.active) return { results: [{ label: `${info.areaName}, ${info.city}`, sub: `PIN ${info.pincode}`, lat: info.lat, lng: info.lng, pincode: info.pincode, deliverable: true }] };
    return { results: [{ label: `PIN code ${q}`, sub: "Check delivery", lat: 0, lng: 0, pincode: q, deliverable: false }] };
  }
  const local: Place[] = (await listServicePincodes(q, 10)).map((p) => ({ label: `${p.areaName}, ${p.city}`, sub: `PIN ${p.pincode}`, lat: p.lat, lng: p.lng, pincode: p.pincode, deliverable: true }));
  if (q.length < 3 || (process.env.GEOCODER ?? "nominatim") !== "nominatim" || !(await rateLimit(`geo:${ip}`, 30, 60))) return { results: local };
  const remote = await cached(`geo2:${q.toLowerCase()}`, 86400, async () => {
    try {
      const u = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&addressdetails=1&countrycodes=in&q=${encodeURIComponent(q)}`;
      const r = await fetch(u, { headers: { "User-Agent": `${process.env.NEXT_PUBLIC_BRAND_NAME ?? "Nearwell"}-dev/0.1 (local development)` }, signal: AbortSignal.timeout(4000) });
      const j = (await r.json()) as { display_name: string; lat: string; lon: string; address?: { postcode?: string } }[];
      return j.map((x) => {
        const pc = (x.address?.postcode ?? "").replace(/\D/g, "");
        return { label: x.display_name.split(",").slice(0, 3).join(","), sub: x.display_name.split(",").slice(3, 6).join(",").trim(), lat: Number(x.lat), lng: Number(x.lon), pincode: PINCODE_RE.test(pc) ? pc : undefined } as Place;
      });
    } catch {
      return [] as Place[];
    }
  });
  return { results: [...local, ...remote].slice(0, 10) };
});
