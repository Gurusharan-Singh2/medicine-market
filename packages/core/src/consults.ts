/**
 * "No prescription? A doctor calls you." The order waits like one with an unchecked prescription. A registered doctor takes
 * the call from the doctor portal, talks to the patient and either issues the prescription or declines. Nothing here ever
 * creates a prescription without a doctor's decision.
 */
import { randomBytes } from "node:crypto";
import { cities, db, doctorCallSettings, doctorConsults, doctors, orderItems, orders, prescriptions, users } from "@medical/database";
import { and, asc, desc, eq, inArray, lt, ne, or } from "drizzle-orm";
import { audit, type Actor } from "./audit";
import { hashPassword } from "./crypto";
import { badRequest, conflict, forbidden, notFound } from "./errors";
import { notify } from "./notifications";
import { reviewPrescription } from "./orders";
import { publish } from "./redis";
import { withoutTable } from "./spin";

/** Marks a prescription that is written by a doctor after the call; it has no uploaded file. */
export const CONSULT_KEY = "consult";
/** A call that was taken but never finished goes back to the list after this time. */
const STALE_MS = 20 * 60_000;

export interface ConsultMedicine { name: string; qty: number; dose: string; days: number }

const ready = and(eq(doctorCallSettings.allowed, true), eq(doctorCallSettings.online, true), eq(doctors.verificationStatus, "verified"), eq(doctors.isDemo, false), eq(users.status, "active"));

async function readyDoctors() {
  return db.select({ userId: users.id }).from(doctorCallSettings).innerJoin(doctors, eq(doctors.id, doctorCallSettings.doctorId)).innerJoin(users, eq(users.id, doctors.userId)).where(ready).limit(20).catch(withoutTable([] as { userId: number }[]));
}

/** Whether a doctor takes calls right now. The customer sees the option only then. */
export const doctorCallsOpen = async () => (await readyDoctors()).length > 0;

/** Tells the doctors about an order that waits for a call. False when the order has no open call. */
export async function announceConsult(orderId: number, code: string): Promise<boolean> {
  const [c] = await db.select({ id: doctorConsults.id }).from(doctorConsults).where(and(eq(doctorConsults.orderId, orderId), eq(doctorConsults.status, "waiting"))).limit(1).catch(withoutTable([] as { id: number }[]));
  if (!c) return false;
  for (const d of await readyDoctors()) await notify(d.userId, "doctor_call", { code }, "/doctor/calls");
  await publish("admin", "rx_pending", { orderId });
  return true;
}

/** What the customer sees of the call. */
export async function consultOf(orderId: number) {
  const [c] = await db.select().from(doctorConsults).where(eq(doctorConsults.orderId, orderId)).limit(1).catch(withoutTable([] as (typeof doctorConsults.$inferSelect)[]));
  if (!c) return null;
  return {
    status: c.status, phone: c.phone, attempts: c.attempts, prescriptionId: c.status === "done" ? c.prescriptionId : null,
    doctor: c.doctorName && c.status !== "waiting" ? { name: c.doctorName, qualifications: c.doctorQualifications, registration: c.doctorRegistration } : null,
  };
}

/** The customer corrects the number while nobody is calling yet. */
export async function setConsultPhone(userId: number, code: string, phone: string) {
  const [o] = await db.select({ id: orders.id }).from(orders).where(and(eq(orders.code, code), eq(orders.userId, userId))).limit(1);
  if (!o) throw notFound();
  const [r] = await db.update(doctorConsults).set({ phone }).where(and(eq(doctorConsults.orderId, o.id), inArray(doctorConsults.status, ["waiting", "calling"])));
  if (!r.affectedRows) throw conflict("The number can't be changed any more");
  return { ok: true };
}

/* ------------------------------------------------------------------ doctor portal */

async function doctorOf(userId: number) {
  const [d] = await db.select({ d: doctors, s: doctorCallSettings }).from(doctors).leftJoin(doctorCallSettings, eq(doctorCallSettings.doctorId, doctors.id)).where(eq(doctors.userId, userId)).limit(1);
  if (!d) throw forbidden("Doctor profile not found");
  return { ...d.d, allowed: !!d.s?.allowed && !d.d.isDemo && d.d.verificationStatus === "verified", online: !!d.s?.online };
}

export async function setDoctorOnline(userId: number, online: boolean) {
  const d = await doctorOf(userId);
  if (online && !d.allowed) throw forbidden("Ask the admin to allow calls for your profile");
  await db.update(doctorCallSettings).set({ online }).where(eq(doctorCallSettings.doctorId, d.id));
  await audit({ id: userId, role: "doctor" }, online ? "doctor.calls_on" : "doctor.calls_off", "doctor", d.id);
  return { ok: true };
}

