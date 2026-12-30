"use client";
import { Button } from "@/components/ui";
import { Download } from "lucide-react";
import { useEffect, useState } from "react";

interface AppInfo {
  id?: string;
  version?: string;
  build?: string;
}

interface UpdatePrompt {
  appId: string;
  mode: "force" | "soft";
  installedCode: number;
  targetCode: number;
  url: string;
  message: string;
}

interface UpdateConfig {
  minVersionCode?: number;
  latestVersionCode?: number;
  updateUrl?: string;
  updateMessage?: string;
}

const KNOWN_APPS = new Set(["in.nearwell.app", "in.nearwell.delivery", "in.nearwell.vendor"]);

/** Shows a native force-update or soft-update prompt inside each Capacitor Android app using its own version config. */
export function AppUpdateGate() {
  const [prompt, setPrompt] = useState<UpdatePrompt | null>(null);

  useEffect(() => {
    const cap = (window as { Capacitor?: { isNativePlatform?: () => boolean; Plugins?: { App?: { getInfo: () => Promise<AppInfo> } } } }).Capacitor;
    const appPlugin = cap?.isNativePlatform?.() ? cap.Plugins?.App : undefined;
    if (!appPlugin) return;

    let cancelled = false;
    (async () => {
      try {
        const [info, res] = await Promise.all([
          appPlugin.getInfo(),
          fetch("/api/v1/app-config", { cache: "no-store" }),
        ]);
        if (!res.ok || cancelled) return;
        const appId = info.id ?? "in.nearwell.app";
        if (!KNOWN_APPS.has(appId)) return;

        const data = (await res.json()) as UpdateConfig & {
          delivery?: UpdateConfig;
          vendor?: UpdateConfig;
        };
        const cfg: UpdateConfig =
          appId === "in.nearwell.delivery"
            ? data.delivery ?? {}
            : appId === "in.nearwell.vendor"
              ? data.vendor ?? {}
              : data;

        const installedCode = Number(info.build ?? 0);
        if (!Number.isFinite(installedCode) || installedCode <= 0) return;

        const minCode = Number(cfg.minVersionCode ?? 0);
        const latestCode = Number(cfg.latestVersionCode ?? 0);
        const url = (cfg.updateUrl || "").trim();
        const fallbackLabel =
          appId === "in.nearwell.delivery"
            ? "Nearwell Delivery"
            : appId === "in.nearwell.vendor"
              ? "Nearwell Vendor"
              : "Nearwell";
        const message = (cfg.updateMessage || `A new version of ${fallbackLabel} is available with improvements and bug fixes.`).trim();

        if (minCode > 0 && installedCode < minCode) {
          setPrompt({ appId, mode: "force", installedCode, targetCode: minCode, url, message });
          return;
        }
        if (latestCode > 0 && installedCode < latestCode) {
          const dismissed = sessionStorage.getItem(`nw_soft_update_dismissed_${appId}_${latestCode}`);
          if (dismissed === "1") return;
          setPrompt({ appId, mode: "soft", installedCode, targetCode: latestCode, url, message });
        }
      } catch {
        /* stay usable if offline */
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  if (!prompt) return null;

  const isForce = prompt.mode === "force";

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-5 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="app-update-title"
    >
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-pop">
        <div className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand-700">
          <Download className="size-6" aria-hidden />
        </div>
        <h2 id="app-update-title" className="text-lg font-extrabold text-ink">
          {isForce ? "Update required" : "Update available"}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-ink-2">{prompt.message}</p>
        <p className="mt-1.5 text-[11px] text-ink-3">
          Installed build #{prompt.installedCode} · Latest #{prompt.targetCode}
        </p>

        <div className="mt-5 flex flex-col gap-2">
          {prompt.url ? (
            <a
              href={prompt.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-brand-600 px-4 text-sm font-bold text-white hover:bg-brand-700"
            >
              Update now
            </a>
          ) : (
            <p className="rounded-lg bg-bg-2 px-3 py-2 text-xs text-ink-3">
              Update link not configured yet in Admin → Settings.
            </p>
          )}
          {!isForce && (
            <Button
              type="button"
              variant="ghost"
              className="w-full"
              onClick={() => {
                sessionStorage.setItem(`nw_soft_update_dismissed_${prompt.appId}_${prompt.targetCode}`, "1");
                setPrompt(null);
              }}
            >
              Later
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
