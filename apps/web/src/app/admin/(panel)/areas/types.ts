import type { PincodeCoverage } from "@medical/core";

export type Pin = PincodeCoverage;
export interface CityRow { id: number; name: string; lat: number; lng: number; maxRadiusKm: number | null; active: boolean }
export interface ZoneRow { id: number; cityId: number; name: string; lat: number; lng: number; radiusKm: number; maxRadiusKm: number | null; active: boolean }

const RAD = Math.PI / 180;
export function kmBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const h = Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lng - a.lng) * RAD) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** Another city that is within 30 km and closer to the place than the chosen one: orders there count for that city. */
export function otherCity(p: { lat: number; lng: number }, cityId: number | null, cities: CityRow[]): CityRow | null {
  const near = cities.filter((c) => c.active && kmBetween(p, c) <= 30).sort((a, b) => kmBetween(p, a) - kmBetween(p, b))[0];
  return near && near.id !== cityId ? near : null;
}

/** The zone of the city whose circle contains the place; the nearest one if there are several. */
export function zoneAt(p: { lat: number; lng: number }, cityId: number | null, zones: ZoneRow[]): ZoneRow | null {
  return zones.filter((z) => z.cityId === cityId && z.active && kmBetween(p, z) <= z.radiusKm).sort((a, b) => kmBetween(p, a) - kmBetween(p, b))[0] ?? null;
}
