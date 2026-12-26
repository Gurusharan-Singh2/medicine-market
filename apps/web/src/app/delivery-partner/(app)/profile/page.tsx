import { PortalLogout } from "@/components/portal/logout";
import { Card } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { db, deliveryPartners, zones } from "@medical/database";
import { eq } from "drizzle-orm";

export const metadata = { title: "Profile" };
const VEHICLE = { bicycle: "Bicycle", scooter: "Scooter", motorcycle: "Motorcycle", ev: "Electric scooter" } as const;
const KYC = { pending: "Being checked", approved: "Approved", rejected: "Not approved", suspended: "Paused" } as const;

export default async function Profile() {
  const u = await requireUser({ roles: ["delivery"], next: "/delivery-partner/profile" });
  const [p] = await db.select({ p: deliveryPartners, zone: zones.name }).from(deliveryPartners).leftJoin(zones, eq(zones.id, deliveryPartners.zoneId)).where(eq(deliveryPartners.userId, u.id)).limit(1);
  if (!p) return null;
  const rows = [["Mobile", p.p.phone], ["Email", p.p.email], ["Vehicle", [VEHICLE[p.p.vehicleType], p.p.vehicleNo].filter(Boolean).join(", ")], ["Zone", p.zone], ["Rating", p.p.rating], ["Documents", KYC[p.p.kycStatus]]];
  return (
    <div className="space-y-4 p-4" style={{ paddingTop: "calc(var(--safe-top) + 1.25rem)" }}>
      <h1 className="text-2xl font-extrabold">{p.p.name}</h1>
      <Card className="px-4"><dl className="divide-y divide-line">{rows.filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-3.5 text-[15px]"><dt className="text-ink-3">{k}</dt><dd className="text-right font-semibold">{v}</dd></div>)}</dl></Card>
      <p className="px-1 text-sm text-ink-3">Something wrong? Please contact support to change it.</p>
      <PortalLogout className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-line bg-white text-base font-semibold" />
    </div>
  );
}
