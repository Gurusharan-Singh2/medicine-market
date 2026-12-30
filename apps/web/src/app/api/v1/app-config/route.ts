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
      minVersionCode: Number(app.minVersionCode ?? 0),
      latestVersionCode: Number(app.latestVersionCode ?? 0),
      updateUrl: app.updateUrl || "",
      updateMessage: app.updateMessage || "A new version is available with improvements and bug fixes.",
      delivery: {
        minVersionCode: Number(app.delivery?.minVersionCode ?? 0),
        latestVersionCode: Number(app.delivery?.latestVersionCode ?? 0),
        updateUrl: app.delivery?.updateUrl || "",
        updateMessage: app.delivery?.updateMessage || "A new version of Nearwell Delivery is available with improvements and bug fixes.",
      },
      vendor: {
        minVersionCode: Number(app.vendor?.minVersionCode ?? 0),
        latestVersionCode: Number(app.vendor?.latestVersionCode ?? 0),
        updateUrl: app.vendor?.updateUrl || "",
        updateMessage: app.vendor?.updateMessage || "A new version of Nearwell Vendor is available with improvements and bug fixes.",
      },
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
      },
    },
  );
}
