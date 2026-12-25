import { memoize } from "./redis";
import { db, laboratories, labBookings, labReports, labTestPrices, labTests, sampleCollections } from "@medical/database";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { audit, type Actor } from "./audit";
import { humanCode } from "./codes";
import { badRequest, conflict, forbidden, notFound } from "./errors";
import { haversineKm, type LatLng } from "./geo";
import { notify } from "./notifications";
import { postLedger } from "./ledger";
import { pct, toPaise } from "./money";
import { getSetting } from "./settings";

/* `lab_tests.id` is written out because Drizzle drops the table name in a single-table select, and a bare `id` would match laboratories.id. */
async function listLabTestsUncached(opts: { q?: string; category?: string; packages?: boolean; popular?: boolean; limit?: number; offset?: number } = {}) {
  const rows = await db
    .select({ test: labTests, minPrice: sql<string | null>`(SELECT MIN(p.price) FROM ${labTestPrices} p JOIN ${laboratories} l ON l.id = p.lab_id WHERE p.test_id = lab_tests.id AND p.active = 1 AND l.kyc_status = 'approved')` })
    .from(labTests)
    .where(
      and(
        opts.packages === undefined ? undefined : eq(labTests.isPackage, opts.packages),
        opts.popular ? eq(labTests.popular, true) : undefined,
        opts.category ? eq(labTests.category, opts.category) : undefined,
        opts.q ? sql`${labTests.name} LIKE ${`%${opts.q.replace(/[%_]/g, "")}%`}` : undefined,
      ),
    )
    .orderBy(sql`${labTests.popular} DESC`, asc(labTests.name), asc(labTests.id))
    .limit(opts.limit ?? 1000)
    .offset(opts.offset ?? 0);
  return rows.map((r) => ({ ...r.test, minPrice: r.minPrice }));
}

export async function labsForTest(testId: number, point?: LatLng | null) {
  const rows = await db
    .select({ lab: laboratories, price: labTestPrices.price })
    .from(labTestPrices)
    .innerJoin(laboratories, eq(laboratories.id, labTestPrices.labId))
    .where(and(eq(labTestPrices.testId, testId), eq(labTestPrices.active, true), eq(laboratories.kycStatus, "approved")));
  return rows
    .map((r) => {
      const km = point ? haversineKm(point, { lat: Number(r.lab.lat), lng: Number(r.lab.lng) }) : null;
      return {
        id: r.lab.id,
        name: r.lab.name,
        accreditation: r.lab.accreditation,
        address: r.lab.address,
        rating: r.lab.rating,
        price: r.price,
        homeCollection: r.lab.homeCollection && (km === null || km <= Number(r.lab.serviceRadiusKm)),
        distanceKm: km === null ? null : Math.round(km * 10) / 10,
      };
    })
    .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0) || Number(a.price) - Number(b.price));
}

