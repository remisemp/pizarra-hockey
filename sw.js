// Service worker de RinkLab: la aplicación funciona sin conexión.
// Estrategia: precarga del shell + "stale-while-revalidate" para recursos del mismo origen.
// Las peticiones a Supabase (otro origen) no se interceptan nunca.
const CACHE = "rinklab-shell-v2";
const SHELL = [
  "./", "./index.html", "./styles.css", "./app.js", "./cloud.js", "./cloud-config.js",
  "./manifest.webmanifest", "./assets/pista-hcc.png",
  "./assets/icons/icon-192.png", "./assets/icons/icon-512.png", "./assets/icons/apple-touch-icon.png"
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith("rinklab-") && key !== CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request, { ignoreSearch: request.mode === "navigate" });
    const network = fetch(request).then(response => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    }).catch(() => null);
    if (cached) { event.waitUntil(network); return cached; }
    const response = await network;
    if (response) return response;
    if (request.mode === "navigate") return (await cache.match("./index.html")) || Response.error();
    return Response.error();
  })());
});
