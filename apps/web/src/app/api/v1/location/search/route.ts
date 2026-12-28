import { route } from "@/lib/api";
import { cached, listServicePincodes, pincodeInfo, PINCODE_RE, rateLimit } from "@medical/core";

interface Place { label: string; sub?: string; lat: number; lng: number; pincode?: string; deliverable?: boolean }
type Provider = "ola" | "locationiq" | "geoapify" | "photon" | "nominatim";

const PROVIDERS: readonly Provider[] = ["ola", "locationiq", "geoapify", "photon", "nominatim"];
const UA = () => `${process.env.NEXT_PUBLIC_BRAND_NAME ?? "Nearwell"}/1.0`;
const extractPin = (text?: string) => {
  const m = text?.match(/\b([1-9]\d{5})\b/);
  return m && PINCODE_RE.test(m[1]) ? m[1] : undefined;
};

async function olaAutocomplete(q: string): Promise<Place[]> {
  const key = process.env.OLA_MAPS_API_KEY;
  if (!key) return [];
  const u = `https://api.olamaps.io/places/v1/autocomplete?input=${encodeURIComponent(q)}&api_key=${encodeURIComponent(key)}`;
  const r = await fetch(u, { signal: AbortSignal.timeout(4000) });
  if (!r.ok) throw new Error(`Ola Maps ${r.status}`);
  const j = (await r.json()) as {
    predictions?: {
      description?: string;
      structured_formatting?: { main_text?: string; secondary_text?: string };
      geometry?: { location?: { lat?: number; lng?: number } };
    }[];
  };
  return (j.predictions ?? [])
    .map((x) => {
      const lat = Number(x.geometry?.location?.lat);
      const lng = Number(x.geometry?.location?.lng);
      const desc = x.description ?? "";
      const main = x.structured_formatting?.main_text?.trim() || desc.split(",")[0]?.trim() || desc;
      const sub = x.structured_formatting?.secondary_text?.trim() || desc.split(",").slice(1).join(",").trim() || undefined;
      return { label: main, sub, lat, lng, pincode: extractPin(desc) } as Place;
    })
    .filter((p) => p.label && Number.isFinite(p.lat) && Number.isFinite(p.lng) && (p.lat !== 0 || p.lng !== 0))
    .slice(0, 6);
}

async function locationIqAutocomplete(q: string): Promise<Place[]> {
  const key = process.env.LOCATIONIQ_API_KEY;
  if (!key) return [];
  const u = `https://api.locationiq.com/v1/autocomplete?key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}&countrycodes=in&limit=6&dedupe=1`;
  const r = await fetch(u, { headers: { "User-Agent": UA() }, signal: AbortSignal.timeout(4000) });
  if (!r.ok) throw new Error(`LocationIQ ${r.status}`);
  const j = (await r.json()) as {
    display_name?: string;
    display_place?: string;
    display_address?: string;
    lat?: string;
    lon?: string;
    address?: { postcode?: string };
  }[];
  return (Array.isArray(j) ? j : [])
    .map((x) => {
      const parts = (x.display_name ?? "").split(",").map((s) => s.trim()).filter(Boolean);
      const pc = (x.address?.postcode ?? "").replace(/\D/g, "");
      const label = x.display_place?.trim() || parts.slice(0, 2).join(", ");
      const sub = x.display_address?.trim() || parts.slice(2, 5).join(", ") || undefined;
      return { label, sub, lat: Number(x.lat), lng: Number(x.lon), pincode: PINCODE_RE.test(pc) ? pc : extractPin(x.display_name) } as Place;
    })
    .filter((p) => p.label && Number.isFinite(p.lat) && Number.isFinite(p.lng))
    .slice(0, 6);
}

