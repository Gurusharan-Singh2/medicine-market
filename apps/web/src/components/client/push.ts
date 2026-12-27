"use client";
import { api } from "./fetcher";

export type PushState = "on" | "off" | "blocked" | "unsupported" | "ios";

const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

const current = async () => (await navigator.serviceWorker.getRegistration("/"))?.pushManager.getSubscription() ?? null;

/** Whether this browser gets notifications. iPhones allow them only for a site opened from the Home Screen. */
export async function pushState(): Promise<PushState> {
  if (!supported()) return /iPhone|iPad/.test(navigator.userAgent) ? "ios" : "unsupported";
  if (Notification.permission === "denied") return "blocked";
  return Notification.permission === "granted" && (await current()) ? "on" : "off";
}

const bytes = (base64url: string) => Uint8Array.from(atob(base64url.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** Asks for permission. Call it from a click: browsers ignore the question otherwise. */
export async function enablePush(publicKey: string): Promise<PushState> {
  if ((await Notification.requestPermission()) !== "granted") return pushState();
  await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  const reg = await navigator.serviceWorker.ready;
  const options = { userVisibleOnly: true, applicationServerKey: bytes(publicKey) };
  const sub = await reg.pushManager.subscribe(options).catch(async () => {
    // Subscribed before with an older key.
    await (await reg.pushManager.getSubscription())?.unsubscribe();
    return reg.pushManager.subscribe(options);
  });
  const { endpoint, keys } = sub.toJSON();
  await api("/api/v1/push", { body: { endpoint, p256dh: keys?.p256dh, auth: keys?.auth } });
  return "on";
}

/** Before logging out, so that the next person on this browser or device does not see the notifications. */
export async function disablePush() {
  try {
    const fcmToken = typeof localStorage !== "undefined" ? localStorage.getItem("nw_fcm_token") : null;
    if (fcmToken) {
      await api("/api/v1/push/device", { method: "DELETE", body: { token: fcmToken } }).catch(() => {});
      localStorage.removeItem("nw_fcm_token_synced");
    }
    const sub = supported() ? await current() : null;
    if (!sub) return;
    await api("/api/v1/push", { method: "DELETE", body: { endpoint: sub.endpoint } }).catch(() => {});
    await sub.unsubscribe();
  } catch {
    /* logging out must always work */
  }
}
