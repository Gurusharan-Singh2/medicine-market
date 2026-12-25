import { ActionButton } from "@/components/portal/action-button";
import { Badge, Card, Stat, statusTone } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { inr, statusLabel } from "@/lib/utils";
import { partyBalance } from "@medical/core";
import { db, labBookings, laboratories, labTests, sampleCollections } from "@medical/database";
import { desc, eq } from "drizzle-orm";
import { ReportUpload } from "./report-upload";

export default async function LabBookings() {
  const u = await requireUser({ roles: ["lab"] });
  const [lab] = await db.select().from(laboratories).where(eq(laboratories.userId, u.id)).limit(1);
  if (!lab) return <p>Lab profile not found.</p>;
  const rows = await db.select({ b: labBookings, test: labTests.name, prep: labTests.preparation, sc: sampleCollections }).from(labBookings).innerJoin(labTests, eq(labTests.id, labBookings.testId)).leftJoin(sampleCollections, eq(sampleCollections.bookingId, labBookings.id)).where(eq(labBookings.labId, lab.id)).orderBy(desc(labBookings.slotDate), desc(labBookings.id)).limit(100);
  const open = rows.filter((r) => !["report_ready", "cancelled"].includes(r.b.status));
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{lab.name}</h1>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Open bookings" value={open.length} />
        <Stat label="Home collections" value={open.filter((r) => r.b.mode === "home").length} />
        <Stat label="Reports delivered" value={rows.filter((r) => r.b.status === "report_ready").length} />
        <Stat label="Pending settlement" value={inr(await partyBalance("lab_payable", "lab", lab.id))} tone="green" />
      </div>
      <div className="space-y-3">
        {!rows.length && <Card className="p-4 text-sm text-ink-3">No bookings yet.</Card>}
        {rows.map(({ b, test, sc }) => {
          const addr = b.addressSnapshot as Record<string, string> | null;
          return (
            <Card key={b.id} className="space-y-2 p-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2"><b>{test}</b><Badge tone={statusTone(b.status)}>{statusLabel(b.status)}</Badge></div>
              <div className="text-ink-2">#{b.code} · {b.slotDate} {b.slotTime} · {b.mode === "home" ? "Home collection" : "Lab visit"} · {inr(b.amount)} ({statusLabel(b.paymentStatus)})</div>
              <div className="text-ink-3">Patient: {b.patientName}, {b.patientAge} {b.patientGender}{addr ? ` · ${addr.line1}, ${addr.city} ${addr.pincode} · ${addr.phone}` : ""}</div>
              {sc && <div className="text-xs">Phlebotomist: {sc.phlebotomistName} ({sc.status})</div>}
              <div className="flex flex-wrap gap-2">
                {["booked", "confirmed"].includes(b.status) && b.mode === "home" && <ActionButton url={`/api/v1/lab/bookings/${b.id}`} body={{ action: "assign_phlebotomist", name: "Demo Phlebotomist" }} done="Phlebotomist assigned">Assign phlebotomist</ActionButton>}
                {["booked", "confirmed", "phlebotomist_assigned"].includes(b.status) && <ActionButton url={`/api/v1/lab/bookings/${b.id}`} body={{ action: "sample_collected" }} done="Sample collected">Sample collected</ActionButton>}
                {b.status === "sample_collected" && <ActionButton url={`/api/v1/lab/bookings/${b.id}`} body={{ action: "processing" }} done="Processing">Mark processing</ActionButton>}
                {["sample_collected", "processing"].includes(b.status) && <ReportUpload bookingId={b.id} />}
                {!["report_ready", "cancelled"].includes(b.status) && <ActionButton url={`/api/v1/lab/bookings/${b.id}`} body={{ action: "cancel" }} variant="ghost" done="Cancelled">Cancel</ActionButton>}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
