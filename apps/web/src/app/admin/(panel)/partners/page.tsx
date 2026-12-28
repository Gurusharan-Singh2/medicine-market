import { ActionButton } from "@/components/portal/action-button";
import { Badge, statusTone, Table, Td } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { fmtDate, inr, statusLabel } from "@/lib/utils";
import { liveRiders, partyBalance } from "@medical/core";
import { db, deliveryPartners, zones } from "@medical/database";
import { desc, eq } from "drizzle-orm";

const A = "/api/v1/admin/actions";

export default async function Partners() {
  await requireUser({ roles: ["admin", "support"], permission: "partners.verify" });
  const rows = await db.select({ p: deliveryPartners, zone: zones.name }).from(deliveryPartners).leftJoin(zones, eq(zones.id, deliveryPartners.zoneId)).orderBy(desc(deliveryPartners.kycStatus), deliveryPartners.id);
  const bal = await Promise.all(rows.map((r) => partyBalance("delivery_partner_payable", "delivery", r.p.id)));
  const live = new Set((await liveRiders()).map((r) => r.id));
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Delivery partners</h1>
      <Table head={["Partner", "Vehicle", "Zone", "Status", "Online", "Payable", ""]}>
        {rows.map(({ p, zone }, i) => (
          <tr key={p.id}>
            <Td><b>{p.name}</b><div className="text-xs text-ink-3">{p.phone} · ★ {p.rating}</div></Td>
            <Td>{p.vehicleType} {p.vehicleNo}<div className="text-xs text-ink-3">DL {p.drivingLicenceNo ?? "—"}</div></Td>
            <Td>{zone ?? "—"}</Td>
            <Td><Badge tone={statusTone(p.kycStatus)}>{statusLabel(p.kycStatus)}</Badge></Td>
            <Td>{live.has(p.id) ? <Badge tone="green">Online</Badge> : <span className="text-xs text-ink-3">Offline{p.lastSeenAt ? ` · ${fmtDate(p.lastSeenAt)}` : ""}</span>}</Td>
            <Td>{inr(bal[i])}</Td>
            <Td>
              <div className="flex gap-1">
                {p.kycStatus !== "approved" && <ActionButton url={A} body={{ action: "partner.kyc", partnerId: p.id, status: "approved" }} done="Approved">Approve</ActionButton>}
                {p.kycStatus === "approved" && <ActionButton url={A} body={{ action: "partner.kyc", partnerId: p.id, status: "suspended" }} variant="outline" done="Suspended">Suspend</ActionButton>}
              </div>
            </Td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
