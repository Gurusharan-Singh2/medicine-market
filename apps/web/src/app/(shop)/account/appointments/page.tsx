import { Badge, Card, EmptyState, LinkButton, statusTone } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { inr, statusLabel } from "@/lib/utils";
import { db, doctorAppointments, doctors } from "@medical/database";
import { desc, eq } from "drizzle-orm";
import { Calendar } from "lucide-react";

export default async function Appointments() {
  const u = await requireUser({ next: "/account/appointments" });
  const rows = await db.select({ a: doctorAppointments, doctor: doctors.name, clinic: doctors.clinicName, phone: doctors.clinicPhone }).from(doctorAppointments).innerJoin(doctors, eq(doctors.id, doctorAppointments.doctorId)).where(eq(doctorAppointments.userId, u.id)).orderBy(desc(doctorAppointments.id));
  return (
    <div className="space-y-3">
      <h1 className="text-xl font-bold md:text-2xl">Doctor appointments</h1>
      {!rows.length && <EmptyState icon={<Calendar className="size-6" />} title="No appointments yet" action={<LinkButton href="/doctors">Find a doctor</LinkButton>} />}
      {rows.map(({ a, doctor, clinic, phone }) => (
        <Card key={a.id} className="p-4 text-sm">
          <div className="flex items-center justify-between"><b>{doctor}</b><Badge tone={statusTone(a.status)}>{statusLabel(a.status)}</Badge></div>
          <div className="text-ink-2">{clinic} · {a.date} at {a.time}</div>
          <div className="text-xs text-ink-3">Patient: {a.patientName} · Fee {inr(a.fee)} payable at clinic · Clinic {phone ?? "—"} · #{a.code}</div>
        </Card>
      ))}
    </div>
  );
}
