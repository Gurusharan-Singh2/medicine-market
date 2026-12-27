import { cartItems, carts, db, products, SHOP_SECTION } from "@medical/database";
import { and, eq, inArray } from "drizzle-orm";
import { randomToken } from "./crypto";
import { badRequest } from "./errors";

export const MAX_QTY = 10;

export async function getOrCreateCart(userId: number | null, guestToken: string | null): Promise<{ cartId: number; guestToken: string | null }> {
  if (userId) {
    const [c] = await db.select().from(carts).where(eq(carts.userId, userId)).limit(1);
    if (c) return { cartId: c.id, guestToken: null };
    const [r] = await db.insert(carts).values({ userId });
    return { cartId: r.insertId, guestToken: null };
  }
  if (guestToken) {
    const [c] = await db.select().from(carts).where(eq(carts.guestToken, guestToken)).limit(1);
    if (c) return { cartId: c.id, guestToken };
  }
  const token = randomToken(24);
  const [r] = await db.insert(carts).values({ guestToken: token });
  return { cartId: r.insertId, guestToken: token };
}

export async function cartLines(cartId: number) {
  return db.select({ productId: cartItems.productId, qty: cartItems.qty }).from(cartItems).where(eq(cartItems.cartId, cartId));
}

export async function setCartQty(cartId: number, productId: number, qty: number) {
  if (!Number.isInteger(qty) || qty < 0 || qty > MAX_QTY) throw badRequest(`Quantity must be between 0 and ${MAX_QTY}`);
  if (qty === 0) {
    await db.delete(cartItems).where(and(eq(cartItems.cartId, cartId), eq(cartItems.productId, productId)));
    return;
  }
  const [p] = await db.select({ id: products.id, restricted: products.restricted, active: products.active, sectionId: products.sectionId }).from(products).where(eq(products.id, productId)).limit(1);
  if (!p || !p.active || p.restricted || p.sectionId !== SHOP_SECTION) throw badRequest("This product cannot be added to cart");
  await db.insert(cartItems).values({ cartId, productId, qty }).onDuplicateKeyUpdate({ set: { qty } });
}

/** Merges a guest cart into the user's cart on login (quantities summed, capped). */
export async function mergeGuestCart(userId: number, guestToken: string | null) {
  if (!guestToken) return;
  const [guest] = await db.select().from(carts).where(eq(carts.guestToken, guestToken)).limit(1);
  if (!guest) return;
  const { cartId } = await getOrCreateCart(userId, null);
  const gl = await cartLines(guest.id);
  const ul = new Map((await cartLines(cartId)).map((l) => [l.productId, l.qty]));
  // An item that is no longer sold must not stop the login.
  const sold = new Set((gl.length ? await db.select({ id: products.id }).from(products).where(and(inArray(products.id, gl.map((l) => l.productId)), eq(products.active, true), eq(products.restricted, false), eq(products.sectionId, SHOP_SECTION))) : []).map((p) => p.id));
  for (const l of gl) if (sold.has(l.productId)) await setCartQty(cartId, l.productId, Math.min(MAX_QTY, (ul.get(l.productId) ?? 0) + l.qty));
  await db.delete(carts).where(eq(carts.id, guest.id));
}

export async function clearCart(cartId: number, productIds?: number[]) {
  await db.delete(cartItems).where(and(eq(cartItems.cartId, cartId), productIds ? inArray(cartItems.productId, productIds) : undefined));
}
