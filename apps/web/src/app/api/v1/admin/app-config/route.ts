import { route } from "@/lib/api";
import { APP_ICON_PRESET_IDS, getSetting, setSetting } from "@medical/core";
import { z } from "zod";

export const runtime = "nodejs";

const optUrl = z
  .string()
  .max(500)
  .optional()
  .default("")
  .refine((v) => !v || v.startsWith("/") || /^https?:\/\//i.test(v), "Must be a valid URL or path");

const updateSchema = z.object({
  minVersionCode: z.coerce.number().int().min(0).max(999999).optional().default(0),
  latestVersionCode: z.coerce.number().int().min(0).max(999999).optional().default(0),
  updateUrl: optUrl,
  updateMessage: z.string().max(300).optional().default(""),
});

const schema = z.object({
  iconPreset: z.enum(APP_ICON_PRESET_IDS),
  appIconUrl: optUrl,
  appIcon192Url: optUrl,
  splashBg: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  splashLogoUrl: optUrl,
  splashLottieUrl: optUrl,
  splashTagline: z.string().max(120),
  minVersionCode: z.coerce.number().int().min(0).max(999999).optional().default(0),
  latestVersionCode: z.coerce.number().int().min(0).max(999999).optional().default(0),
  updateUrl: optUrl,
  updateMessage: z.string().max(300).optional().default(""),
  delivery: updateSchema.optional(),
  vendor: updateSchema.optional(),
});

export const GET = route({ roles: ["admin"], permission: "settings.manage" }, async () => {
  return getSetting("app");
});

export const PUT = route({ roles: ["admin"], permission: "settings.manage", body: schema }, async ({ body }) => {
  await setSetting("app", body);
  return { ok: true, app: body };
});
