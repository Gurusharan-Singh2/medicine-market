"use client";
import { useEffect, type ReactNode } from "react";
import { AppUpdateGate } from "./app-update-gate";
import { CartProvider } from "./cart-context";
import { NativePushBridge } from "./native-push";
import { ToastProvider } from "./toast";

function useServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
  }, []);
}

function NetworkBanner() {
  useEffect(() => {
    const el = document.getElementById("offline-banner");
    const set = () => el && (el.style.display = navigator.onLine ? "none" : "block");
    set();
    window.addEventListener("online", set);
    window.addEventListener("offline", set);
    return () => {
      window.removeEventListener("online", set);
      window.removeEventListener("offline", set);
    };
  }, []);
  return (
    <div id="offline-banner" style={{ display: "none" }} className="fixed inset-x-0 top-0 z-[80] bg-ink py-1.5 text-center text-xs font-medium text-white">
      You are offline. Some features may not work until you reconnect.
    </div>
  );
}

function useNativeSafeArea() {
  useEffect(() => {
    const cap = (window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
    if (cap?.isNativePlatform?.()) {
      document.documentElement.dataset.native = "1";
    }
  }, []);
}

export function Providers({ children, cart = true, toastTop }: { children: ReactNode; cart?: boolean; toastTop?: boolean }) {
  useServiceWorker();
  useNativeSafeArea();
  return (
    <ToastProvider top={toastTop}>
      <AppUpdateGate />
      <NativePushBridge />
      <NetworkBanner />
      {cart ? <CartProvider>{children}</CartProvider> : children}
    </ToastProvider>
  );
}
