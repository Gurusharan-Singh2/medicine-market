import "server-only";
import { audit, hashPassword, normalisePhone, resolveArea } from "@medical/core";
import { db, SECTION, servicePincodes, users, vendorLicences, vendors, type sections } from "@medical/database";
import { eq, or } from "drizzle-orm";
import { randomInt } from "node:crypto";
import { z } from "zod";
import { lookupPincode } from "./geocode";

const text = (max: number) => z.string().trim().max(max);
const need = (what: string, max: number) => z.string({ error: `${what} is missing` }).trim().min(2, `${what} is missing`).max(max, `${what} is too long`);

/** 2027-12-31, 31-12-2027 or 31/12/2027 → 2027-12-31; null if it is no date. */
export function readDate(v: string): string | null {
  const t = v.trim();
  const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(t);
  const iso = m ? `${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}` : t;
  const d = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T00:00:00Z`) : null;
  return d && !Number.isNaN(d.getTime()) && d.toISOString().startsWith(iso) ? iso : null;
}

const time = (fallback: string) => text(5).default("").transform((v) => (v ? v.padStart(5, "0") : fallback)).refine((v) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v), "Write the time as 09:00");

/** One line of the file. Column names are the keys. */
export const storeRow = z.object({
  business_name: need("business_name", 160),
  owner_name: need("owner_name", 120),
  phone: z.string({ error: "phone is missing" }).trim().refine((v) => /^(\+?91)?[6-9]\d{9}$/.test(v.replace(/[\s-]/g, "")), "phone is not a valid mobile number"),
  email: z.string({ error: "email is missing" }).trim().toLowerCase().pipe(z.email("email is not valid")),
  address: need("address", 255),
  pincode: text(6).default("").refine((v) => !v || /^\d{6}$/.test(v), "pincode must have 6 digits"),
  lat: text(20).default(""),
  lng: text(20).default(""),
  gstin: text(20).toUpperCase().default("").refine((v) => !v || /^[0-9A-Z]{15}$/.test(v), "gstin must have 15 characters"),
  open_time: time("08:00"),
  close_time: time("22:00"),
  radius_km: text(6).default("").refine((v) => !v || (Number(v) >= 1 && Number(v) <= 10), "radius_km must be 1 to 10"),
  licence_no: text(80).default(""),
  licence_valid_to: text(12).default(""),
  pharmacist_name: text(120).default(""),
  pharmacist_reg_no: text(80).default(""),
});

/** Easy to read out on the phone: no 0/O, 1/l/I. */
const LETTERS = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
const newPassword = () => Array.from({ length: 10 }, () => LETTERS[randomInt(LETTERS.length)]).join("");

/** Adds one store with a login. It waits for approval like a store that registered itself. */
export async function importStore(raw: Record<string, string>, section: typeof sections.$inferSelect, actor: { id: number; role: string }, ip: string) {
  const parsed = storeRow.safeParse(raw);
  if (!parsed.success) throw new Error(parsed.error.issues[0]!.message);
  const r = parsed.data;
  let validTo: string | null = null;
  if (section.id === SECTION.medicine) {
    if (!r.licence_no) throw new Error("licence_no is missing: a pharmacy needs its drug licence");
    validTo = readDate(r.licence_valid_to);
    if (!validTo) throw new Error("licence_valid_to is not a date, for example 31-12-2027");
    if (validTo <= new Date().toISOString().slice(0, 10)) throw new Error("the drug licence has expired");
  }
  const phone = normalisePhone(r.phone);
  const [dup] = await db.select({ email: users.email }).from(users).where(or(eq(users.email, r.email), eq(users.phone, phone))).limit(1);
  if (dup) throw new Error(`an account with this ${dup.email === r.email ? "email" : "phone"} already exists`);

  let at = r.lat && r.lng ? { lat: Number(r.lat), lng: Number(r.lng) } : null;
  if (at && !(Math.abs(at.lat) <= 90 && Math.abs(at.lng) <= 180)) throw new Error("lat or lng is not a number");
  const exact = !!at;
  if (!at && r.pincode) {
    const [known] = await db.select({ lat: servicePincodes.lat, lng: servicePincodes.lng }).from(servicePincodes).where(eq(servicePincodes.pincode, r.pincode)).limit(1);
    const found = known ?? (await lookupPincode(r.pincode));
    if (found.lat !== undefined && found.lng !== undefined) at = { lat: Number(found.lat), lng: Number(found.lng) };
  }
  if (!at) throw new Error(r.pincode ? "the place of this PIN code was not found: add lat and lng" : "add lat and lng, or a pincode");
  const area = await resolveArea(at);
  if (!area) throw new Error("this place is not near a city you deliver in (see Delivery areas)");

  const password = newPassword();
  const vendorId = await db.transaction(async (tx) => {
    const [u] = await tx.insert(users).values({ role: "vendor", name: r.owner_name, email: r.email, phone, passwordHash: hashPassword(password) });
    const [v] = await tx.insert(vendors).values({
      sectionId: section.id, userId: u.insertId, businessName: r.business_name, ownerName: r.owner_name, phone, email: r.email, address: r.address, lat: at.lat.toFixed(7), lng: at.lng.toFixed(7),
      cityId: area.city.id, zoneId: area.zone?.id ?? null, gstin: r.gstin || null, openTime: r.open_time, closeTime: r.close_time, serviceRadiusKm: Number(r.radius_km || 6).toFixed(2), kycStatus: "pending",
    });
    if (validTo) await tx.insert(vendorLicences).values({ vendorId: v.insertId, type: "retail", licenceNo: r.licence_no, pharmacistName: r.pharmacist_name || null, pharmacistRegNo: r.pharmacist_reg_no || null, validTo: new Date(validTo), verified: false });
    return v.insertId;
  });
  await audit({ id: actor.id, role: actor.role as "admin" }, "vendor.imported", "vendor", vendorId, { sectionId: section.id }, ip);
  return { name: r.business_name, email: r.email, phone, password, exact };
}
