import { BRAND } from "@/lib/utils";
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${BRAND} — Medicines, Lab Tests & Doctors`,
    short_name: BRAND,
    description: "Medicines from licensed pharmacies near you, lab tests at home and nearby doctors.",
    start_url: "/?source=pwa",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#1f9d5c",
    categories: ["health", "medical", "shopping"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Upload prescription", url: "/prescriptions/upload" },
      { name: "Lab tests", url: "/lab-tests" },
      { name: "My orders", url: "/account/orders" },
    ],
  };
}
