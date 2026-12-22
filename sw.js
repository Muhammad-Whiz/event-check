/* EVENT CHECK service worker v2 — full offline for the deployed app.
 * - Precaches the app shell + PWA assets on install
 * - stale-while-revalidate for everything else (instant, always fresh next visit)
 * - offline navigations fall back to the cached index.html */
var CACHE = "eventcheck-v2";
var PRECACHE = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./apple-touch-icon.png"
];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE)
      .then(function (cache) {
        return Promise.all(PRECACHE.map(function (url) {
          return cache.add(new Request(url, { cache: "reload" })).catch(function () { /* ignore individual failures */ });
        }));
      })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  if (e.request.mode === "navigate") {
    // Pages: network-first with cache fallbacks (so deploys arrive quickly,
    // but a dead connection still boots the app from cache).
    e.respondWith(
      fetch(e.request)
        .then(function (res) {
          if (res && res.ok) {
            caches.open(CACHE).then(function (c) { c.put("./index.html", res.clone()); c.put("./", res.clone()); });
          }
          return res;
        })
        .catch(function () {
          return caches.open(CACHE).then(function (c) {
            return c.match("./index.html").then(function (hit) { return hit || c.match("./") || Response.error(); });
          });
        })
    );
    return;
  }
  e.respondWith(
    caches.open(CACHE).then(function (cache) {
      return cache.match(e.request).then(function (hit) {
        var net = fetch(e.request)
          .then(function (res) {
            if (res && res.ok && res.url && res.url.indexOf("http") === 0) cache.put(e.request, res.clone());
            return res;
          })
          .catch(function () { return null; });
        if (hit) { net.catch(function () {}); return hit; }
        return net.then(function (res) { return res || Response.error(); });
      });
    })
  );
});
