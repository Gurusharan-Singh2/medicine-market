"use client";
import { useEffect, type ReactNode } from "react";
import { CartProvider } from "./cart-context";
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

export function Providers({ children, cart = true }: { children: ReactNode; cart?: boolean }) {
  useServiceWorker();
  return (
    <ToastProvider>
      <NetworkBanner />
      {cart ? <CartProvider>{children}</CartProvider> : children}
    </ToastProvider>
  );
}
