import { route } from "@/lib/api";
import { cartLines, clearCart, createPayment, getOrCreateCart, placeOrder } from "@medical/core";
import { placeOrderSchema } from "@medical/validation";
import { db, orders } from "@medical/database";
import { desc, eq } from "drizzle-orm";

export const GET = route({ auth: true }, async ({ user }) => ({
  orders: await db.select({ id: orders.id, code: orders.code, status: orders.status, total: orders.total, createdAt: orders.createdAt, paymentStatus: orders.paymentStatus }).from(orders).where(eq(orders.userId, user!.id)).orderBy(desc(orders.id)).limit(50),
}));

/** Places an order from the server-side cart. Online payments return a hosted-checkout URL. */
export const POST = route({ auth: true, body: placeOrderSchema }, async ({ user, body }) => {
  const { cartId } = await getOrCreateCart(user!.id, null);
  const items = await cartLines(cartId);
  const placed = await placeOrder({ userId: user!.id, addressId: body.addressId, items, paymentMethod: body.paymentMethod, couponCode: body.couponCode, prescriptionId: body.prescriptionId, tip: body.tip, donate: body.donate, instructions: [...new Set(body.instructions ?? []), ...(body.note ? [body.note] : [])].join(" · ") || undefined, surgeFee: body.surgeFee, giftIds: body.giftIds });
  await clearCart(cartId);
  if (body.paymentMethod !== "cod") {
    const [o] = await db.select({ total: orders.total }).from(orders).where(eq(orders.id, placed.orderId)).limit(1);
    const p = await createPayment("order", placed.orderId, user!.id, o!.total, body.paymentMethod);
    return { code: placed.code, payUrl: p.provider === "mock" ? `/pay/${p.providerOrderId}` : `/pay/${p.providerOrderId}?provider=razorpay` };
  }
  return { code: placed.code };
});
