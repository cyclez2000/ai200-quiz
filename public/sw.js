const CACHE_NAME = "ai200-quiz-offline-v2";

function getBasePath() {
  const scopePath = new URL(self.registration.scope).pathname;
  return scopePath.endsWith("/") ? scopePath : `${scopePath}/`;
}

self.addEventListener("install", (event) => {
  const base = getBasePath();
  const coreUrls = [
    base,
    `${base}index.html`,
    `${base}favicon.svg`,
    `${base}manifest.webmanifest`,
    `${base}data/quiz-data.json`,
  ];
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(coreUrls)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const base = getBasePath();
  if (!url.pathname.startsWith(base)) return;

  const relPath = url.pathname.slice(base.length);

  // Immutable hashed assets and exam images: cache-first
  if (relPath.startsWith("assets/") || relPath.startsWith("images/q/")) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      })
    );
    return;
  }

  // App shell & quiz data: stale-while-revalidate with offline fallback
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const hit = await cache.match(req);
      const netPromise = fetch(req)
        .then((res) => {
          if (res.ok) cache.put(req, res.clone());
          return res;
        })
        .catch(() => null);

      if (hit) {
        event.waitUntil(netPromise);
        return hit;
      }
      const net = await netPromise;
      if (net) return net;
      if (req.mode === "navigate") {
        const fallback = await cache.match(`${base}index.html`);
        if (fallback) return fallback;
      }
      return new Response("Offline", { status: 503 });
    })
  );
});
