import { route } from "@/lib/api";
import { getLocation, selectedAddressId, setLocation } from "@/lib/location";
import { addressTitle, addressTodo, AppError, assertPinPlaced, badRequest, checkServiceability, deleteAddress, notFound, pincodeInfo, pincodeReason, servedPins } from "@medical/core";
import { addressSchema } from "@medical/validation";
import { addresses, db } from "@medical/database";
import { and, desc, eq } from "drizzle-orm";

/** Addresses can only be saved for PIN codes we deliver to. */
async function assertDeliverable(pincode: string) {
  if (!(await pincodeInfo(pincode))?.active) throw new AppError(422, "pincode_unserviceable", pincodeReason(pincode));
}

export const GET = route({ auth: true }, async ({ user }) => {
  const [rows, pins] = await Promise.all([db.select().from(addresses).where(eq(addresses.userId, user!.id)).orderBy(desc(addresses.isDefault), desc(addresses.id)), servedPins()]);
  const active = new Set(pins.map((p) => p.pincode));
  // The database gives decimals as text; the location check needs numbers.
  return { addresses: rows.map((a) => ({ ...a, lat: Number(a.lat), lng: Number(a.lng), deliverable: active.has(a.pincode), todo: addressTodo(a, pins) })) };
});

export const POST = route({ auth: true, body: addressSchema }, async ({ user, body }) => {
  await assertDeliverable(body.pincode);
  await assertPinPlaced(body);
  if (body.isDefault) await db.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, user!.id));
  const [r] = await db.insert(addresses).values({ ...body, userId: user!.id, lat: String(body.lat), lng: String(body.lng), line2: body.line2 ?? null, landmark: body.landmark ?? null, isDefault: body.isDefault ?? false });
  return { id: r.insertId, serviceability: await checkServiceability(body) };
});

export const DELETE = route({ auth: true }, async ({ user, req }) => {
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id < 1) throw badRequest("Unknown address");
  await deleteAddress(user!.id, id);
  if ((await selectedAddressId(user!.id)) === id) {
    // Delivery stays in the same area, but no longer under the name of the deleted address.
    const loc = (await getLocation())!;
    const area = loc.pincode ? await pincodeInfo(loc.pincode) : null;
    await setLocation({ ...loc, label: area ? `${area.areaName}, ${area.city}` : loc.label, addressId: undefined });
  }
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
  await assertPinPlaced(b);
  if (b.isDefault) await db.update(addresses).set({ isDefault: false }).where(eq(addresses.userId, user!.id));
  await db.update(addresses).set({ ...b, lat: String(b.lat), lng: String(b.lng), line2: b.line2 ?? null, landmark: b.landmark ?? null, isDefault: b.isDefault ?? false }).where(eq(addresses.id, id));
  // The selected delivery place follows its address.
  if ((await selectedAddressId(user!.id)) === id) await setLocation({ lat: b.lat, lng: b.lng, label: addressTitle({ label: b.label, line1: b.line1, line2: b.line2 ?? null }), pincode: b.pincode, keptFor: user!.id, addressId: id });
  return { ok: true, serviceability: await checkServiceability(b) };
});
