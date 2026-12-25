import { memoize } from "./redis";
import { cities, db, doctorAppointments, doctors, specializations } from "@medical/database";
import { and, asc, eq, sql } from "drizzle-orm";
import { humanCode } from "./codes";
import { badRequest, conflict, notFound } from "./errors";
import { haversineKm, type LatLng } from "./geo";
import { notify } from "./notifications";
import { getSetting } from "./settings";

export async function listSpecializations() {
  return db.select().from(specializations).orderBy(asc(specializations.name));
}

async function searchDoctorsUncached(opts: { city?: string; specialization?: string; q?: string; point?: LatLng | null; maxKm?: number; limit?: number; offset?: number } = {}) {
  const rows = await db
    .select({ d: doctors, spec: specializations.name, specSlug: specializations.slug, city: cities.name, citySlug: cities.slug })
    .from(doctors)
    .innerJoin(specializations, eq(specializations.id, doctors.specializationId))
    .innerJoin(cities, eq(cities.id, doctors.cityId))
    .where(
      and(
        eq(doctors.published, true),
        opts.city ? eq(cities.slug, opts.city) : undefined,
        opts.specialization ? eq(specializations.slug, opts.specialization) : undefined,
        opts.q ? sql`(${doctors.name} LIKE ${`%${opts.q}%`} OR ${doctors.clinicName} LIKE ${`%${opts.q}%`})` : undefined,
      ),
    )
    .orderBy(sql`${doctors.verificationStatus} = 'verified' DESC`, sql`${doctors.experienceYears} DESC`, doctors.id);
  const from = opts.offset ?? 0;
  return rows
    .map((r) => ({
      ...r.d,
      specialization: r.spec,
      specializationSlug: r.specSlug,
      city: r.city,
      citySlug: r.citySlug,
      distanceKm: opts.point ? Math.round(haversineKm(opts.point, { lat: Number(r.d.lat), lng: Number(r.d.lng) }) * 10) / 10 : null,
    }))
    .filter((d) => !opts.maxKm || d.distanceKm === null || d.distanceKm <= opts.maxKm)
    .sort((a, b) => (opts.point ? (a.distanceKm ?? 0) - (b.distanceKm ?? 0) : 0))
    .slice(from, opts.limit ? from + opts.limit : undefined);
}

export async function getDoctor(slug: string) {
  const [r] = await db
    .select({ d: doctors, spec: specializations.name, specSlug: specializations.slug, city: cities.name, citySlug: cities.slug })
    .from(doctors)
    .innerJoin(specializations, eq(specializations.id, doctors.specializationId))
    .innerJoin(cities, eq(cities.id, doctors.cityId))
    .where(and(eq(doctors.slug, slug), eq(doctors.published, true)))
    .limit(1);
  return r ? { ...r.d, specialization: r.spec, specializationSlug: r.specSlug, city: r.city, citySlug: r.citySlug } : null;
}

export async function doctorSlots(doctorId: number, date: string) {
  const [d] = await db.select({ schedule: doctors.schedule }).from(doctors).where(eq(doctors.id, doctorId)).limit(1);
  if (!d) throw notFound();
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  const times = d.schedule[String(weekday)] ?? [];
  const booked = await db
    .select({ t: doctorAppointments.time })
    .from(doctorAppointments)
    .where(and(eq(doctorAppointments.doctorId, doctorId), eq(doctorAppointments.date, date), sql`${doctorAppointments.status} IN ('requested','confirmed')`));
  const taken = new Set(booked.map((b) => b.t));
  const todayIst = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const nowHm = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
  return times.map((t) => ({ time: t, available: !taken.has(t) && !(date < todayIst || (date === todayIst && t <= nowHm)) }));
}

export async function bookAppointment(input: { userId: number; doctorId: number; date: string; time: string; patientName: string; patientPhone: string; reason?: string }) {
  const [d] = await db.select().from(doctors).where(and(eq(doctors.id, input.doctorId), eq(doctors.published, true))).limit(1);
  if (!d) throw notFound("Doctor not found");
  const slots = await doctorSlots(d.id, input.date);
  if (!slots.find((s) => s.time === input.time && s.available)) throw conflict("This slot is not available");
  const fee = (await getSetting("commission")).appointmentServiceFee;
  const code = humanCode("AP", 8);
  try {
    await db.insert(doctorAppointments).values({ code, doctorId: d.id, userId: input.userId, patientName: input.patientName, patientPhone: input.patientPhone, date: input.date, time: input.time, reason: input.reason ?? null, fee: d.fee, serviceFee: fee.toFixed(2) });
  } catch {
    throw conflict("This slot was just booked. Please choose another.");
  }
  return { code, status: "requested" as const };
}

export async function confirmAppointment(doctorUserId: number, appointmentId: number, status: "confirmed" | "completed" | "cancelled" | "no_show") {
  const [d] = await db.select().from(doctors).where(eq(doctors.userId, doctorUserId)).limit(1);
  if (!d) throw notFound();
  const [a] = await db.select().from(doctorAppointments).where(and(eq(doctorAppointments.id, appointmentId), eq(doctorAppointments.doctorId, d.id))).limit(1);
  if (!a) throw notFound();
  if (a.status === "cancelled" || a.status === "completed") throw badRequest("Appointment is closed");
  await db.update(doctorAppointments).set({ status }).where(eq(doctorAppointments.id, a.id));
  if (status === "confirmed") await notify(a.userId, "appointment_confirmed", { doctor: d.name, date: a.date, time: a.time }, "/account/appointments");
}

/** Cached for 120s (memory + Redis). */
export const searchDoctors = memoize("docs", 120, searchDoctorsUncached);
