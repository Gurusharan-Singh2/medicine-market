import { route } from "@/lib/api";
import { addressComplete, badRequest, bookLabTest, createPayment } from "@medical/core";
import { labBookingSchema } from "@medical/validation";
import { addresses, db } from "@medical/database";
import { and, eq } from "drizzle-orm";

export const POST = route({ auth: true, body: labBookingSchema }, async ({ user, body }) => {
  let address: Record<string, unknown> | null = null;
  if (body.mode === "home") {
    const [a] = body.addressId ? await db.select().from(addresses).where(and(eq(addresses.id, body.addressId), eq(addresses.userId, user!.id))).limit(1) : [];
    if (!a) throw badRequest("Select a collection address");
    if (!addressComplete(a)) throw badRequest("Add the house number, name and mobile number of this address first");
    address = { recipientName: a.recipientName, phone: a.phone, line1: a.line1, line2: a.line2, city: a.city, pincode: a.pincode, lat: a.lat, lng: a.lng };
  }
  const b = await bookLabTest({ ...body, userId: user!.id, address });
  if (body.paymentMethod !== "cod") {
    const p = await createPayment("lab_booking", b.id, user!.id, b.amount, body.paymentMethod);
    return { code: b.code, payUrl: `/pay/${p.providerOrderId}` };
  }
  return { code: b.code };
});
