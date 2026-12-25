import { route } from "@/lib/api";
import { audit, forbidden } from "@medical/core";
import { db, doctors } from "@medical/database";
import { eq } from "drizzle-orm";
import { z } from "zod";

const slot = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
/** Doctors can edit practice details; credential fields (registration no., qualifications) change only via admin re-verification. */
export const PUT = route({ roles: ["doctor"], body: z.object({ fee: z.number().min(0).max(100000), languages: z.string().trim().max(160), about: z.string().trim().max(2000), clinicPhone: z.string().trim().max(20).optional(), schedule: z.record(z.string().regex(/^[0-6]$/), z.array(slot).max(40)) }) }, async ({ user, body }) => {
  const [d] = await db.select({ id: doctors.id }).from(doctors).where(eq(doctors.userId, user!.id)).limit(1);
  if (!d) throw forbidden();
  await db.update(doctors).set({ fee: body.fee.toFixed(2), languages: body.languages, about: body.about, clinicPhone: body.clinicPhone ?? null, schedule: body.schedule }).where(eq(doctors.id, d.id));
  await audit({ id: user!.id, role: "doctor" }, "doctor.profile_update", "doctor", d.id);
  return { ok: true };
});
