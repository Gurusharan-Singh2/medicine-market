/* Service worker: caches only public static assets and an offline page.
   Never caches API responses, account pages, prescriptions, lab reports or any private file. */
const CACHE = "nearwell-static-v2";
/* Local runs reuse the same /_next/static file names after a code change, so caching them would show old CSS and JS. */
const LOCAL = ["localhost", "127.0.0.1", "[::1]"].includes(self.location.hostname);
const PRECACHE = ["/offline", "/icons/icon-192.png", "/manifest.webmanifest"];
const PRIVATE = [/^\/api\//, /^\/account/, /^\/checkout/, /^\/cart/, /^\/pay/, /^\/admin/, /^\/vendor/, /^\/delivery-partner/, /^\/lab-partner/, /^\/doctor$/, /^\/login/];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      const old = (await caches.keys()).filter((k) => k !== CACHE);
      await Promise.all(old.map((k) => caches.delete(k)));
      await self.clients.claim();
      // Local only: reload open tabs once, because they were drawn with files from the old cache.
      if (LOCAL && old.length) for (const c of await self.clients.matchAll({ type: "window" })) c.navigate(c.url).catch(() => {});
    })(),
  );
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (PRIVATE.some((r) => r.test(url.pathname))) return; // network only
  if (LOCAL && e.request.mode !== "navigate") return; // always fresh files on a local run
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); } return res; })));
    return;
  }
  if (e.request.mode === "navigate") e.respondWith(fetch(e.request).catch(() => caches.match("/offline")));
});
self.addEventListener("push", (e) => {
  const d = e.data ? e.data.json() : { title: "Update", body: "" };
  const urgent = /new order|delivery request|assigned|out for delivery/i.test(`${d.title ?? ""} ${d.body ?? ""}`);
  e.waitUntil(
    self.registration.showNotification(d.title, {
      body: d.body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      silent: false,
      vibrate: urgent ? [300, 120, 300, 120, 300] : [200, 100, 200],
      requireInteraction: urgent,
      ...(d.image ? { image: d.image } : {}),
      data: { link: d.link },
    }),
  );
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.link || "/", self.location.origin);
  if (url.origin !== self.location.origin) return;
  e.waitUntil(
    (async () => {
      const open = (await clients.matchAll({ type: "window", includeUncontrolled: true }))[0];
      if (!open) return clients.openWindow(url.href);
      await open.focus();
      return open.navigate(url.href).catch(() => clients.openWindow(url.href));
    })(),
  );
});
