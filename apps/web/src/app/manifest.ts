import { BRAND } from "@/lib/utils";
import { getSetting } from "@medical/core";
import type { MetadataRoute } from "next";

export const dynamic = "force-dynamic";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const app = await getSetting("app").catch(() => null);
  const icon512 = app?.appIconUrl || "/icons/icon-512.png";
  const icon192 = app?.appIcon192Url || app?.appIconUrl || "/icons/icon-192.png";
  const theme = app?.splashBg || "#1f9d5c";

  return {
    name: `${BRAND} — Medicines, Lab Tests & Doctors`,
    short_name: BRAND,
    description: "Medicines from licensed pharmacies near you, lab tests at home and nearby doctors.",
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: theme,
    categories: ["health", "medical", "shopping"],
    icons: [
      { src: icon192, sizes: "192x192", type: "image/png" },
      { src: icon512, sizes: "512x512", type: "image/png" },
      { src: app?.appIconUrl || "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Upload prescription", url: "/prescriptions/upload" },
      { name: "Lab tests", url: "/lab-tests" },
      { name: "My orders", url: "/account/orders" },
    ],
  };
}
