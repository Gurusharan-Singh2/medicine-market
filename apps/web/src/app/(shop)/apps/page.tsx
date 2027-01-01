import { Card } from "@/components/ui";
import { BRAND } from "@/lib/utils";
import { APK_APPS, getAppsManifest, type ApkAppId } from "@medical/core";
import { Bike, Download, HeartPulse, ShieldCheck, Smartphone, Store } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: `Download Android Apps`,
  description: `Download the official ${BRAND} Customer, Delivery Partner, and Pharmacy Vendor Android APK apps.`,
};

export const dynamic = "force-dynamic";

const ORDER: { id: ApkAppId; icon: typeof HeartPulse }[] = [
  { id: "customer", icon: HeartPulse },
  { id: "delivery", icon: Bike },
  { id: "vendor", icon: Store },
];

function fmtBytes(bytes?: number) {
  if (!bytes || !Number.isFinite(bytes)) return null;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function fmtUpdated(iso?: string) {
  if (!iso) return null;
  try {
    return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
  } catch {
    return null;
  }
}

export default async function AppsDownloadPage() {
  const manifest = await getAppsManifest();

  return (
    <div className="mx-auto max-w-5xl space-y-6 py-4 md:py-8">
      <div className="rounded-3xl bg-gradient-to-br from-[#075450] via-[#0f766e] to-[#1f9d5c] p-6 text-white shadow-sm md:p-10">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur">
          <Smartphone className="size-3.5" aria-hidden /> Official Android APK Downloads
        </div>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight md:text-4xl">
          Download {BRAND} Apps
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-white/90 md:text-base">
          Direct, signed Android builds hosted securely while we publish on Google Play. All three apps install side-by-side on the same phone with live push notifications and sound alerts.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {ORDER.map(({ id, icon: Icon }) => {
          const app = APK_APPS[id];
          const entry = manifest[id];
          const version = entry?.versionName ?? app.defaultVersionName;
          const code = entry?.versionCode ?? app.defaultVersionCode;
          const size = fmtBytes(entry?.sizeBytes);
          const updated = fmtUpdated(entry?.updatedAt);
          return (
            <Card key={id} className="flex h-full flex-col justify-between gap-4 rounded-2xl p-5 shadow-sm">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <span
                    className="grid size-12 shrink-0 place-items-center rounded-2xl text-white shadow-sm"
                    style={{ backgroundColor: app.color }}
                  >
                    <Icon className="size-6" aria-hidden />
                  </span>
                  <span className="rounded-full bg-bg-2 px-2.5 py-1 text-[11px] font-bold text-ink-2">
                    v{version} · #{code}
                  </span>
                </div>
                <div>
                  <h2 className="text-lg font-extrabold text-ink">{app.name}</h2>
                  <p className="text-xs font-semibold text-brand-700">{app.role}</p>
                  <p className="mt-2 text-sm leading-relaxed text-ink-2">{app.description}</p>
                </div>
              </div>

              <div className="space-y-3 pt-2">
                <div className="space-y-1 rounded-xl bg-bg-2/70 p-3 text-[11px] text-ink-3">
                  <div className="flex justify-between gap-2">
                    <span>Package</span>
                    <code className="font-mono font-semibold text-ink-2">{app.packageId}</code>
                  </div>
                  {size && (
                    <div className="flex justify-between gap-2">
                      <span>Size</span>
                      <span className="font-semibold text-ink-2">{size}</span>
                    </div>
                  )}
                  {updated && (
                    <div className="flex justify-between gap-2">
                      <span>Updated</span>
                      <span className="font-semibold text-ink-2">{updated}</span>
                    </div>
                  )}
                </div>

                <a
                  href={`/api/v1/apps/download/${id}`}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-white transition hover:opacity-95"
                  style={{ backgroundColor: app.color }}
                >
                  <Download className="size-4" aria-hidden />
                  Download {app.filename}
                </a>
              </div>
            </Card>
          );
        })}
      </div>

      <Card className="space-y-3 rounded-2xl p-5 md:p-6">
        <h2 className="flex items-center gap-2 text-base font-extrabold text-ink">
          <ShieldCheck className="size-5 text-brand-600" aria-hidden />
          How to install on Android
        </h2>
        <ol className="grid gap-3 text-sm text-ink-2 md:grid-cols-3">
          <li className="rounded-xl bg-bg-2/60 p-3.5">
            <b className="mb-1 block text-ink">1. Download the APK</b>
            Tap the download button for the app you need (Customer, Delivery Partner, or Pharmacy Vendor).
          </li>
          <li className="rounded-xl bg-bg-2/60 p-3.5">
            <b className="mb-1 block text-ink">2. Allow install</b>
            Open the downloaded file. If prompted, allow <i>Install unknown apps</i> for your browser.
          </li>
          <li className="rounded-xl bg-bg-2/60 p-3.5">
            <b className="mb-1 block text-ink">3. Allow notifications</b>
            Open the app and tap <b>Allow</b> for notifications so order alerts ring immediately with sound.
          </li>
        </ol>
        <p className="text-xs text-ink-3">
          All APKs are officially signed and served directly from secure cloud storage. Google Play Store listings coming soon.
        </p>
      </Card>
    </div>
  );
}
