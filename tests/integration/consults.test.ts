import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as core from "../../packages/core/src";
import { closeDb, db, doctorCallSettings, doctorConsults, doctors, prescriptions, products } from "../../packages/database/src";
import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { makeCustomer, openVendorOffer, order, rxProduct } from "./helpers";

const admin = { id: 1, role: "admin" as const };
const written = { patientName: "Asha Devi", patientAge: 42, patientSex: "female" as const, complaint: "Cough for a week", diagnosis: "Bronchitis" };
let a: { id: number; userId: number };
let b: { id: number; userId: number };
beforeAll(async () => {
  const rows = await db.select({ id: doctors.id, userId: doctors.userId }).from(doctors).where(and(eq(doctors.verificationStatus, "verified"), isNotNull(doctors.userId))).limit(2);
  [a, b] = rows as [typeof a, typeof b];
  await db.delete(doctorCallSettings);
  await expect(core.allowDoctorCalls(a.id, true)).rejects.toThrow(/demo/);
  await db.update(doctors).set({ isDemo: false }).where(inArray(doctors.id, [a.id, b.id]));
});
afterAll(async () => {
  await db.update(doctors).set({ isDemo: true }).where(inArray(doctors.id, [a.id, b.id]));
  await db.delete(doctorCallSettings);
  core.getRedis()?.disconnect();
  await closeDb();
});

async function ask(phone = "9876543210") {
  const c = await makeCustomer();
  const items = [{ productId: await rxProduct(), qty: 1 }];
  const placed = await core.placeOrder({ userId: c.userId, addressId: c.addressId, items, paymentMethod: "cod", consultPhone: phone });
  const [consult] = await db.select().from(doctorConsults).where(eq(doctorConsults.orderId, placed.orderId));
  return { c, items, ...placed, consult: consult! };
}
const mine = async (d: { userId: number }, id: number) => (await core.doctorCalls(d.userId)).calls.find((x) => x.id === id);

