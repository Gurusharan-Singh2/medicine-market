import { route } from "@/lib/api";
import { addressComplete, AppError, badRequest, checkServiceability, notFound, pincodeInfo, pincodeReason } from "@medical/core";
import { addressSchema } from "@medical/validation";
import { addresses, db, servicePincodes } from "@medical/database";
import { and, desc, eq } from "drizzle-orm";

/** Addresses can only be saved for PIN codes we deliver to. */
async function assertDeliverable(pincode: string) {
  if (!(await pincodeInfo(pincode))?.active) throw new AppError(422, "pincode_unserviceable", pincodeReason(pincode));
}

export const GET = route({ auth: true }, async ({ user }) => {
  const [rows, pins] = await Promise.all([
    db.select().from(addresses).where(eq(addresses.userId, user!.id)).orderBy(desc(addresses.isDefault), desc(addresses.id)),
    db.select({ pincode: servicePincodes.pincode }).from(servicePincodes).where(eq(servicePincodes.active, true)),
  ]);
  const active = new Set(pins.map((p) => p.pincode));
  // The database gives decimals as text; the location check needs numbers.
  return { addresses: rows.map((a) => ({ ...a, lat: Number(a.lat), lng: Number(a.lng), deliverable: active.has(a.pincode), complete: addressComplete(a) })) };
});

export const POST = route({ auth: true, body: addressSchema }, async ({ user, body }) => {
  await assertDeliverable(body.pincode);
  if (body.isDefault) await db.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, user!.id));
  const [r] = await db.insert(addresses).values({ ...body, userId: user!.id, lat: String(body.lat), lng: String(body.lng), line2: body.line2 ?? null, landmark: body.landmark ?? null, isDefault: body.isDefault ?? false });
  return { id: r.insertId, serviceability: await checkServiceability(body) };
});

export const DELETE = route({ auth: true }, async ({ user, req }) => {
  const id = Number(new URL(req.url).searchParams.get("id"));
  await db.delete(addresses).where(and(eq(addresses.id, id), eq(addresses.userId, user!.id)));
  return { ok: true };
});

/** Edit an address (?id=) — full body; or `{ isDefault: true }` only to make it the default. */
export const PUT = route({ auth: true }, async ({ user, req }) => {
  const id = Number(new URL(req.url).searchParams.get("id"));
  const [a] = await db.select({ id: addresses.id }).from(addresses).where(and(eq(addresses.id, id), eq(addresses.userId, user!.id))).limit(1);
  if (!a) throw notFound();
  const raw = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (Object.keys(raw).length === 1 && raw.isDefault === true) {
    await db.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, user!.id));
    await db.update(addresses).set({ isDefault: true }).where(eq(addresses.id, id));
    return { ok: true };
  }
  const parsed = addressSchema.safeParse(raw);
  if (!parsed.success) throw badRequest(parsed.error.issues[0]?.message ?? "Invalid address");
  const b = parsed.data;
  await assertDeliverable(b.pincode);
  if (b.isDefault) await db.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, user!.id));
  await db.update(addresses).set({ ...b, lat: String(b.lat), lng: String(b.lng), line2: b.line2 ?? null, landmark: b.landmark ?? null, isDefault: b.isDefault ?? false }).where(eq(addresses.id, id));
  return { ok: true, serviceability: await checkServiceability(b) };
});
