import { route } from "@/lib/api";
import { deliveryEta, getLocation, servingVendorIds } from "@/lib/location";
import { cartSuggestions } from "@medical/core";

/** "You might also like" for the products in the cart: ?ids=1,2,3 */
export const GET = route({}, async ({ req }) => {
  const ids = (new URL(req.url).searchParams.get("ids") ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 50);
  const [items, eta] = await Promise.all([servingVendorIds(await getLocation()).then((v) => cartSuggestions(ids, v)), deliveryEta()]);
  return { items, eta };
});
