/** Geo helpers. Straight-line (haversine) for pre-filtering; road distance via a pluggable provider. */
export interface LatLng {
  lat: number;
  lng: number;
}

const R = 6371.0088; // mean earth radius (km)

export function haversineKm(a: LatLng, b: LatLng): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Bounding box around a point; used with B-tree indexes on (lat,lng) before exact ST_Distance_Sphere. */
export function boundingBox(p: LatLng, km: number) {
  const dLat = km / 110.574;
  const dLng = km / (111.32 * Math.cos((p.lat * Math.PI) / 180));
  return { minLat: p.lat - dLat, maxLat: p.lat + dLat, minLng: p.lng - dLng, maxLng: p.lng + dLng };
}

/** Ray-casting point-in-polygon. Polygon points are [lng, lat] (GeoJSON order). */
export function pointInPolygon(p: LatLng, polygon: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i]!;
    const [xj, yj] = polygon[j]!;
    const intersect = yi > p.lat !== yj > p.lat && p.lng < ((xj - xi) * (p.lat - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export interface RouteEstimate {
  km: number;
  minutes: number;
  provider: string;
}

export interface RoadDistanceProvider {
  name: string;
  route(from: LatLng, to: LatLng): Promise<RouteEstimate>;
}

/** Ride time for a straight-line distance, at the usual detour and city speed. */
function ride(straightKm: number) {
  const km = Math.round(straightKm * Number(process.env.MOCK_ROAD_FACTOR ?? 1.3) * 100) / 100;
  return { km, minutes: Math.max(2, Math.round((km / Number(process.env.MOCK_CITY_SPEED_KMPH ?? 20)) * 60)) };
}

/**
 * Delivery time = packing + partner reaching the pharmacy (~5 min) + ride.
 * A customer who only picked a PIN code stands on its centre point, so their home can be anywhere around it:
 * then `etaMaxMins` is the time to the farthest place the pharmacy delivers to, rounded up to 5 minutes.
 */
export function deliveryTime(point: LatLng, centre: LatLng | null | undefined, prepMins: number, rideMins: number, reachKm: number): { etaMins: number; etaMaxMins?: number } {
  const etaMins = prepMins + 5 + rideMins;
  if (!centre || haversineKm(point, centre) > 0.03) return { etaMins };
  const etaMaxMins = Math.ceil((prepMins + 5 + ride(reachKm).minutes) / 5) * 5;
  return etaMaxMins > etaMins ? { etaMins, etaMaxMins } : { etaMins };
}

/**
 * Development provider: road distance ≈ straight line × detour factor, at an average city speed.
 * Replace with Google Distance Matrix / Mapbox / OSRM by setting MAP_PROVIDER and keys (see docs/integrations.md).
 */
export const mockRoadProvider: RoadDistanceProvider = {
  name: "mock",
  async route(from, to) {
    return { ...ride(haversineKm(from, to)), provider: "mock" };
  },
};

/** OSRM-compatible provider (public demo server or self-hosted). Falls back to mock on failure. */
export function osrmProvider(baseUrl: string): RoadDistanceProvider {
  return {
    name: "osrm",
    async route(from, to) {
      try {
        const u = `${baseUrl.replace(/\/$/, "")}/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=false`;
        const res = await fetch(u, { signal: AbortSignal.timeout(3000) });
        const j = (await res.json()) as { routes?: { distance: number; duration: number }[] };
        const r = j.routes?.[0];
        if (!r) throw new Error("no route");
        return { km: Math.round((r.distance / 1000) * 100) / 100, minutes: Math.round(r.duration / 60), provider: "osrm" };
      } catch {
        return mockRoadProvider.route(from, to);
      }
    },
  };
}

export function roadProvider(): RoadDistanceProvider {
  if (process.env.MAP_PROVIDER === "osrm" && process.env.OSRM_URL) return osrmProvider(process.env.OSRM_URL);
  return mockRoadProvider;
}
