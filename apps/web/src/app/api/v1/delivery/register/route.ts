import { route } from "@/lib/api";
import { audit, conflict, encrypt, hashPassword, normalisePhone } from "@medical/core";
import { partnerRegistrationSchema } from "@medical/validation";
import { cities, db, deliveryPartners, users } from "@medical/database";
import { asc, eq, or } from "drizzle-orm";

export const POST = route({ body: partnerRegistrationSchema }, async ({ body, ip }) => {
  const phone = normalisePhone(body.phone);
  const [dup] = await db.select({ id: users.id }).from(users).where(or(eq(users.email, body.email), eq(users.phone, phone))).limit(1);
  if (dup) throw conflict("An account with this email or phone already exists");
  const [city] = await db.select().from(cities).where(eq(cities.active, true)).orderBy(asc(cities.id)).limit(1);
  if (!city) throw conflict("We are not taking new delivery partners right now");
  const id = await db.transaction(async (tx) => {
    const [u] = await tx.insert(users).values({ role: "delivery", name: body.name, email: body.email, phone, passwordHash: hashPassword(body.password), dataConsentAt: new Date() });
    const [p] = await tx.insert(deliveryPartners).values({ userId: u.insertId, name: body.name, phone, email: body.email, vehicleType: body.vehicleType, vehicleNo: body.vehicleNo ?? null, drivingLicenceNo: body.drivingLicenceNo ?? null, payoutEnc: encrypt(body.upiOrAccount), emergencyContact: body.emergencyContact, cityId: city.id, zoneId: body.zoneId ?? null, kycStatus: "pending" });
    return p.insertId;
  });
  await audit(null, "delivery.registered", "delivery_partner", id, undefined, ip);
  return { partnerId: id, status: "pending" };
});
