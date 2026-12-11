// PixelSpun service worker: offline shell + notifications. API and media are never cached.
const CACHE = "pixelspun-shell-v1";
const SHELL = ["/offline.html", "/icon.svg", "/icon-192.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/api/")) return;
  if (u.pathname.startsWith("/_next/static/")) {
    e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return res; })));
    return;
  }
  if (e.request.mode === "navigate") e.respondWith(fetch(e.request).catch(() => caches.match("/offline.html")));
});
self.addEventListener("push", (e) => {
  let d = { title: "PixelSpun", body: "", link: "/" };
  try { d = { ...d, ...e.data.json() }; } catch { /* plain */ }
  e.waitUntil(self.registration.showNotification(d.title, { body: d.body, icon: "/icon-192.png", data: { link: d.link } }));
});
self.addEventListener("notificationclick", (e) => { e.notification.close(); e.waitUntil(self.clients.openWindow(e.notification.data?.link || "/")); });
