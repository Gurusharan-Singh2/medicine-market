import { AddDoctor } from "./add-doctor";
import { ActionButton } from "@/components/portal/action-button";
import { Badge, Card, statusTone, Table, Td } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { inr, statusLabel } from "@/lib/utils";
import { withoutTable } from "@medical/core";
import { cities, db, doctorAppointments, doctorCallSettings, doctors, labBookings, laboratories, labTests, specializations } from "@medical/database";
import { asc, desc, eq } from "drizzle-orm";

const A = "/api/v1/admin/actions";

export default async function LabsDoctors() {
  await requireUser({ roles: ["admin", "support"], permission: "labs.verify" });
  const [labs, docs, bookings, appts] = await Promise.all([
    db.select().from(laboratories),
    db.select({ d: doctors, spec: specializations.name }).from(doctors).innerJoin(specializations, eq(specializations.id, doctors.specializationId)).orderBy(desc(doctors.verificationStatus)),
    db.select({ b: labBookings, test: labTests.name, lab: laboratories.name }).from(labBookings).innerJoin(labTests, eq(labTests.id, labBookings.testId)).innerJoin(laboratories, eq(laboratories.id, labBookings.labId)).orderBy(desc(labBookings.id)).limit(20),
    db.select({ a: doctorAppointments, doctor: doctors.name }).from(doctorAppointments).innerJoin(doctors, eq(doctors.id, doctorAppointments.doctorId)).orderBy(desc(doctorAppointments.id)).limit(20),
  ]);
  const [specs, towns] = await Promise.all([db.select({ id: specializations.id, name: specializations.name }).from(specializations).orderBy(asc(specializations.name)), db.select({ id: cities.id, name: cities.name }).from(cities).where(eq(cities.active, true)).orderBy(asc(cities.name))]);
  const calls = await db.select().from(doctorCallSettings).catch(withoutTable([] as (typeof doctorCallSettings.$inferSelect)[]));
  const takes = (id: number) => calls.find((c) => c.doctorId === id && c.allowed);
  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold">Laboratories & doctors</h1>
      <Card className="p-4">
        <h2 className="mb-2 text-sm font-bold">Laboratories</h2>
        <Table head={["Lab", "Accreditation / licence", "Status", ""]}>
          {labs.map((l) => <tr key={l.id}><Td><b>{l.name}</b><div className="text-xs text-ink-3">{l.address}</div></Td><Td>{l.accreditation ?? "—"} · {l.licenceNo}</Td><Td><Badge tone={statusTone(l.kycStatus)}>{statusLabel(l.kycStatus)}</Badge></Td><Td>{l.kycStatus !== "approved" ? <ActionButton url={A} body={{ action: "lab.kyc", labId: l.id, status: "approved" }} done="Approved">Approve</ActionButton> : <ActionButton url={A} body={{ action: "lab.kyc", labId: l.id, status: "suspended" }} variant="outline" done="Suspended">Suspend</ActionButton>}</Td></tr>)}
        </Table>
      </Card>
      <Card className="p-4">
        <h2 className="mb-2 text-sm font-bold">Doctors</h2>
        <div className="mb-2"><AddDoctor specializations={specs} cities={towns} /></div>
        <p className="mb-2 text-xs text-ink-3">Verify the medical registration before publishing. A doctor who takes calls phones customers without a prescription and writes it for them; customers see the option only while such a doctor is ready.</p>
        <Table head={["Doctor", "Registration", "Status", ""]}>
          {docs.map(({ d, spec }) => (
            <tr key={d.id}>
              <Td><b>{d.name}</b><div className="text-xs text-ink-3">{spec} · {d.qualifications} · {d.experienceYears} yrs</div></Td>
              <Td>{d.registrationNo}</Td>
              <Td><Badge tone={statusTone(d.verificationStatus)}>{statusLabel(d.verificationStatus)}</Badge> {d.published ? <Badge tone="green">Published</Badge> : <Badge>Hidden</Badge>}{d.isDemo && <> <Badge>Demo</Badge></>}{takes(d.id) && <> <Badge tone="blue">{takes(d.id)!.online ? "Calls: ready now" : "Takes calls"}</Badge></>}</Td>
              <Td><div className="flex flex-wrap gap-1">
                {d.verificationStatus !== "verified" && <ActionButton url={A} body={{ action: "doctor.verify", doctorId: d.id, status: "verified", publish: true }} done="Verified & published">Verify & publish</ActionButton>}
                {d.published && <ActionButton url={A} body={{ action: "doctor.verify", doctorId: d.id, status: d.verificationStatus, publish: false }} variant="outline" done="Unpublished">Unpublish</ActionButton>}
                {d.verificationStatus === "verified" && d.userId && !d.isDemo && <ActionButton url={A} body={{ action: "doctor.calls", doctorId: d.id, allowed: !takes(d.id) }} variant="outline" done={takes(d.id) ? "Calls stopped" : "This doctor can take calls now"}>{takes(d.id) ? "Stop calls" : "Allow calls"}</ActionButton>}
              </div></Td>
            </tr>
          ))}
        </Table>
      </Card>
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-4">
          <h2 className="mb-2 text-sm font-bold">Recent lab bookings</h2>
          <ul className="divide-y divide-line text-sm">{bookings.map(({ b, test, lab }) => <li key={b.id} className="py-2">#{b.code} · {test} · {lab}<div className="text-xs text-ink-3">{b.slotDate} {b.slotTime} · {inr(b.amount)} · {statusLabel(b.status)}</div></li>)}</ul>
        </Card>
        <Card className="p-4">
          <h2 className="mb-2 text-sm font-bold">Recent appointments</h2>
          <ul className="divide-y divide-line text-sm">{appts.map(({ a, doctor }) => <li key={a.id} className="py-2">#{a.code} · {doctor}<div className="text-xs text-ink-3">{a.date} {a.time} · {statusLabel(a.status)}</div></li>)}</ul>
        </Card>
      </div>
    </div>
  );
}