async function geoapifyAutocomplete(q: string): Promise<Place[]> {
  const key = process.env.GEOAPIFY_API_KEY;
  if (!key) return [];
  const u = `https://api.geoapify.com/v1/geocode/autocomplete?text=${encodeURIComponent(q)}&filter=countrycode:in&format=json&limit=6&apiKey=${encodeURIComponent(key)}`;
  const r = await fetch(u, { signal: AbortSignal.timeout(4000) });
  if (!r.ok) throw new Error(`Geoapify ${r.status}`);
  const j = (await r.json()) as {
    results?: {
      address_line1?: string;
      address_line2?: string;
      formatted?: string;
      lat?: number;
      lon?: number;
      postcode?: string;
    }[];
  };
  return (j.results ?? [])
    .map((x) => {
      const pc = (x.postcode ?? "").replace(/\D/g, "");
      const label = x.address_line1?.trim() || (x.formatted ?? "").split(",")[0]?.trim() || "";
      const sub = x.address_line2?.trim() || undefined;
      return { label, sub, lat: Number(x.lat), lng: Number(x.lon), pincode: PINCODE_RE.test(pc) ? pc : extractPin(x.formatted) } as Place;
    })
    .filter((p) => p.label && Number.isFinite(p.lat) && Number.isFinite(p.lng))
    .slice(0, 6);
}

async function photonAutocomplete(q: string): Promise<Place[]> {
  const u = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=8&lang=en`;
  const r = await fetch(u, { headers: { "User-Agent": UA() }, signal: AbortSignal.timeout(4000) });
  if (!r.ok) throw new Error(`Photon ${r.status}`);
  const j = (await r.json()) as {
    features?: {
      geometry?: { coordinates?: [number, number] };
      properties?: {
        name?: string;
        housenumber?: string;
        street?: string;
        district?: string;
        locality?: string;
        city?: string;
        county?: string;
        state?: string;
        postcode?: string;
        countrycode?: string;
      };
    }[];
  };
  const all = j.features ?? [];
  const inIndia = all.filter((f) => f.properties?.countrycode?.toUpperCase() === "IN");
  const list = inIndia.length ? inIndia : all;
  return list
    .map((f) => {
      const p = f.properties ?? {};
      const [lng, lat] = f.geometry?.coordinates ?? [NaN, NaN];
      const streetLine = [p.housenumber, p.street].filter(Boolean).join(" ").trim();
      const label = p.name?.trim() || streetLine || p.district || p.city || "";
      const subParts = [p.name ? streetLine : "", p.locality, p.district, p.city ?? p.county, p.state, p.postcode]
        .map((s) => s?.trim())
        .filter((s): s is string => !!s && s !== label);
      const pc = (p.postcode ?? "").replace(/\D/g, "");
      return { label, sub: [...new Set(subParts)].join(", ") || undefined, lat: Number(lat), lng: Number(lng), pincode: PINCODE_RE.test(pc) ? pc : undefined } as Place;
    })
    .filter((p) => p.label && Number.isFinite(p.lat) && Number.isFinite(p.lng))
    .slice(0, 6);
}

async function nominatimSearch(q: string): Promise<Place[]> {
  const u = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&addressdetails=1&countrycodes=in&q=${encodeURIComponent(q)}`;
  const r = await fetch(u, { headers: { "User-Agent": UA() }, signal: AbortSignal.timeout(4000) });
  if (!r.ok) throw new Error(`Nominatim ${r.status}`);
  const j = (await r.json()) as { display_name: string; lat: string; lon: string; address?: { postcode?: string } }[];
  return (Array.isArray(j) ? j : [])
    .map((x) => {
      const parts = x.display_name.split(",").map((s) => s.trim()).filter(Boolean);
      const pc = (x.address?.postcode ?? "").replace(/\D/g, "");
      return {
        label: parts.slice(0, 2).join(", "),
        sub: parts.slice(2, 5).join(", ") || undefined,
        lat: Number(x.lat),
        lng: Number(x.lon),
        pincode: PINCODE_RE.test(pc) ? pc : undefined,
      } as Place;
    })
    .filter((p) => p.label && Number.isFinite(p.lat) && Number.isFinite(p.lng));
}

