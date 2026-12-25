import { ActionButton } from "@/components/portal/action-button";
import { Badge, Card, statusTone } from "@/components/ui";
import { requireUser } from "@/lib/session";
import { inr, statusLabel } from "@/lib/utils";
import { db, doctorAppointments, doctors } from "@medical/database";
import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { ProfileEditor } from "./profile-editor";

export default async function DoctorPortal() {
  const u = await requireUser({ roles: ["doctor"] });
  const [d] = await db.select().from(doctors).where(eq(doctors.userId, u.id)).limit(1);
  if (!d) return <p>Doctor profile not linked to this account. Contact support.</p>;
  const appts = await db.select().from(doctorAppointments).where(eq(doctorAppointments.doctorId, d.id)).orderBy(desc(doctorAppointments.date), desc(doctorAppointments.time)).limit(100);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold">{d.name}</h1>
        <div className="flex items-center gap-2 text-sm"><Badge tone={statusTone(d.verificationStatus)}>{statusLabel(d.verificationStatus)}</Badge>{d.published && <Link className="font-semibold text-info" href={`/doctor/${d.slug}`}>View public profile</Link>}</div>
      </div>
      <Card className="p-4">
        <h2 className="mb-2 font-bold">Appointment requests</h2>
        {!appts.length && <p className="text-sm text-ink-3">No appointments yet.</p>}
        <ul className="divide-y divide-line">
          {appts.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
              <span><b>{a.date} {a.time}</b> · {a.patientName} · {a.patientPhone}{a.reason ? ` · ${a.reason}` : ""}<span className="block text-xs text-ink-3">#{a.code} · fee {inr(a.fee)}</span></span>
              <span className="flex flex-wrap items-center gap-2">
                <Badge tone={statusTone(a.status)}>{statusLabel(a.status)}</Badge>
                {a.status === "requested" && <ActionButton url={`/api/v1/doctor/appointments/${a.id}`} body={{ status: "confirmed" }} done="Confirmed — patient notified">Confirm</ActionButton>}
                {a.status === "confirmed" && <ActionButton url={`/api/v1/doctor/appointments/${a.id}`} body={{ status: "completed" }} done="Completed">Complete</ActionButton>}
                {["requested", "confirmed"].includes(a.status) && <ActionButton url={`/api/v1/doctor/appointments/${a.id}`} body={{ status: "cancelled" }} variant="ghost" done="Cancelled">Cancel</ActionButton>}
              </span>
            </li>
          ))}
        </ul>
      </Card>
      <ProfileEditor fee={Number(d.fee)} languages={d.languages} about={d.about ?? ""} clinicPhone={d.clinicPhone ?? ""} schedule={d.schedule} />
      <p className="text-xs text-ink-3">Registration number and qualifications can only be changed through admin re-verification. Video consultation is a planned future module.</p>
    </div>
  );
}
