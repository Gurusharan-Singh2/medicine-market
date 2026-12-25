import { ActionButton } from "@/components/portal/action-button";
import { Badge, Card, statusTone } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { statusLabel } from "@/lib/utils";
import { db, vendorDocuments, vendorLicences, vendors, zones } from "@medical/database";
import { desc, eq } from "drizzle-orm";

const A = "/api/v1/admin/actions";

export default async function AdminVendors() {
  await requireUser({ roles: ["admin", "support"], permission: "vendors.verify" });
  const rows = await db.select({ v: vendors, zone: zones.name }).from(vendors).leftJoin(zones, eq(zones.id, vendors.zoneId)).orderBy(desc(vendors.kycStatus), desc(vendors.id));
  const lic = await db.select().from(vendorLicences);
  const docs = await db.select({ vendorId: vendorDocuments.vendorId, type: vendorDocuments.type }).from(vendorDocuments);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">Pharmacies</h1>
      <p className="text-sm text-ink-3">Approve only after checking the drug licence, pharmacist registration and KYC documents. Wholesale-only licences never receive consumer orders, even when approved.</p>
      {rows.map(({ v, zone }) => {
        const ls = lic.filter((l) => l.vendorId === v.id);
        return (
          <Card key={v.id} className="space-y-2 p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2"><b>{v.businessName}</b><Badge tone={statusTone(v.kycStatus)}>{statusLabel(v.kycStatus)}</Badge></div>
            <div className="text-ink-2">{v.ownerName} · {v.phone} · {v.email} · {zone ?? "—"} · radius {v.serviceRadiusKm} km · {v.open24x7 ? "24×7" : `${v.openTime}–${v.closeTime}`}</div>
            <div className="text-xs text-ink-3">GSTIN {v.gstin ?? "—"} · rating {v.rating} · acceptance {v.acceptanceRate}% · commission {v.commissionPct ?? "default"}</div>
            {ls.map((l) => <div key={l.id} className="text-xs"><Badge tone={l.type === "retail" ? "green" : "gray"}>{l.type}</Badge> {l.licenceNo} · valid to {String(l.validTo).slice(0, 10)} · pharmacist {l.pharmacistName ?? "—"} ({l.pharmacistRegNo ?? "—"}) · {l.verified ? "verified" : "unverified"}</div>)}
            <div className="text-xs text-ink-3">Documents: {docs.filter((d) => d.vendorId === v.id).map((d) => d.type).join(", ") || "none uploaded"}</div>
            <div className="flex flex-wrap gap-2">
              {v.kycStatus !== "approved" && <ActionButton url={A} body={{ action: "vendor.kyc", vendorId: v.id, status: "approved" }} variant="primary" done="Approved">Approve</ActionButton>}
              {v.kycStatus === "pending" && <ActionButton url={A} body={{ action: "vendor.kyc", vendorId: v.id, status: "rejected" }} askReason reasonLabel="Reason" variant="outline" done="Rejected">Reject</ActionButton>}
              {v.kycStatus === "approved" && <ActionButton url={A} body={{ action: "vendor.kyc", vendorId: v.id, status: "suspended" }} variant="outline" done="Suspended">Suspend</ActionButton>}
            </div>
          </Card>
        );
      })}
    </div>
  );
}
