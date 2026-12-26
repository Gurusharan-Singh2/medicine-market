import "server-only";
import { can, getSetting, pickTheme, type StoreTheme } from "@medical/core";
import { cookies } from "next/headers";
import { cache } from "react";
import { currentUser } from "./api";

export const PREVIEW_COOKIE = "mh_theme_preview";

/** Picture overrides, read once per request however many cards need them. */
export const getImages = cache(() => getSetting("images"));

/** The theme for this visitor: an admin's preview if there is one, else the live theme. */
export const getActiveTheme = cache(async (): Promise<{ theme: StoreTheme | null; preview: boolean }> => {
  const [settings, service] = await Promise.all([getSetting("storefront"), getSetting("service")]);
  const wanted = (await cookies()).get(PREVIEW_COOKIE)?.value;
  if (wanted) {
    const theme = settings.themes.find((t) => t.id === wanted);
    const user = theme ? await currentUser("admin") : null;
    if (theme && user && can(user.role, "coupons.manage")) return { theme, preview: true };
  }
  return { theme: pickTheme(settings, new Date(), service.timeZone), preview: false };
});
