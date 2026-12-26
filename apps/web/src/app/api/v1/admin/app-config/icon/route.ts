import { route } from "@/lib/api";
import { audit, badRequest, saveFile, validateUpload } from "@medical/core";
import sharp from "sharp";

export const runtime = "nodejs";

/** Uploads a custom App/PWA icon (auto-resized to 512x512 & 192x192 PNG) or Splash logo (max 512x512 transparent PNG). */
export const POST = route({ roles: ["admin"], permission: "settings.manage" }, async ({ user, req, ip }) => {
  const fd = await req.formData();
  const file = fd.get("file");
  const kind = fd.get("kind") === "splash" ? "splash" : "icon";

  if (!(file instanceof File)) throw badRequest("Choose an image file (PNG, JPG, or WEBP)");
  const buf = Buffer.from(await file.arrayBuffer());
  const v = validateUpload(buf, file.type);
  if (!v.ok) throw badRequest(v.error);
  if (v.ext === "pdf") throw badRequest("Only PNG, JPG, or WEBP images are allowed");

  const meta = await sharp(buf).metadata();
  const originalW = meta.width ?? 0;
  const originalH = meta.height ?? 0;

  if (kind === "splash") {
    const out = await sharp(buf)
      .resize(512, 512, { fit: "inside", withoutEnlargement: false })
      .png({ compressionLevel: 9 })
      .toBuffer();
    const outMeta = await sharp(out).metadata();
    const key = await saveFile("media", out, "png");
    await audit({ id: user!.id, role: user!.role }, "admin.splash_logo.upload", "media", null, { key, size: out.length }, ip);
    return {
      url: `/api/v1/media/${key}`,
      w: outMeta.width ?? 512,
      h: outMeta.height ?? 512,
      size: out.length,
      originalW,
      originalH,
    };
  }

  // App / PWA launcher icon: always produce crisp 512x512 and 192x192 square PNGs
  const [png512, png192] = await Promise.all([
    sharp(buf).resize(512, 512, { fit: "cover", position: "center" }).png({ compressionLevel: 9 }).toBuffer(),
    sharp(buf).resize(192, 192, { fit: "cover", position: "center" }).png({ compressionLevel: 9 }).toBuffer(),
  ]);
  const [key512, key192] = await Promise.all([
    saveFile("media", png512, "png"),
    saveFile("media", png192, "png"),
  ]);
  await audit({ id: user!.id, role: user!.role }, "admin.app_icon.upload", "media", null, { key512, key192 }, ip);
  return {
    url: `/api/v1/media/${key512}`,
    url192: `/api/v1/media/${key192}`,
    w: 512,
    h: 512,
    size: png512.length,
    originalW,
    originalH,
  };
});
