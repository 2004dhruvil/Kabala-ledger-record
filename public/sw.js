self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  // Pass through network requests; keeps PWA installable without serving stale financial data
  if (event.request.method !== "GET") return;
  event.respondWith(fetch(event.request));
});

