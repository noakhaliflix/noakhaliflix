/* Noakhaliflix service worker v241 — silent auto-update, app shell only.
   Streams, YouTube, radio and APIs are never cached. */
var VERSION = 241;
var CACHE = 'noakhaliflix-v241';
var SHELL = ['/index.html', '/manifest.webmanifest', '/logo.png',
             '/icon-192.png', '/icon-512.png', '/icon-maskable-512.png',
             '/developer.webp', '/app-v241.js', '/app-v241.css'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(SHELL.map(function (u) {
      /* cache:'reload' bypasses the HTTP cache so a new deploy's
         shell is never mixed with stale files. */
      return fetch(u, {cache: 'reload'}).then(function (res) {
        if (res && res.ok) return c.put(u, res);
      }).catch(function () {});
    }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.map(function (k) {
      return k === CACHE ? null : caches.delete(k);
    }));
  }).then(function () { return self.clients.claim(); })
    .then(function () { return self.clients.matchAll({type: 'window'}); })
    .then(function (clients) {
      clients.forEach(function (cl) {
        cl.postMessage({type: 'NF_SW_UPDATED', version: VERSION});
      });
    }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // streams/APIs: network only
  if (/\.(m3u8|ts|mp3|aac|mp4)$/i.test(url.pathname)) return;
  if (url.pathname === '/version.json') {
    /* version check: always fresh from the network, never cached */
    e.respondWith(fetch(req, {cache: 'no-store'}).catch(function () {
      return new Response(JSON.stringify({app: 'Noakhaliflix', version: VERSION}),
        {headers: {'Content-Type': 'application/json'}});
    }));
    return;
  }
  if (req.mode === 'navigate') {
    /* network-first so new versions arrive silently; cached shell offline */
    e.respondWith(fetch(req, {cache: 'no-cache'}).then(function (res) {
      /* v169: only the homepage may become the cached app shell;
         subpages (live-tv, dmca, 404...) must never overwrite it. */
      if (res.ok && (url.pathname === '/' || url.pathname === '/index.html')) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put('/index.html', copy); });
      }
      /* NF_V187: Tottho Bhandar runtime-cached on visit (never
         precached: ~877KB); offline /noakhali serves itself. */
      if (res.ok && (url.pathname === '/noakhali' || url.pathname === '/noakhali.html')) {
        var copy2 = res.clone();
        caches.open(CACHE).then(function (c) { c.put('/noakhali', copy2); });
      }
      return res;
    }).catch(function () {
      if (url.pathname === '/noakhali' || url.pathname === '/noakhali.html') {
        return caches.match('/noakhali').then(function (r) {
          return r || caches.match('/index.html');
        });
      }
      return caches.match('/index.html').then(function (r) {
        return r || caches.match('/');
      });
    }));
    return;
  }
  /* NF_V189: data/APK network-first so new channels/app are never stale */
  if (/\.(apk|json)$/.test(url.pathname)) {
    e.respondWith(fetch(req).then(function (res) {
      if (res && res.ok) { var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
      return res;
    }).catch(function () { return caches.match(req); }));
    return;
  }
  /* same-origin static: cache-first, refresh in background */
  e.respondWith(caches.match(req).then(function (hit) {
    var net = fetch(req).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
      }
      return res;
    }).catch(function () { return hit; });
    return hit || net;
  }));
});
self.addEventListener('message', function (e) {
  if (e.data === 'skipWaiting') self.skipWaiting();
  if (e.data && e.data.type === 'NF_GET_VERSION' && e.ports && e.ports[0])
    e.ports[0].postMessage({type: 'NF_SW_VERSION', version: VERSION});
});
