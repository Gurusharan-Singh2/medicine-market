import { route } from "@/lib/api";
import { can, consultOf, notFound, orderTracking, refundsOf, spinState } from "@medical/core";
import { db, orderItems, orders, products } from "@medical/database";
import { eq } from "drizzle-orm";

export const GET = route({ auth: true }, async ({ user, params }) => {
  const [o] = await db.select({ id: orders.id, userId: orders.userId }).from(orders).where(eq(orders.code, params.code ?? "")).limit(1);
  if (!o || (o.userId !== user!.id && !can(user!.role, "orders.view_all"))) throw notFound();
  const t = await orderTracking(o.id);
  const items = (await db.select({ i: orderItems, imageUrl: products.imageUrl, form: products.form, slug: products.slug }).from(orderItems).innerJoin(products, eq(products.id, orderItems.productId)).where(eq(orderItems.orderId, o.id))).map(({ i, ...p }) => ({ ...i, ...p }));
  const showOtp = o.userId === user!.id;
  const spin = showOtp ? await spinState(t!.order) : null;
  const refund = (await refundsOf([o.id])).map(({ id, amount, status, processedAt }) => ({ id, amount, status, processedAt }));
  const consult = showOtp ? await consultOf(o.id) : null;
  return { ...t, items, spin, consult, refunds: refund, order: { ...t!.order, pickupOtp: undefined, deliveryOtp: showOtp ? t!.order.deliveryOtp : undefined } };
});
