/* Service worker — caches ONLY the app shell (index.html, css/, js/,
   content/ handbook & lists). Owner Tool files (owner.html, js/owner.js)
   are never cached. Bank files (bank/manifest.json and bank/*.json) are
   NEVER cached: they are always fetched from the network with
   cache: 'no-store', so an updated bank is never hidden behind a stale
   cache. All paths are relative, so the app works under a GitHub Pages
   sub-path. No external requests are made. */
'use strict';

// Bump VERSION on every release: a new CACHE_NAME makes old cached
// shell files get deleted on activate, so phones get the new code.
var VERSION = '4';
var CACHE_NAME = 'nclex-practice-' + VERSION;
var APP_SHELL = [
  './',
  './index.html',
  './css/app.css',
  './css/layout.css',
  './js/app.js',
  './js/crypto.js',
  './js/data-loader.js',
  './js/ngn.js',
  './js/layout.js',
  './js/modules/common.js',
  './js/modules/handbook.js',
  './js/modules/topics.js',
  './js/modules/materials.js',
  './js/modules/videos.js',
  './js/modules/review.js',
  './js/modules/ngn.js',
  './js/modules/dashboard.js',
  './js/modules/search.js',
  './content/search-index.json',
  './content/handbook/index.json',
  './content/topics.json',
  './content/materials/index.json',
  './content/videos/index.json',
  './content/handbook/abcde.html',
  './content/handbook/adpie.html'
];

function isBankRequest(url) {
  // bank/manifest.json and any bank/*.json file.
  return url.pathname.indexOf('/bank/') !== -1 && url.pathname.slice(-5) === '.json';
}

function isContentRequest(url) {
  // Learning content (handbook articles, topic/material/video lists,
  // search index) — static local files under content/. New content
  // files are covered automatically, no sw.js edit needed.
  return url.pathname.indexOf('/content/') !== -1 &&
    (url.pathname.slice(-5) === '.json' || url.pathname.slice(-5) === '.html');
}

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function (cache) { return cache.addAll(APP_SHELL); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key !== CACHE_NAME) return caches.delete(key);
        return Promise.resolve();
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  if (event.request.method !== 'GET') return;
  var url = new URL(event.request.url);
  // Same origin only; anything else goes straight to the network.
  if (url.origin !== self.location.origin) return;

  if (isBankRequest(url)) {
    // Never serve from cache, never store in cache.
    event.respondWith(fetch(event.request, { cache: 'no-store' }));
    return;
  }

  var isShell = APP_SHELL.some(function (path) {
    return url.pathname === new URL(path, self.location.href).pathname;
  }) || isContentRequest(url);
  if (!isShell) return; // e.g. owner.html, manifest, icons: network only.

  // NETWORK-FIRST: always try the network first, so phones run the
  // newest code when online. On success, update the cache copy and
  // return the network response. Only if the network fails, fall back
  // to the cached copy.
  event.respondWith(
    fetch(event.request, { cache: 'no-store' }).then(function (response) {
      if (response && response.ok) {
        var copy = response.clone();
        caches.open(CACHE_NAME).then(function (cache) {
          cache.put(event.request, copy);
        });
      }
      return response;
    }).catch(function () {
      return caches.match(event.request, { ignoreSearch: true });
    })
  );
});
