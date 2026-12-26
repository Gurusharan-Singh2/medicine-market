import { route } from "@/lib/api";
import { lookupPincode } from "@/lib/geocode";
import { badRequest, can, forbidden, PINCODE_RE } from "@medical/core";

/** Fills in a PIN code on the delivery areas page: area names, city and position. */
export const GET = route({ roles: ["admin", "support"] }, async ({ req, user }) => {
  if (!can(user!.role, "settings.manage")) throw forbidden();
  const code = new URL(req.url).pathname.split("/").at(-1) ?? "";
  if (!PINCODE_RE.test(code)) throw badRequest("Enter a 6-digit PIN code");
  return lookupPincode(code);
});