const RUNNERS: Record<Provider, (q: string) => Promise<Place[]>> = {
  ola: olaAutocomplete,
  locationiq: locationIqAutocomplete,
  geoapify: geoapifyAutocomplete,
  photon: photonAutocomplete,
  nominatim: nominatimSearch,
};

function candidateProviders(): Provider[] {
  const configured = (p: Provider) => {
    if (p === "ola") return !!process.env.OLA_MAPS_API_KEY;
    if (p === "locationiq") return !!process.env.LOCATIONIQ_API_KEY;
    if (p === "geoapify") return !!process.env.GEOAPIFY_API_KEY;
    return true;
  };
  const pref = (process.env.GEOCODER ?? "").toLowerCase() as Provider;
  const order: Provider[] = PROVIDERS.includes(pref) ? [pref, ...PROVIDERS] : [...PROVIDERS];
  return [...new Set(order)].filter(configured);
}

/**
 * Location search. A 6-digit query is treated as a PIN code. Otherwise it matches our serviceable areas and then
 * tries free autocomplete providers in priority order: Ola Maps / LocationIQ / Geoapify (when their API keys are
 * set), then Photon (no key required), then OpenStreetMap Nominatim. Set GEOCODER=none to disable remote lookup,
 * or GEOCODER=ola|locationiq|geoapify|photon|nominatim to prefer one provider.
 */
export const GET = route({}, async ({ req, ip }) => {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 100);
  if (PINCODE_RE.test(q)) {
    const info = await pincodeInfo(q);
    if (info?.active) return { results: [{ label: `${info.areaName}, ${info.city}`, sub: `PIN ${info.pincode}`, lat: info.lat, lng: info.lng, pincode: info.pincode, deliverable: true }] };
    return { results: [{ label: `PIN code ${q}`, sub: "Check delivery", lat: 0, lng: 0, pincode: q, deliverable: false }] };
  }
  const local: Place[] = (await listServicePincodes(q, 10)).map((p) => ({ label: `${p.areaName}, ${p.city}`, sub: `PIN ${p.pincode}`, lat: p.lat, lng: p.lng, pincode: p.pincode, deliverable: true }));
  if (q.length < 2 || (process.env.GEOCODER ?? "").toLowerCase() === "none" || !(await rateLimit(`geo:${ip}`, 60, 60))) {
    return { results: local };
  }
  const candidates = candidateProviders();
  let remote: { results: Place[]; provider?: Provider } = { results: [] };
  try {
    remote = await cached(`geo3:${candidates.join(",")}:${q.toLowerCase()}`, 86400, async () => {
      let anySucceeded = false;
      for (const provider of candidates) {
        try {
          const hits = await RUNNERS[provider](q);
          anySucceeded = true;
          if (hits.length) return { results: hits, provider };
        } catch {
          // Try next configured provider.
        }
      }
      if (!anySucceeded) throw new Error("All geocoders failed");
      return { results: [] as Place[] };
    });
  } catch {
    remote = { results: [] };
  }
  const seen = new Set(local.map((p) => `${p.label.toLowerCase()}|${p.pincode ?? ""}`));
  const deduped = remote.results.filter((p) => {
    const k = `${p.label.toLowerCase()}|${p.pincode ?? ""}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  // Places in PIN codes we serve come first.
  const active = new Set(deduped.some((p) => p.pincode) ? (await listServicePincodes("", 500)).map((p) => p.pincode) : []);
  const marked = deduped.map((p) => (p.pincode && active.has(p.pincode) ? { ...p, deliverable: true } : p));
  return { results: [...local, ...marked.filter((p) => p.deliverable), ...marked.filter((p) => !p.deliverable)].slice(0, 10), ...(remote.provider ? { provider: remote.provider } : {}) };
});