/** Admin: whether a doctor may take calls. */
export async function allowDoctorCalls(doctorId: number, allowed: boolean) {
  const [d] = await db.select({ userId: doctors.userId, status: doctors.verificationStatus, isDemo: doctors.isDemo }).from(doctors).where(eq(doctors.id, doctorId)).limit(1);
  if (!d) throw notFound();
  if (allowed && d.status !== "verified") throw badRequest("Verify the registration of this doctor first");
  if (allowed && d.isDemo) throw badRequest("This is a demo profile. Only a real registered doctor may write prescriptions");
  if (allowed && !d.userId) throw badRequest("This doctor has no login");
  await db.insert(doctorCallSettings).values({ doctorId, allowed, online: false }).onDuplicateKeyUpdate({ set: allowed ? { allowed } : { allowed, online: false } });
}

export interface NewDoctor { name: string; specializationId: number; qualifications: string; registrationNo: string; experienceYears: number; fee: number; clinicName: string; clinicAddress: string; cityId: number; phone: string; languages: string; email: string }

/** Admin adds a real doctor: hidden and unverified until the registration is checked. The password is returned once. */
export async function addDoctor(v: NewDoctor) {
  const phone = v.phone.replace(/\D/g, "").slice(-10);
  const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.email, v.email)).limit(1);
  if (taken) throw conflict("This email already belongs to an account. Use another one");
  const [city] = await db.select().from(cities).where(eq(cities.id, v.cityId)).limit(1);
  if (!city) throw badRequest("Choose a city");
  const password = randomBytes(9).toString("base64url");
  await db.transaction(async (tx) => {
    const [u] = await tx.insert(users).values({ role: "doctor", name: v.name, email: v.email, passwordHash: hashPassword(password) });
    await tx.insert(doctors).values({
      userId: u.insertId, slug: `${v.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 120)}-${randomBytes(3).toString("hex")}`, name: v.name, specializationId: v.specializationId, qualifications: v.qualifications, registrationNo: v.registrationNo,
      experienceYears: v.experienceYears, clinicName: v.clinicName, clinicAddress: v.clinicAddress, clinicPhone: phone, lat: city.lat, lng: city.lng, cityId: city.id, fee: v.fee.toFixed(2), languages: v.languages, schedule: {}, verificationStatus: "pending", published: false, isDemo: false,
    });
  });
  return { email: v.email, password };
}

const free = () => or(eq(doctorConsults.status, "waiting"), and(eq(doctorConsults.status, "calling"), lt(doctorConsults.takenAt, new Date(Date.now() - STALE_MS))));

export async function doctorCalls(userId: number) {
  const d = await doctorOf(userId);
  const rows = d.allowed
    ? await db.select({ c: doctorConsults, code: orders.code, address: orders.addressSnapshot }).from(doctorConsults).innerJoin(orders, eq(orders.id, doctorConsults.orderId))
      .where(and(eq(orders.status, "rx_review"), or(free(), and(eq(doctorConsults.status, "calling"), eq(doctorConsults.doctorId, d.id))))).orderBy(asc(doctorConsults.id)).limit(30)
    : [];
  const items = rows.length ? await db.select({ orderId: orderItems.orderId, name: orderItems.name, pack: orderItems.packSize, qty: orderItems.qty, rx: orderItems.rxRequired }).from(orderItems).where(inArray(orderItems.orderId, rows.map((r) => r.c.orderId))) : [];
  const calls = rows.map(({ c, code, address }) => {
    const mine = c.status === "calling" && c.doctorId === d.id;
    const list = items.filter((i) => i.orderId === c.orderId);
    return {
      id: c.id, code, mine, since: c.createdAt, attempts: c.attempts, medicines: list.filter((i) => i.rx).map(({ name, pack, qty }) => ({ name, pack, qty })), others: list.filter((i) => !i.rx).map((i) => i.name),
      // Personal details only for the doctor who has taken the call.
      phone: mine ? c.phone : null, patientName: mine ? (c.patientName ?? "") : null, city: String((address as Record<string, unknown>).city ?? ""),
    };
  });
  const done = await db.select({ id: doctorConsults.id, prescriptionId: doctorConsults.prescriptionId, patientName: doctorConsults.patientName, issuedAt: doctorConsults.issuedAt, code: orders.code }).from(doctorConsults).innerJoin(orders, eq(orders.id, doctorConsults.orderId)).where(and(eq(doctorConsults.doctorId, d.id), eq(doctorConsults.status, "done"))).orderBy(desc(doctorConsults.issuedAt)).limit(20);
  return { allowed: d.allowed, online: d.online, registration: d.registrationNo, calls, done };
}

