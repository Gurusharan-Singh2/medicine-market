import { route } from "@/lib/api";
import { pincodeInfo, PINCODE_RE } from "@medical/core";

/** Is a PIN code deliverable? Used by the address form and the location picker. */
export const GET = route({}, async ({ req }) => {
  const code = (new URL(req.url).searchParams.get("code") ?? "").trim();
  if (!PINCODE_RE.test(code)) return { pincode: code, deliverable: false, reason: "Enter a 6-digit PIN code" };
  const info = await pincodeInfo(code);
  return info?.active
    ? { pincode: code, deliverable: true, areaName: info.areaName, city: info.city, lat: info.lat, lng: info.lng }
    : { pincode: code, deliverable: false, reason: `We don't deliver to PIN code ${code} yet.` };
});
