import { route } from "@/lib/api";
import { availability, getOrCreateCart, notFound, setCartQty, cartLines, MAX_QTY } from "@medical/core";
import { db, orderItems, orders, products } from "@medical/database";
import { and, eq } from "drizzle-orm";

/** Adds every still-sellable item of a past order to the cart (Rx items still need a prescription at checkout). */
export const POST = route({ auth: true }, async ({ user, params }) => {
  const [o] = await db.select({ id: orders.id }).from(orders).where(and(eq(orders.code, params.code ?? ""), eq(orders.userId, user!.id))).limit(1);
  if (!o) throw notFound();
  const items = await db.select({ productId: orderItems.productId, qty: orderItems.qty }).from(orderItems).innerJoin(products, eq(products.id, orderItems.productId)).where(and(eq(orderItems.orderId, o.id), eq(products.active, true), eq(products.restricted, false)));
  const avail = await availability(items.map((i) => i.productId));
  const { cartId } = await getOrCreateCart(user!.id, null);
  const current = new Map((await cartLines(cartId)).map((l) => [l.productId, l.qty]));
  let added = 0;
  for (const it of items) {
    if (!avail.has(it.productId)) continue;
    await setCartQty(cartId, it.productId, Math.min(MAX_QTY, (current.get(it.productId) ?? 0) + it.qty));
    added++;
  }
  return { added, skipped: items.length - added };
});
