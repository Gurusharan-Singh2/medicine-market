import { route } from "@/lib/api";
import { rxDocument } from "@/lib/rx-document";
import { audit, can, CONSULT_KEY, consultDocument, forbidden, loadFile, mimeForKey, notFound } from "@medical/core";
import { db, doctors, labBookings, laboratories, labReports, orders, prescriptions, prescriptionReviews, vendors } from "@medical/database";
import { and, eq } from "drizzle-orm";

/** Authorised access to private files. Every access by someone other than the owner is audit-logged. */
export const GET = route({ auth: true }, async ({ user, params, ip }) => {
  const id = Number(params.id);
  let key: string | undefined;
  let ownerId: number | undefined;
  if (params.kind === "prescription") {
    const [rx] = await db.select().from(prescriptions).where(eq(prescriptions.id, id)).limit(1);
    if (!rx) throw notFound();
    key = rx.storageKey;
    ownerId = rx.userId;
    if (rx.userId !== user!.id) {
      let allowed = can(user!.role, "prescriptions.review") && user!.role !== "vendor";
      if (user!.role === "vendor") {
        const [v] = await db.select({ id: vendors.id }).from(vendors).where(eq(vendors.userId, user!.id)).limit(1);
        const [o] = v ? await db.select({ id: orders.id }).from(orders).where(and(eq(orders.prescriptionId, id), eq(orders.vendorId, v.id))).limit(1) : [];
        allowed = !!o;
      }
      if (user!.role === "doctor") {
        const doc = await consultDocument(id);
        const [d] = await db.select({ id: doctors.id }).from(doctors).where(eq(doctors.userId, user!.id)).limit(1);
        allowed = !!doc && doc.doctorId === d?.id;
      }
      if (!allowed) throw forbidden();
      await db.insert(prescriptionReviews).values({ prescriptionId: id, reviewerId: user!.id, action: "viewed" });
    }
  } else if (params.kind === "lab-report") {
    const [r] = await db.select({ key: labReports.storageKey, userId: labBookings.userId, labUser: laboratories.userId }).from(labReports).innerJoin(labBookings, eq(labBookings.id, labReports.bookingId)).innerJoin(laboratories, eq(laboratories.id, labBookings.labId)).where(eq(labReports.id, id)).limit(1);
    if (!r) throw notFound();
    if (r.userId !== user!.id && r.labUser !== user!.id) throw forbidden();
    key = r.key;
    ownerId = r.userId;
  } else throw notFound();
  if (ownerId !== user!.id) await audit({ id: user!.id, role: user!.role }, "file.view", params.kind!, id, undefined, ip);
  if (key === CONSULT_KEY) {
    const doc = await consultDocument(id);
    if (!doc) throw notFound("The doctor has not written this prescription yet");
    return new Response(rxDocument(doc), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'" } });
  }
  const buf = await loadFile(key!);
  return new Response(new Uint8Array(buf), { headers: { "Content-Type": mimeForKey(key!), "Cache-Control": "private, no-store", "Content-Disposition": "inline", "X-Content-Type-Options": "nosniff" } });
});
