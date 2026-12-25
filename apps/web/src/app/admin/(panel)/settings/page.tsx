import { Card } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { getSetting, type AppSettings, type OWN_EDITOR_KEYS } from "@medical/core";
import { cities, db, servicePincodes, zones } from "@medical/database";
import { asc } from "drizzle-orm";
import { PincodeManager, SettingEditor, SocialEditor, ZoneEditor } from "./editors";

type EditableKey = Exclude<keyof AppSettings, (typeof OWN_EDITOR_KEYS)[number]>;

const LABELS: Record<EditableKey, string> = {
  service: "Serviceability (global max radius km, timezone)",
  assignment: "Order assignment (vendor accept / partner offer seconds, attempts, ranking weights)",
  checkout: "Customer charges (delivery fee, platform fee, small cart charge: fee ₹ when items total is below ₹)",
  donation: "Cart donation (on/off, cause title & description, amount ₹, max ₹)",
  commission: "Commissions & service fees",
  cod: "Cash on delivery",
  weather: "Weather incentive switch",
  brand: "Brand & grievance contact",
  retention: "Data retention (days)",
};

export default async function Settings() {
  await requireUser({ roles: ["admin"], permission: "settings.manage" });
  const keys = Object.keys(LABELS) as EditableKey[]; // themes and home page have their own editor
  const values = await Promise.all(keys.map((k) => getSetting(k)));
  const social = await getSetting("social");
  const [cs, zs, pins] = await Promise.all([db.select().from(cities), db.select().from(zones), db.select().from(servicePincodes).orderBy(asc(servicePincodes.pincode))]);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Zones & system settings</h1>
      <p className="text-sm text-ink-3">The effective delivery radius is the smallest of: global max → city max → zone max → each pharmacy&apos;s own radius. Straight-line distance shortlists pharmacies; road distance decides eligibility, fees and payouts.</p>
      <Card className="p-4">
        <h2 className="mb-2 font-bold">Cities & zones</h2>
        {cs.map((c) => (
          <div key={c.id} className="mb-3">
            <ZoneEditor kind="city" id={c.id} name={`${c.name} (city)`} radius={null} max={c.maxRadiusKm ? Number(c.maxRadiusKm) : null} active={c.active} />
            {zs.filter((z) => z.cityId === c.id).map((z) => <ZoneEditor key={z.id} kind="zone" id={z.id} name={z.name} radius={Number(z.radiusKm)} max={z.maxRadiusKm ? Number(z.maxRadiusKm) : null} active={z.active} />)}
          </div>
        ))}
      </Card>
      <Card className="p-4">
        <h2 className="mb-1 font-bold">Serviceable PIN codes</h2>
        <p className="mb-3 text-xs text-ink-3">Customers can set a delivery location, save an address and place orders only in active PIN codes. Anything else shows &ldquo;not available at this location&rdquo;.</p>
        <PincodeManager
          cityId={cs[0]?.id ?? 0}
          rows={pins.map((p) => ({ pincode: p.pincode, areaName: p.areaName, active: p.active, zone: zs.find((z) => z.id === p.zoneId)?.name ?? null }))}
          zones={zs.map((z) => ({ id: z.id, cityId: z.cityId, name: z.name, lat: Number(z.centerLat), lng: Number(z.centerLng) }))}
        />
      </Card>
      <Card className="p-4"><SocialEditor value={social} /></Card>
      <div className="grid gap-4 lg:grid-cols-2">
        {keys.map((k, i) => <Card key={k} className="p-4"><SettingEditor k={k} label={LABELS[k]} value={values[i] as unknown as Record<string, unknown>} /></Card>)}
      </div>
    </div>
  );
}
