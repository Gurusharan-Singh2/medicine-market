import { Badge, Card, EmptyState, LinkButton, statusTone } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { inr, statusLabel } from "@/lib/utils";
import { db, labBookings, laboratories, labReports, labTests } from "@medical/database";
import { desc, eq } from "drizzle-orm";
import { FlaskConical } from "lucide-react";

export default async function LabBookings({ searchParams }: { searchParams: Promise<{ booked?: string }> }) {
  const u = await requireUser({ next: "/account/lab-bookings" });
  const { booked } = await searchParams;
  const rows = await db
    .select({ b: labBookings, test: labTests.name, lab: laboratories.name, reportId: labReports.id })
    .from(labBookings)
    .innerJoin(labTests, eq(labTests.id, labBookings.testId))
    .innerJoin(laboratories, eq(laboratories.id, labBookings.labId))
    .leftJoin(labReports, eq(labReports.bookingId, labBookings.id))
    .where(eq(labBookings.userId, u.id))
    .orderBy(desc(labBookings.id));
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-bold md:text-2xl">Lab test bookings</h1>
      {booked && <Card className="border-brand-200 bg-brand-50 p-3 text-sm text-brand-700">Booking {booked} confirmed.</Card>}
      {!rows.length && <EmptyState icon={<FlaskConical className="size-6" />} title="No lab bookings yet" action={<LinkButton href="/lab-tests">Book a test</LinkButton>} />}
      {rows.map(({ b, test, lab, reportId }) => (
        <Card key={b.id} className="p-4 text-sm">
          <div className="flex items-center justify-between"><b>{test}</b><Badge tone={statusTone(b.status)}>{statusLabel(b.status)}</Badge></div>
          <div className="text-ink-2">{lab} · {b.mode === "home" ? "Home collection" : "Lab visit"} · {b.slotDate} {b.slotTime}</div>
          <div className="text-xs text-ink-3">Patient: {b.patientName} ({b.patientAge}) · {inr(b.amount)} · {statusLabel(b.paymentStatus)} · #{b.code}</div>
          {reportId && <a className="mt-2 inline-block font-semibold text-brand-600" href={`/api/v1/files/lab-report/${reportId}`} target="_blank">Download report</a>}
        </Card>
      ))}
    </div>
  );
}
