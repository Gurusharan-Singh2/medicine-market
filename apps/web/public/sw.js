/* Service worker: caches only public static assets and an offline page.
   Never caches API responses, account pages, prescriptions, lab reports or any private file. */
const CACHE = "nearwell-static-v1";
const PRECACHE = ["/offline", "/icons/icon-192.png", "/manifest.webmanifest"];
const PRIVATE = [/^\/api\//, /^\/account/, /^\/checkout/, /^\/cart/, /^\/pay/, /^\/admin/, /^\/vendor/, /^\/delivery-partner/, /^\/lab-partner/, /^\/doctor$/, /^\/login/];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (PRIVATE.some((r) => r.test(url.pathname))) return; // network only
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return res; })));
    return;
  }
  if (e.request.mode === "navigate") e.respondWith(fetch(e.request).catch(() => caches.match("/offline")));
});
self.addEventListener("push", (e) => {
  const d = e.data ? e.data.json() : { title: "Update", body: "" };
  e.waitUntil(self.registration.showNotification(d.title, { body: d.body, icon: "/icons/icon-192.png", data: { link: d.link } }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(clients.openWindow(e.notification.data?.link || "/"));
});
