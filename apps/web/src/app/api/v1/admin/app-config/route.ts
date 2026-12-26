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

const schema = z.object({
  iconPreset: z.enum(APP_ICON_PRESET_IDS),
  appIconUrl: optUrl,
  appIcon192Url: optUrl,
  splashBg: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  splashLogoUrl: optUrl,
  splashLottieUrl: optUrl,
  splashTagline: z.string().max(120),
});

export const GET = route({ roles: ["admin"], permission: "settings.manage" }, async () => {
  return getSetting("app");
});

export const PUT = route({ roles: ["admin"], permission: "settings.manage", body: schema }, async ({ body }) => {
  await setSetting("app", body);
  return { ok: true, app: body };
});
