import { route } from "@/lib/api";
import { audit, badRequest, conflict, deleteFile, notFound, rateLimit, saveFile, tooMany, validateUpload, writtenPrescription } from "@medical/core";
import { db, orders, prescriptionReviews, prescriptions } from "@medical/database";
import { and, desc, eq } from "drizzle-orm";

export const GET = route({ auth: true }, async ({ user }) => ({
  prescriptions: await db.select({ id: prescriptions.id, status: prescriptions.status, reviewReason: prescriptions.reviewReason, createdAt: prescriptions.createdAt, patientName: prescriptions.patientName, mime: prescriptions.mime }).from(prescriptions).where(and(eq(prescriptions.userId, user!.id), writtenPrescription)).orderBy(desc(prescriptions.id)).limit(30),
}));

/** Upload (camera photo, gallery image or PDF). Stored privately; served only to the owner and authorised reviewers. */
export const POST = route({ auth: true }, async ({ user, req, ip }) => {
  if (!(await rateLimit(`rx:${user!.id}`, 20, 3600))) throw tooMany();
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw badRequest("Please choose a file");
  const buf = Buffer.from(await file.arrayBuffer());
  const v = validateUpload(buf, file.type);
  if (!v.ok) throw badRequest(v.error);
  const key = await saveFile("prescriptions", buf, v.ext);
  const [r] = await db.insert(prescriptions).values({
    userId: user!.id, storageKey: key, mime: v.mime,
    patientName: String(form.get("patientName") ?? "").slice(0, 120) || null,
    doctorName: String(form.get("doctorName") ?? "").slice(0, 120) || null,
    customerNote: String(form.get("note") ?? "").slice(0, 500) || null,
    wantsAssistance: form.get("assist") === "1",
  });
  await audit({ id: user!.id, role: user!.role }, "prescription.upload", "prescription", r.insertId, undefined, ip);
  return { id: r.insertId, status: "pending" };
});

/** Delete a prescription that isn't attached to an order (orders keep theirs for dispensing records). */
export const DELETE = route({ auth: true }, async ({ user, req, ip }) => {
  const id = Number(new URL(req.url).searchParams.get("id"));
  const [rx] = await db.select().from(prescriptions).where(and(eq(prescriptions.id, id), eq(prescriptions.userId, user!.id))).limit(1);
  if (!rx) throw notFound();
  const [used] = await db.select({ id: orders.id }).from(orders).where(eq(orders.prescriptionId, id)).limit(1);
  if (used) throw conflict("This prescription is linked to an order and must be kept as a dispensing record.");
  await db.delete(prescriptionReviews).where(eq(prescriptionReviews.prescriptionId, id));
  await db.delete(prescriptions).where(eq(prescriptions.id, id));
  await deleteFile(rx.storageKey);
  await audit({ id: user!.id, role: user!.role }, "prescription.delete", "prescription", id, undefined, ip);
  return { ok: true };
});
