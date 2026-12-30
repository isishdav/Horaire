const CACHE_NAME = "examia-static-v1";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.add("/"))
  );

  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );

  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Never cache Supabase or other external requests.
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    url.hostname.endsWith(".supabase.co") ||
    url.pathname.startsWith("/auth/") ||
    url.pathname.startsWith("/rest/")
  ) {
    return;
  }

  // Navigation: try network first, then use cached app page.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) =>
              cache.put("/", copy)
            );
          }

          return response;
        })
        .catch(async () => {
          return (await caches.match("/")) ||
            new Response("Examia is offline. Please reconnect.", {
              status: 503,
              headers: { "Content-Type": "text/plain" }
            });
        })
    );

    return;
  }

  // Cache static assets only.
  const isStaticAsset = /\.(js|css|svg|png|jpg|jpeg|webp|woff2?)$/i
    .test(url.pathname);

  if (isStaticAsset) {
    event.respondWith(
      caches.match(request).then(async (cached) => {
        if (cached) return cached;

        const response = await fetch(request);

        if (response.ok) {
          const copy = response.clone();
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, copy);
        }

        return response;
      })
    );
  }
});
