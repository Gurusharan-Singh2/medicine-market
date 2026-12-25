import { SITE_URL } from "@/lib/utils";
import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin", "/vendor", "/delivery-partner", "/lab-partner", "/doctor$", "/doctor/appointments", "/account", "/checkout", "/cart", "/pay", "/api", "/login", "/search"] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
