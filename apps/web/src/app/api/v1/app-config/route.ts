import { getSetting } from "@medical/core";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

/** Public config consumed by the Capacitor Android app for animated splash branding & launcher icon preset. */
export async function GET() {
  const [brand, images, app] = await Promise.all([
    getSetting("brand"),
    getSetting("images"),
    getSetting("app"),
  ]);
  return NextResponse.json(
    {
      brandName: brand.name,
      iconPreset: app.iconPreset,
      appIconUrl: app.appIconUrl || "",
      splashBg: app.splashBg || "#1f9d5c",
      splashLogoUrl: app.splashLogoUrl || images["app:splash"] || images["brand:logo"] || "",
      splashLottieUrl: app.splashLottieUrl || "",
      splashTagline: app.splashTagline || brand.tagline || "",
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=120, stale-while-revalidate=600",
      },
    },
  );
}
