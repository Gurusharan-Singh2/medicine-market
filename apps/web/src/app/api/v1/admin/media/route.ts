import { route } from "@/lib/api";
import { audit, badRequest, can, forbidden, saveFile, validateUpload } from "@medical/core";
import sharp from "sharp";

export const runtime = "nodejs";

/** Uploads a public storefront picture (banner, category, theme or article cover), auto-converting to WebP at the chosen quality. */
export const POST = route({ roles: ["admin", "support"] }, async ({ user, req, ip }) => {
  if (!can(user!.role, "coupons.manage") && !can(user!.role, "catalog.manage") && !can(user!.role, "cms.write")) throw forbidden();
  const fd = await req.formData();
  const file = fd.get("file");
  if (!(file instanceof File)) throw badRequest("Choose a picture");
  const rawQuality = Number(fd.get("quality") ?? 85);
  const quality = Number.isFinite(rawQuality) ? Math.min(100, Math.max(40, Math.round(rawQuality))) : 85;
  const buf = Buffer.from(await file.arrayBuffer());
  const v = validateUpload(buf, file.type);
  if (!v.ok) throw badRequest(v.error);
  if (v.ext === "pdf") throw badRequest("Only JPG, PNG or WEBP pictures are allowed");

  const webp = await sharp(buf)
    .rotate()
    .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
    .webp({ quality, effort: 5 })
    .toBuffer();
  const meta = await sharp(webp).metadata();
  const key = await saveFile("media", webp, "webp");
  await audit({ id: user!.id, role: user!.role }, "admin.media.upload", "media", null, { key, format: "webp", quality, originalSize: buf.length, size: webp.length }, ip);
  return {
    url: `/api/v1/media/${key}`,
    format: "webp",
    quality,
    originalSize: buf.length,
    size: webp.length,
    width: meta.width ?? 0,
    height: meta.height ?? 0,
  };
});
