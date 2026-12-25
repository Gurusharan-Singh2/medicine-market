import { route } from "@/lib/api";
import { audit, conflict, encrypt, hashPassword, normalisePhone, resolveArea } from "@medical/core";
import { vendorRegistrationSchema } from "@medical/validation";
import { db, users, vendorLicences, vendors } from "@medical/database";
import { eq, or } from "drizzle-orm";

/** Self-registration. The account stays in "pending" KYC until an admin verifies licences and documents. */
export const POST = route({ body: vendorRegistrationSchema }, async ({ body, ip }) => {
  const phone = normalisePhone(body.phone);
  const [dup] = await db.select({ id: users.id }).from(users).where(or(eq(users.email, body.email), eq(users.phone, phone))).limit(1);
  if (dup) throw conflict("An account with this email or phone already exists");
  const area = await resolveArea({ lat: body.lat, lng: body.lng });
  if (!area) throw conflict("We are not operating in this city yet");
  const vendorId = await db.transaction(async (tx) => {
    const [u] = await tx.insert(users).values({ role: "vendor", name: body.ownerName, email: body.email, phone, passwordHash: hashPassword(body.password), dataConsentAt: new Date() });
    const [v] = await tx.insert(vendors).values({
      userId: u.insertId, businessName: body.businessName, ownerName: body.ownerName, phone, email: body.email, address: body.address, lat: String(body.lat), lng: String(body.lng),
      cityId: area.city.id, zoneId: area.zone?.id ?? null, gstin: body.gstin || null, bankAccountEnc: encrypt(`${body.bankAccount}|${body.ifsc}`), openTime: body.openTime, closeTime: body.closeTime,
      serviceRadiusKm: body.serviceRadiusKm.toFixed(2), kycStatus: "pending",
    });
    await tx.insert(vendorLicences).values({ vendorId: v.insertId, type: body.licenceType, licenceNo: body.drugLicenceNo, pharmacistName: body.pharmacistName ?? null, pharmacistRegNo: body.pharmacistRegNo ?? null, validTo: new Date(body.licenceValidTo), verified: false });
    return v.insertId;
  });
  await audit(null, "vendor.registered", "vendor", vendorId, { licenceType: body.licenceType }, ip);
  return { vendorId, status: "pending" };
});
