import { currentUser, route } from "@/lib/api";
import { cartLines, getOrCreateCart, setCartQty } from "@medical/core";
import { cartItemSchema } from "@medical/validation";
import { cookies } from "next/headers";

async function cart() {
  const user = await currentUser();
  const jar = await cookies();
  const c = await getOrCreateCart(user?.id ?? null, jar.get("mh_cart")?.value ?? null);
  if (c.guestToken && c.guestToken !== jar.get("mh_cart")?.value) jar.set("mh_cart", c.guestToken, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30 });
  return c.cartId;
}

export const GET = route({}, async () => ({ items: await cartLines(await cart()) }));
export const PUT = route({ body: cartItemSchema }, async ({ body }) => {
  const id = await cart();
  await setCartQty(id, body.productId, body.qty);
  return { items: await cartLines(id) };
});
