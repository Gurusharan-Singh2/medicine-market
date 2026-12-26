import { route } from "@/lib/api";
import { audit, badRequest, saveLottie } from "@medical/core";

export const runtime = "nodejs";

const MAX_LOTTIE_BYTES = 1536 * 1024; // 1.5 MB (matches Android app limit)

/** Uploads a public Lottie JSON splash animation to B2/S3 media storage and returns its URL. */
export const POST = route({ roles: ["admin"], permission: "settings.manage" }, async ({ user, req, ip }) => {
  const file = (await req.formData()).get("file");
  if (!(file instanceof File)) throw badRequest("Choose a Lottie .json file");
  if (file.size === 0) throw badRequest("Empty file");
  if (file.size > MAX_LOTTIE_BYTES) throw badRequest("Lottie file must be 1.5 MB or smaller");

  const buf = Buffer.from(await file.arrayBuffer());
  let parsed: unknown;
  try {
    parsed = JSON.parse(buf.toString("utf8"));
  } catch {
    throw badRequest("File is not valid JSON (download Lottie JSON, not .lottie)");
  }
  const obj = parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  if (!obj || !Array.isArray(obj.layers) || typeof obj.w !== "number" || typeof obj.h !== "number") {
    throw badRequest("JSON does not look like a valid Lottie animation (missing w, h, or layers)");
  }

  const key = await saveLottie(buf);
  await audit({ id: user!.id, role: user!.role }, "admin.lottie.upload", "media", null, { key, size: buf.length }, ip);
  return { url: `/api/v1/media/${key}`, size: buf.length, w: obj.w, h: obj.h };
});
