"use client";
import { portalOfPath } from "@/lib/portals";
import { useEffect } from "react";
import { beep } from "./realtime";
import { useToast } from "./toast";

interface CapPushPlugin {
  checkPermissions: () => Promise<{ receive: string }>;
  requestPermissions: () => Promise<{ receive: string }>;
  register: () => Promise<void>;
  createChannel?: (opts: { id: string; name: string; description?: string; importance: number; visibility: number; sound?: string; vibration?: boolean; lights?: boolean }) => Promise<void>;
  addListener: (event: string, cb: (data: Record<string, unknown>) => void) => Promise<{ remove: () => void }>;
}

const TOKEN_KEY = "nw_fcm_token";
const SYNCED_KEY = "nw_fcm_token_synced";

function safeTargetLink(rawLink: unknown, appId: string | null): string {
  const path = typeof rawLink === "string" && rawLink.startsWith("/") && !rawLink.startsWith("//") ? rawLink : "";
  const portal = appId === "in.nearwell.vendor" ? "vendor" : appId === "in.nearwell.delivery" ? "delivery" : portalOfPath(window.location.pathname);

  if (portal === "vendor") {
    return path && path.startsWith("/vendor") && path !== "/vendor/login" ? path : "/vendor";
  }
  if (portal === "delivery") {
    return path && path.startsWith("/delivery-partner") && path !== "/delivery-partner/login" ? path : "/delivery-partner";
  }
  return path || "/account/notifications";
}

async function syncToken(token: string) {
  try {
    const portal = portalOfPath(window.location.pathname);
    const res = await fetch("/api/v1/push/device", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-portal": portal },
      body: JSON.stringify({ token, platform: "android" }),
      credentials: "same-origin",
    });
    if (res.ok) localStorage.setItem(SYNCED_KEY, `${portal}:${token}`);
  } catch {
    /* retry on next load / resume */
  }
}

/** Registers native Android/iOS FCM push for Customer / Delivery / Vendor apps, routes taps inside the right portal, and plays alert sound in foreground. */
export function NativePushBridge() {
  const toast = useToast();

  useEffect(() => {
    const cap = (window as {
      Capacitor?: {
        isNativePlatform?: () => boolean;
        Plugins?: {
          PushNotifications?: CapPushPlugin;
          App?: { getInfo?: () => Promise<{ id?: string }> };
        };
      };
    }).Capacitor;
    const plugin = cap?.isNativePlatform?.() ? cap.Plugins?.PushNotifications : undefined;
    if (!plugin) return;

    const handles: Array<{ remove: () => void }> = [];
    let cancelled = false;
    let appId: string | null = null;

    const onResume = () => {
      if (document.visibilityState !== "visible") return;
      const cached = localStorage.getItem(TOKEN_KEY);
      if (cached) void syncToken(cached);
    };
    document.addEventListener("visibilitychange", onResume);

    const setup = async () => {
      try {
        const info = await cap?.Plugins?.App?.getInfo?.().catch(() => null);
        appId = info?.id ?? null;

        // IMPORTANT: Do NOT pass `sound: "default"` to Capacitor Android — it looks for non-existent res/raw/default and mutes the channel!
        // MainActivity.java creates `nearwell_alerts_v3` with the custom bundled `res/raw/order_alert.ogg` bell on Delivery & Vendor APKs,
        // and omitting `sound` lets Customer APK use the real Android system default notification sound.
        await plugin.createChannel?.({
          id: "nearwell_alerts_v4",
          name: "Order Alerts",
          description: "Live order, pickup, delivery, and status updates with Nearwell sound",
          importance: 5, // IMPORTANCE_HIGH -> heads-up upper banner
          visibility: 1, // VISIBILITY_PUBLIC -> visible on lock screen
          sound: "order_alert",
          vibration: true,
          lights: true,
        });

        let perm = await plugin.checkPermissions();
        if (perm.receive === "prompt") perm = await plugin.requestPermissions();
        if (perm.receive !== "granted" || cancelled) return;

        const regHandle = await plugin.addListener("registration", (data) => {
          const token = typeof data.value === "string" ? data.value : "";
          if (!token) return;
          localStorage.setItem(TOKEN_KEY, token);
          void syncToken(token);
        });
        handles.push(regHandle);

        const recvHandle = await plugin.addListener("pushNotificationReceived", (data) => {
          const title = typeof data.title === "string" ? data.title : "Update";
          const body = typeof data.body === "string" ? data.body : "";
          beep();
          toast(body ? `${title}: ${body}` : title);
        });
        handles.push(recvHandle);

        const tapHandle = await plugin.addListener("pushNotificationActionPerformed", (data) => {
          const notif = (data.notification ?? {}) as { data?: { link?: string } };
          const target = safeTargetLink(notif.data?.link, appId);
          window.location.href = target;
        });
        handles.push(tapHandle);

        await plugin.register();

        const cached = localStorage.getItem(TOKEN_KEY);
        if (cached) {
          void syncToken(cached);
        }
      } catch {
        /* native plugin unavailable on older APK builds */
      }
    };

    void setup();
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onResume);
      for (const h of handles) h.remove();
    };
  }, [toast]);

  return null;
}
