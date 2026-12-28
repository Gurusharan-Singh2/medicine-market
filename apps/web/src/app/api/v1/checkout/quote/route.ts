import { route } from "@/lib/api";
import { getLocation, keepLocationAfterLogin } from "@/lib/location";
import { quote } from "@medical/core";
import { quoteSchema } from "@medical/validation";
import { db, addresses } from "@medical/database";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

export const POST = route({ body: quoteSchema.extend({ addressId: z.coerce.number().int().positive().optional() }) }, async ({ body, user }) => {
  let point: { lat: number; lng: number; pincode?: string | null } | null = body.lat !== undefined && body.lng !== undefined ? { lat: body.lat, lng: body.lng } : await getLocation();
  // Locations picked before they were linked to the address book: from now on the cart counts with the same address as checkout.
  if (!body.addressId && body.lat === undefined && user) point = (await keepLocationAfterLogin(user)) ?? point;
  if (body.addressId && user) {
    const [a] = await db.select().from(addresses).where(and(eq(addresses.id, body.addressId), eq(addresses.userId, user.id))).limit(1);
    if (a) point = { lat: Number(a.lat), lng: Number(a.lng), pincode: a.pincode };
  }
  return quote(point ? { lat: point.lat, lng: point.lng, pincode: point.pincode } : null, body.items, { couponCode: body.couponCode, tip: body.tip, donate: body.donate, userId: user?.id, laterGiftIds: body.laterGiftIds });
});
