import { APK_APPS, getAppsManifest, presignS3GetUrl, type ApkAppId } from "@medical/core";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

/** Redirects directly to a short-lived Backblaze B2 presigned download URL for the requested Android APK. */
export async function GET(_req: Request, ctx: { params: Promise<{ app: string }> }) {
  const { app } = await ctx.params;
  if (!(app in APK_APPS)) {
    return NextResponse.json({ error: { code: "not_found", message: "App not found" } }, { status: 404 });
  }
  const id = app as ApkAppId;
  const meta = APK_APPS[id];
  const manifest = await getAppsManifest();
  const entry = manifest[id];
  const key = entry?.key || meta.key;
  const filename = entry?.filename || meta.filename;
  const url = presignS3GetUrl(key, filename, 600);
  if (!url) {
    return NextResponse.json({ error: { code: "unavailable", message: "App storage is not configured" } }, { status: 503 });
  }
  return NextResponse.redirect(url, {
    status: 302,
    headers: { "Cache-Control": "no-store" },
  });
}
