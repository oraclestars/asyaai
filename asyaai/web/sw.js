/* ASYAAI — service worker (app shell cache) */
const CACHE = 'asyaai-v20261207230000';
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/css/app.css',
  './assets/js/util.js',
  './assets/js/data.js',
  './assets/js/store.js',
  './assets/js/api.js',
  './assets/js/mascot.js',
  './assets/js/account.js',
  './assets/js/owner.js',
  './assets/js/image.js',
  './assets/js/chat.js',
  './assets/js/app.js',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(SHELL.map(function (url) {
      const request = new Request(url, { cache: 'reload' });
      return fetch(request).then(function (response) {
        if (!response.ok) throw new Error('Failed to cache app shell asset: ' + url);
        return c.put(request, response);
      });
    }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // never cache API / external

  e.respondWith(
    caches.match(req).then(function (hit) {
      const network = fetch(req).then(function (res) {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () { return hit || caches.match('./index.html'); });
      return hit || network;
    })
  );
});
