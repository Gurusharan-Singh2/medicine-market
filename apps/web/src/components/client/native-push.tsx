"use client";
import { portalOfPath } from "@/lib/portals";
import { useEffect } from "react";
import { beep } from "./realtime";
import { useToast } from "./toast";

interface CapPushPlugin {
  checkPermissions: () => Promise<{ receive: string }>;
  requestPermissions: () => Promise<{ receive: string }>;
  register: () => Promise<void>;
  createChannel?: (opts: { id: string; name: string; description?: string; importance: number; visibility: number; sound?: string; vibration?: boolean }) => Promise<void>;
  addListener: (event: string, cb: (data: Record<string, unknown>) => void) => Promise<{ remove: () => void }>;
}

const TOKEN_KEY = "nw_fcm_token";
const SYNCED_KEY = "nw_fcm_token_synced";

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
    /* retry on next load / login */
  }
}

/** Registers native Android/iOS FCM push when running inside any Nearwell Capacitor app (Customer / Delivery / Vendor) and plays alert sound on foreground delivery. */
export function NativePushBridge() {
  const toast = useToast();

  useEffect(() => {
    const cap = (window as { Capacitor?: { isNativePlatform?: () => boolean; Plugins?: { PushNotifications?: CapPushPlugin } } }).Capacitor;
    const plugin = cap?.isNativePlatform?.() ? cap.Plugins?.PushNotifications : undefined;
    if (!plugin) return;

    const handles: Array<{ remove: () => void }> = [];
    let cancelled = false;

    const setup = async () => {
      try {
        await plugin.createChannel?.({
          id: "nearwell_alerts",
          name: "Order & Health Alerts",
          description: "Live order, prescription, delivery, and report updates",
          importance: 5, // IMPORTANCE_HIGH -> heads-up upper banner
          visibility: 1, // VISIBILITY_PUBLIC -> visible on lock screen
          sound: "default",
          vibration: true,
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
          const link = notif.data?.link;
          if (typeof link === "string" && link.startsWith("/") && !link.startsWith("//")) {
            window.location.href = link;
          }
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
      for (const h of handles) h.remove();
    };
  }, [toast]);

  return null;
}