/** First doctor to tap gets the call. One call at a time. */
export async function takeConsult(userId: number, id: number) {
  const d = await doctorOf(userId);
  if (!d.allowed) throw forbidden();
  const [open] = await db.select({ id: doctorConsults.id }).from(doctorConsults).innerJoin(orders, eq(orders.id, doctorConsults.orderId)).where(and(eq(doctorConsults.doctorId, d.id), eq(doctorConsults.status, "calling"), eq(orders.status, "rx_review"))).limit(1);
  if (open && open.id !== id) throw conflict("Finish your current call first");
  const [c] = await db.select({ status: orders.status }).from(doctorConsults).innerJoin(orders, eq(orders.id, doctorConsults.orderId)).where(eq(doctorConsults.id, id)).limit(1);
  if (c?.status !== "rx_review") throw conflict("This order was cancelled");
  const [r] = await db.update(doctorConsults).set({ status: "calling", doctorId: d.id, doctorName: d.name, doctorQualifications: d.qualifications, doctorRegistration: d.registrationNo, doctorPhone: d.clinicPhone, takenAt: new Date() }).where(and(eq(doctorConsults.id, id), free()));
  if (!r.affectedRows) throw conflict("Another doctor has taken this call");
  await audit({ id: userId, role: "doctor" }, "consult.taken", "consult", id);
  return { ok: true };
}

async function myCall(userId: number, id: number) {
  const d = await doctorOf(userId);
  if (!d.allowed) throw forbidden();
  const [c] = await db.select({ c: doctorConsults, status: orders.status, code: orders.code, customer: orders.userId }).from(doctorConsults).innerJoin(orders, eq(orders.id, doctorConsults.orderId)).where(and(eq(doctorConsults.id, id), eq(doctorConsults.doctorId, d.id), eq(doctorConsults.status, "calling"))).limit(1);
  if (!c) throw conflict("This call is no longer yours. Open the list again");
  if (c.status !== "rx_review") throw conflict("The customer has cancelled this order");
  return c;
}

/** Nobody picked up: back to the list, and the customer is told to keep the phone near. */
export async function consultNoAnswer(userId: number, id: number) {
  const c = await myCall(userId, id);
  await db.update(doctorConsults).set({ status: "waiting", attempts: c.c.attempts + 1, doctorId: null }).where(eq(doctorConsults.id, id));
  await notify(c.customer, "doctor_missed", { code: c.code }, `/account/orders/${c.code}`);
  await audit({ id: userId, role: "doctor" }, "consult.no_answer", "consult", id, { attempts: c.c.attempts + 1 });
  return { ok: true };
}

export interface ConsultResult { patientName: string; patientAge: number; patientSex: "male" | "female" | "other"; complaint: string; diagnosis: string; advice?: string; medicines: { dose: string; days: number }[] }

/** The doctor writes the prescription. It covers every prescription medicine of the order, or the order can't go on. */
export async function issueConsult(userId: number, id: number, v: ConsultResult) {
  const { c } = await myCall(userId, id);
  const meds = await db.select({ name: orderItems.name, qty: orderItems.qty }).from(orderItems).where(and(eq(orderItems.orderId, c.orderId), eq(orderItems.rxRequired, true))).orderBy(asc(orderItems.id));
  if (v.medicines.length !== meds.length) throw badRequest("Fill in the dose of every medicine, or decline the order");
  const medicines: ConsultMedicine[] = meds.map((m, i) => ({ ...m, dose: v.medicines[i]!.dose, days: v.medicines[i]!.days }));
  const [r] = await db.update(doctorConsults).set({ status: "done", issuedAt: new Date(), patientName: v.patientName, patientAge: v.patientAge, patientSex: v.patientSex, complaint: v.complaint, diagnosis: v.diagnosis, advice: v.advice || null, medicines }).where(and(eq(doctorConsults.id, id), eq(doctorConsults.status, "calling")));
  if (!r.affectedRows) throw conflict("This prescription is already issued");
  await db.update(prescriptions).set({ patientName: v.patientName, doctorName: c.doctorName }).where(eq(prescriptions.id, c.prescriptionId));
  await reviewPrescription({ id: userId, role: "doctor" } as Actor, c.prescriptionId, "approved");
  return { ok: true };
}

/** The doctor does not prescribe: the order is cancelled and a payment goes to the refunds. */
export async function declineConsult(userId: number, id: number, reason: string) {
  const { c } = await myCall(userId, id);
  await db.update(doctorConsults).set({ status: "ended" }).where(eq(doctorConsults.id, id));
  await reviewPrescription({ id: userId, role: "doctor" } as Actor, c.prescriptionId, "rejected", reason);
  return { ok: true };
}

/** All of a prescription written after a call, for the page that shows it. */
export async function consultDocument(prescriptionId: number) {
  const [r] = await db.select({ c: doctorConsults, code: orders.code }).from(doctorConsults).innerJoin(orders, eq(orders.id, doctorConsults.orderId)).where(and(eq(doctorConsults.prescriptionId, prescriptionId), eq(doctorConsults.status, "done"))).limit(1).catch(withoutTable([] as never[]));
  return r ? { ...(r as { c: typeof doctorConsults.$inferSelect; code: string }).c, code: (r as { code: string }).code } : null;
}

/** Prescriptions that exist: uploaded ones, and those a doctor has written. Not a call that is still open. */
export const writtenPrescription = or(ne(prescriptions.storageKey, CONSULT_KEY), eq(prescriptions.status, "approved"));
