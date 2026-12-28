import { requireUser } from "@/lib/session";
import { getSetting, pincodeCoverage } from "@medical/core";
import { cities, db, zones } from "@medical/database";
import { asc, desc } from "drizzle-orm";
import { Areas } from "./areas";

export const metadata = { title: "Delivery areas" };

export default async function AreasPage() {
  await requireUser({ roles: ["admin"], permission: "settings.manage" });
  const [pins, cs, zs, service] = await Promise.all([pincodeCoverage(), db.select().from(cities).orderBy(desc(cities.active), asc(cities.name)), db.select().from(zones).orderBy(asc(zones.name)), getSetting("service")]);
  return (
    <Areas
      pins={pins}
      cities={cs.map((c) => ({ id: c.id, name: c.name, lat: Number(c.lat), lng: Number(c.lng), maxRadiusKm: c.maxRadiusKm ? Number(c.maxRadiusKm) : null, active: c.active }))}
      zones={zs.map((z) => ({ id: z.id, cityId: z.cityId, name: z.name, lat: Number(z.centerLat), lng: Number(z.centerLng), radiusKm: Number(z.radiusKm), maxRadiusKm: z.maxRadiusKm ? Number(z.maxRadiusKm) : null, active: z.active }))}
      globalMaxKm={service.maxRadiusKm}
    />
  );
}
