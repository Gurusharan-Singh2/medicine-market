import { route } from "@/lib/api";
import { audit, badRequest, can, forbidden, saveFile, validateUpload } from "@medical/core";

/** Uploads a public storefront picture (banner, category, theme or article cover) and returns its address. */
export const POST = route({ roles: ["admin", "support"] }, async ({ user, req, ip }) => {
  if (!can(user!.role, "coupons.manage") && !can(user!.role, "catalog.manage") && !can(user!.role, "cms.write")) throw forbidden();
  const file = (await req.formData()).get("file");
  if (!(file instanceof File)) throw badRequest("Choose a picture");
  const buf = Buffer.from(await file.arrayBuffer());
  const v = validateUpload(buf, file.type);
  if (!v.ok) throw badRequest(v.error);
  if (v.ext === "pdf") throw badRequest("Only JPG, PNG or WEBP pictures are allowed");
  const key = await saveFile("media", buf, v.ext);
  await audit({ id: user!.id, role: user!.role }, "admin.media.upload", "media", null, { key }, ip);
  return { url: `/api/v1/media/${key}` };
});
