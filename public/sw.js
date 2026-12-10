/* Service worker – inštalácia ako aplikácia (PWA) a základný offline režim.
   - stránka a statické súbory: najprv sieť, pri výpadku posledná uložená verzia
   - dáta zo Supabase sa tu necachujú (offline ich drží aplikácia v localStorage) */
const CACHE = "rezervacia-aut-v1";

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.allSettled(["./", "./manifest.webmanifest", "./icons/icon-192.png", "./logo/kros-symbol-biele.svg", "./logo/kros-horizontalne-biele.svg"].map((u) => c.add(u))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(async () => (await caches.match(req)) || (req.mode === "navigate" ? caches.match("./") : Response.error())),
  );
});
