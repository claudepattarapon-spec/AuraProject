/* Aura PWA service worker.
 * Bump CACHE_VERSION whenever the app shell changes so clients receive the
 * new build instead of an old cached index.
 */
const CACHE_VERSION = "aura-2026-12-18-17";
// ทำงานได้ทั้งที่ราก (/) และใต้โฟลเดอร์ (เช่น /AuraProject/ บน GitHub Pages)
const BASE = new URL(self.registration.scope).pathname;
const CACHE_NAME = `aura-static-${CACHE_VERSION}`;
const SHELL_ASSETS = [
  BASE,
  BASE + "index.html",
  BASE + "manifest.json",
  BASE + "aura-logo.png",
  BASE + "icons/icon-192.png",
  BASE + "icons/icon-512.png",
  BASE + "icons/icon-maskable-512.png",
  BASE + "icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await Promise.allSettled(
        SHELL_ASSETS.map((url) =>
          cache.add(new Request(url, { cache: "reload" })),
        ),
      );

      // Cache the hashed Vite bundles referenced by the current index too,
      // so the app can open offline after the first successful visit.
      try {
        const response = await fetch(BASE + "index.html", { cache: "reload" });
        if (response.ok) {
          await cache.put(BASE + "index.html", response.clone());
          const html = await response.text();
          const assets = Array.from(
            html.matchAll(/(?:src|href)="([^"]*\/assets\/[^"]+)"/g),
            (match) => match[1],
          );
          await Promise.allSettled(
            assets.map((url) =>
              cache.add(new Request(url, { cache: "reload" })),
            ),
          );
        }
      } catch {
        /* offline install: keep the shell that was cached successfully */
      }

      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("aura-static-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === BASE + "sw.js") return;

  // Navigations use the network first so a new publish is picked up online,
  // then fall back to the cached app shell when offline.
  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          if (response.ok) {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(BASE + "index.html", response.clone());
          }
          return response;
        } catch {
          return (
            (await caches.match(BASE + "index.html")) ||
            (await caches.match(BASE)) ||
            new Response("Aura is offline", {
              status: 503,
              headers: { "Content-Type": "text/plain; charset=utf-17" },
            })
          );
        }
      })(),
    );
    return;
  }

  // Static assets: serve the cached copy immediately and refresh it in the
  // background when the network is available.
  event.respondWith(
    (async () => {
      const cached = await caches.match(request);
      const network = fetch(request)
        .then(async (response) => {
          if (response.ok) {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(request, response.clone());
          }
          return response;
        })
        .catch(() => null);

      if (cached) return cached;
      return (
        (await network) ||
        new Response("", { status: 504, statusText: "Offline" })
      );
    })(),
  );
});