describe("a doctor calls customers without a prescription", () => {
  it("is offered only while an allowed doctor is ready", async () => {
    expect(await core.doctorCallsOpen()).toBe(false);
    await expect(core.setDoctorOnline(a.userId, true)).rejects.toThrow(/admin/);
    await expect(ask()).rejects.toThrow(/No doctor/);
    await core.allowDoctorCalls(a.id, true);
    await core.allowDoctorCalls(b.id, true);
    expect(await core.doctorCallsOpen()).toBe(false);
    await core.setDoctorOnline(a.userId, true);
    await core.setDoctorOnline(b.userId, true);
    expect(await core.doctorCallsOpen()).toBe(true);
  });

  it("the order waits; one doctor gets the call and the number; the prescription releases the order", async () => {
    const o = await ask();
    expect((await order(o.orderId)).status).toBe("rx_review");
    expect(await openVendorOffer(o.orderId)).toBeFalsy();
    await expect(core.reviewPrescription(admin, o.consult.prescriptionId, "approved")).rejects.toThrow(/no prescription yet/);
    expect((await mine(a, o.consult.id))).toMatchObject({ mine: false, phone: null, patientName: null });
    const taken = await Promise.allSettled([core.takeConsult(a.userId, o.consult.id), core.takeConsult(b.userId, o.consult.id)]);
    expect(taken.map((t) => t.status).sort()).toEqual(["fulfilled", "rejected"]);
    const [doc, other] = taken[0]!.status === "fulfilled" ? [a, b] : [b, a];
    expect(await mine(doc, o.consult.id)).toMatchObject({ mine: true, phone: "9876543210" });
    expect(await mine(other, o.consult.id)).toBeUndefined();
    await expect(core.issueConsult(other.userId, o.consult.id, { ...written, medicines: [{ dose: "1-0-1", days: 5 }] })).rejects.toThrow(/no longer yours/);
    await expect(core.issueConsult(doc.userId, o.consult.id, { ...written, medicines: [] })).rejects.toThrow(/every medicine/);
    // Nobody can use it for another order before the doctor has written it.
    await expect(core.placeOrder({ userId: o.c.userId, addressId: o.c.addressId, items: o.items, paymentMethod: "cod", prescriptionId: o.consult.prescriptionId })).rejects.toThrow(/not valid/);
    await core.issueConsult(doc.userId, o.consult.id, { ...written, medicines: [{ dose: "1-0-1 after food", days: 5 }] });
    expect((await order(o.orderId)).status).toBe("awaiting_vendor");
    expect(await openVendorOffer(o.orderId)).toBeTruthy();
    const doc1 = await core.consultDocument(o.consult.prescriptionId);
    expect(doc1).toMatchObject({ patientName: "Asha Devi", doctorId: doc.id, medicines: [{ dose: "1-0-1 after food", days: 5 }] });
    expect(doc1!.doctorRegistration).toBeTruthy();
    const again = await core.placeOrder({ userId: o.c.userId, addressId: o.c.addressId, items: o.items, paymentMethod: "cod", prescriptionId: o.consult.prescriptionId });
    expect((await order(again.orderId)).status).toBe("awaiting_vendor"); // same medicine
  });

  it("no answer puts the call back; a decline cancels the order", async () => {
    const o = await ask();
    await core.takeConsult(a.userId, o.consult.id);
    await core.consultNoAnswer(a.userId, o.consult.id);
    expect(await core.consultOf(o.orderId)).toMatchObject({ status: "waiting", attempts: 1, doctor: null });
    await core.setConsultPhone(o.c.userId, o.code, "9123456780");
    await core.takeConsult(b.userId, o.consult.id);
    expect((await mine(b, o.consult.id))!.phone).toBe("9123456780");
    await core.declineConsult(b.userId, o.consult.id, "Please see a doctor in person");
    expect(await order(o.orderId)).toMatchObject({ status: "cancelled" });
    const [rx] = await db.select().from(prescriptions).where(eq(prescriptions.id, o.consult.prescriptionId));
    expect(rx!.status).toBe("rejected");
  });

  it("a cancelled order leaves the list and can't get a prescription", async () => {
    const o = await ask();
    await core.takeConsult(a.userId, o.consult.id);
    await core.cancelOrder({ id: o.c.userId, role: "customer" }, o.orderId, "Changed my mind");
    expect(await mine(a, o.consult.id)).toBeUndefined();
    await expect(core.issueConsult(a.userId, o.consult.id, { ...written, medicines: [{ dose: "1-0-1", days: 5 }] })).rejects.toThrow();
  });

  it("Schedule X medicines need a real visit", async () => {
    const id = await rxProduct();
    const [was] = await db.select({ s: products.schedule }).from(products).where(eq(products.id, id));
    await db.update(products).set({ schedule: "X" }).where(eq(products.id, id));
    try {
      await expect(ask()).rejects.toThrow(/doctor you visit/);
    } finally {
      await db.update(products).set({ schedule: was!.s }).where(eq(products.id, id));
    }
  });

  it("an admin adds a real doctor, who takes calls only after verification", async () => {
    const [d0] = await db.select().from(doctors).where(eq(doctors.id, a.id));
    const email = `dr-${Date.now()}@example.com`;
    const v = { name: "Dr. Real Person", specializationId: d0!.specializationId, qualifications: "MBBS", registrationNo: "UPMC 12345", experienceYears: 4, fee: 300, clinicName: "Test Clinic", clinicAddress: "1 Main Road", cityId: d0!.cityId, phone: "9876501234", languages: "Hindi", email };
    const made = await core.addDoctor(v);
    expect(made.password.length).toBeGreaterThanOrEqual(12);
    await expect(core.addDoctor(v)).rejects.toThrow(/already/);
    const [d] = await db.select().from(doctors).where(eq(doctors.registrationNo, "UPMC 12345")).orderBy(desc(doctors.id)).limit(1);
    expect(d).toMatchObject({ verificationStatus: "pending", published: false, isDemo: false });
    await expect(core.allowDoctorCalls(d!.id, true)).rejects.toThrow(/Verify/);
    await db.delete(doctors).where(eq(doctors.id, d!.id));
  });

  it("stopping calls for a doctor takes the option away", async () => {
    await core.allowDoctorCalls(a.id, false);
    await core.allowDoctorCalls(b.id, false);
    expect(await core.doctorCallsOpen()).toBe(false);
    expect((await core.doctorCalls(a.userId)).calls).toEqual([]);
  });
});