function toMinutes(hm: string) {
  const [h, m] = hm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export async function labSlots(labId: number, date: string) {
  const [lab] = await db.select().from(laboratories).where(eq(laboratories.id, labId)).limit(1);
  if (!lab) throw notFound("Lab not found");
  const taken = await db
    .select({ t: labBookings.slotTime, n: sql<number>`COUNT(*)` })
    .from(labBookings)
    .where(and(eq(labBookings.labId, labId), eq(labBookings.slotDate, date), sql`${labBookings.status} <> 'cancelled'`))
    .groupBy(labBookings.slotTime);
  const tmap = new Map(taken.map((t) => [t.t, Number(t.n)]));
  const out: { time: string; available: boolean }[] = [];
  const todayIst = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const nowMins = toMinutes(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date()));
  for (let m = toMinutes(lab.openTime); m + lab.slotMinutes <= toMinutes(lab.closeTime); m += lab.slotMinutes) {
    const time = `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    const past = date < todayIst || (date === todayIst && m <= nowMins + 60);
    out.push({ time, available: !past && (tmap.get(time) ?? 0) < lab.slotCapacity });
  }
  return out;
}

export interface LabBookingInput {
  userId: number;
  labId: number;
  testId: number;
  patientName: string;
  patientAge: number;
  patientGender: string;
  mode: "home" | "visit";
  slotDate: string;
  slotTime: string;
  address?: Record<string, unknown> | null;
  paymentMethod: "upi" | "card" | "netbanking" | "cod";
}

export async function bookLabTest(input: LabBookingInput) {
  const [price] = await db
    .select({ price: labTestPrices.price, home: laboratories.homeCollection, name: labTests.name })
    .from(labTestPrices)
    .innerJoin(laboratories, eq(laboratories.id, labTestPrices.labId))
    .innerJoin(labTests, eq(labTests.id, labTestPrices.testId))
    .where(and(eq(labTestPrices.labId, input.labId), eq(labTestPrices.testId, input.testId), eq(labTestPrices.active, true), eq(laboratories.kycStatus, "approved")))
    .limit(1);
  if (!price) throw badRequest("This lab does not offer the selected test");
  if (input.mode === "home" && (!price.home || !input.address)) throw badRequest("Home collection needs an address");
  const slots = await labSlots(input.labId, input.slotDate);
  if (!slots.find((s) => s.time === input.slotTime && s.available)) throw conflict("That slot is no longer available");
  const code = humanCode("LB", 8);
  const [res] = await db.insert(labBookings).values({
    code,
    userId: input.userId,
    labId: input.labId,
    testId: input.testId,
    patientName: input.patientName,
    patientAge: input.patientAge,
    patientGender: input.patientGender,
    mode: input.mode,
    slotDate: input.slotDate,
    slotTime: input.slotTime,
    addressSnapshot: input.mode === "home" ? (input.address ?? null) : null,
    amount: price.price,
    paymentMethod: input.paymentMethod,
    paymentStatus: input.paymentMethod === "cod" ? "cod_pending" : "pending",
    status: input.paymentMethod === "cod" ? "confirmed" : "booked",
  });
  await notify(input.userId, "lab_test_booked", { test: price.name, date: input.slotDate, time: input.slotTime, code }, `/account/lab-bookings`);
  return { id: res.insertId, code, amount: price.price };
}

async function labForUser(userId: number) {
  const [l] = await db.select().from(laboratories).where(eq(laboratories.userId, userId)).limit(1);
  if (!l) throw forbidden("Laboratory profile not found");
  return l;
}

export async function labUpdateBooking(actor: Actor, bookingId: number, action: "assign_phlebotomist" | "sample_collected" | "processing" | "cancel", data: { name?: string; phone?: string; reason?: string } = {}) {
  const lab = await labForUser(actor.id);
  const [b] = await db.select().from(labBookings).where(and(eq(labBookings.id, bookingId), eq(labBookings.labId, lab.id))).limit(1);
  if (!b) throw notFound("Booking not found");
  if (action === "assign_phlebotomist") {
    if (!data.name) throw badRequest("Phlebotomist name is required");
    await db
      .insert(sampleCollections)
      .values({ bookingId, phlebotomistName: data.name, phlebotomistPhone: data.phone ?? null })
      .onDuplicateKeyUpdate({ set: { phlebotomistName: data.name, phlebotomistPhone: data.phone ?? null } });
    await db.update(labBookings).set({ status: "phlebotomist_assigned" }).where(eq(labBookings.id, bookingId));
    await notify(b.userId, "sample_collection_scheduled", { name: data.name, code: b.code });
  } else if (action === "sample_collected") {
    await db.update(sampleCollections).set({ status: "collected", collectedAt: new Date() }).where(eq(sampleCollections.bookingId, bookingId));
    await db.update(labBookings).set({ status: "sample_collected", paymentStatus: b.paymentStatus === "cod_pending" ? "cod_collected" : b.paymentStatus }).where(eq(labBookings.id, bookingId));
  } else if (action === "processing") {
    await db.update(labBookings).set({ status: "processing" }).where(eq(labBookings.id, bookingId));
  } else {
    await db.update(labBookings).set({ status: "cancelled" }).where(eq(labBookings.id, bookingId));
  }
  await audit(actor, `lab.${action}`, "lab_booking", bookingId, data);
}

export async function attachLabReport(actor: Actor, bookingId: number, storageKey: string, mime: string) {
  const lab = await labForUser(actor.id);
  const [b] = await db.select().from(labBookings).where(and(eq(labBookings.id, bookingId), eq(labBookings.labId, lab.id))).limit(1);
  if (!b) throw notFound("Booking not found");
  await db.insert(labReports).values({ bookingId, storageKey, mime, uploadedBy: actor.id });
  await db.update(labBookings).set({ status: "report_ready" }).where(eq(labBookings.id, bookingId));
  const comm = await getSetting("commission");
  const amt = toPaise(b.amount);
  await postLedger(db, `lab:${bookingId}:report`, "lab_booking_completed", "lab_booking", bookingId, [
    { account: b.paymentMethod === "cod" ? "cod_receivable" : "customer_payments", debit: amt },
    { account: "lab_payable", credit: amt - pct(amt, comm.labBookingPct), partyType: "lab", partyId: lab.id },
    { account: "platform_commission", credit: pct(amt, comm.labBookingPct), memo: "Diagnostic booking commission" },
  ]);
  await audit(actor, "lab.report_uploaded", "lab_booking", bookingId);
  await notify(b.userId, "lab_report_available", { code: b.code }, `/account/lab-bookings`);
}

export async function labIdsForTests(testIds: number[]) {
  if (!testIds.length) return [];
  return db.select().from(labTestPrices).where(inArray(labTestPrices.testId, testIds));
}

/** Cached for 300s (memory + Redis). */
export const listLabTests = memoize("labs", 300, listLabTestsUncached);
