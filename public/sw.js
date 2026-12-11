// Minimal service worker. It exists so the app installs cleanly and shows a friendly page when offline.
// It deliberately does NOT cache pages, API responses or receipt images (they are private and must be fresh).
// Receipts captured offline are queued by the page itself (IndexedDB, src/lib/upload-queue.ts), not here;
// other saves made offline simply tell you to try again.
const VERSION = "rt-shell-v3";
const OFFLINE_URL = "/offline.html";
const PRECACHE = [OFFLINE_URL, "/icons/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Page loads: always go to the network; only if that fails show the offline page.
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match(OFFLINE_URL)));
    return;
  }
  // Versioned build assets never change, so they are safe to keep for speed.
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.open(VERSION).then((cache) =>
        cache.match(req).then((hit) => hit || fetch(req).then((res) => { if (res.ok) cache.put(req, res.clone()); return res; })),
      ),
    );
  }
  // Everything else (API, receipt images, exports) goes straight to the network, uncached.
});
