import path from "node:path";
import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), geolocation=(self), microphone=()" },
];

const privatePrefixes = ["/admin", "/vendor", "/delivery-partner", "/lab-partner", "/doctor/:path*", "/account", "/checkout", "/cart", "/pay", "/api"];

const nextConfig: NextConfig = {
  output: "standalone",
  transpilePackages: ["@medical/core", "@medical/database", "@medical/validation"],
  serverExternalPackages: ["mysql2", "ioredis", "bullmq", "sharp", "pino", "web-push", "nodemailer", "mongodb"],
  poweredByHeader: false,
  images: { unoptimized: true },
  turbopack: {
    root: path.resolve(process.cwd(), "../.."),
    rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      ...privatePrefixes.map((p) => ({ source: p.endsWith("*") ? p : `${p}/:path*`, headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] })),
      ...privatePrefixes.filter((p) => !p.includes(":")).map((p) => ({ source: p, headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] })),
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }, { key: "Service-Worker-Allowed", value: "/" }] },
    ];
  },
};

export default nextConfig;
