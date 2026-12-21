/* Carnet UE : copie hors connexion (service worker).
   Avec Internet : la version en ligne est chargée et la copie est mise à jour.
   Sans Internet : la dernière copie enregistrée sur l'appareil est utilisée. */
const CACHE = "carnet-hors-connexion:" + self.registration.scope;
const ATTENTE_MAX = 5000; // au-delà de 5 s sans réponse du réseau, on prend la copie

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(["./", "./index.html"].map(u => c.add(u).catch(() => null)))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => { e.waitUntil(self.clients.claim()); });

function depuisLeReseau(req){
  return new Promise((ok, ko) => {
    const t = setTimeout(() => ko(new Error("délai")), ATTENTE_MAX);
    const memeSite = new URL(req.url).origin === self.location.origin;
    // même site : on redemande toujours au serveur s'il y a une nouvelle version (pas de cache du navigateur)
    (memeSite ? fetch(req.url, {cache: "no-cache", credentials: "same-origin"}) : fetch(req)).then(r => { clearTimeout(t); ok(r); }, err => { clearTimeout(t); ko(err); });
  });
}
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || !/^https?:/.test(req.url)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const r = await depuisLeReseau(req);
      if (r && (r.ok || r.type === "opaque")) cache.put(req, r.clone()).catch(() => null);
      return r;
    } catch (err) {
      const copie = await cache.match(req, {ignoreSearch: true});
      if (copie) return copie;
      if (req.mode === "navigate") { const page = (await cache.match("./")) || (await cache.match("./index.html")); if (page) return page; }
      return Response.error();
    }
  })());
});
