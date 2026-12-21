const CACHE = 'ifrs-guide-v55';

const ASSETS = [
  './',
  './index.html',
  './private-sector.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './assets/logo.svg',
  './assets/share.jpg',
  './fonts/tajawal-arabic-400-normal.woff2',
  './fonts/tajawal-arabic-500-normal.woff2',
  './fonts/tajawal-arabic-700-normal.woff2',
  './fonts/tajawal-latin-400-normal.woff2',
  './fonts/tajawal-latin-500-normal.woff2',
  './fonts/tajawal-latin-700-normal.woff2',
  './public-sector.html',
  './fellowship.html',
  './business-environment.html',
  './capital-structure.html',
  './access.js',
  './data/fellowship-subjects.json',
  './data/bizenv-outline.json',
  './data/bizenv-questions.json',
  './data/bizenv-summaries.json',
  './assets/logo-white.svg'
];

// An old page can survive an upload in three places: the browser keeps its own copy of
// every file for ten minutes (the host sends max-age=600), this worker keeps an offline
// copy, and an open window keeps what it was showing. So every step below asks the server
// again ('no-cache' costs almost nothing when a file has not changed).

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE)
      .then(function (c) {
        return c.addAll(ASSETS.map(function (u) { return new Request(u, { cache: 'no-cache' }); }));
      })
      .then(function () { return self.skipWaiting(); })
  );
});

// The fellowship pages were closed in versions 50 to 54, and a window opened by one of
// those versions may still be showing the old notice. It is loaded again, once.
const REOPENED = ['', 'index', 'fellowship', 'business-environment', 'capital-structure'];

function freshAddress(address) {
  var u = new URL(address);
  if (REOPENED.indexOf(u.pathname.split('/').pop().replace(/\.html$/, '')) === -1) return null;
  // with a # in the address the browser would only scroll, so the address has to differ
  if (u.hash) u.searchParams.set('r', '55');
  return u.href;
}

self.addEventListener('activate', function (e) {
  var fromOlder = false;
  e.waitUntil(
    caches.keys()
      .then(function (keys) {
        fromOlder = keys.some(function (k) { return Number(k.replace('ifrs-guide-v', '')) < 55; });
        return Promise.all(keys.map(function (k) {
          return k === CACHE ? null : caches.delete(k);
        }));
      })
      .then(function () { return self.clients.claim(); })
      .then(function () { return fromOlder ? self.clients.matchAll({ type: 'window' }) : []; })
      .then(function (wins) {
        wins.forEach(function (w) {
          var address = freshAddress(w.url);
          // not awaited: the reload itself waits for this step to finish
          if (address && w.navigate) w.navigate(address).catch(function () {});
        });
      })
  );
});

// Only good answers are stored, so a missing file is never remembered as missing.
function store(key, copy) {
  if (!copy.ok) return Promise.resolve();
  return caches.open(CACHE).then(function (c) { return c.put(key, copy); }).catch(function () {});
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  if (new URL(req.url).origin !== self.location.origin) return;

  // طلب تنقّل (فتح صفحة): الشبكة أولاً بمهلة 3 ثوانٍ، ثم الذاكرة
  if (req.mode === 'navigate') {
    // the installed app launches with ?source=pwa while the stored page has no query,
    // so pages are stored and looked up without the query string
    var stored = function () {
      return caches.match(req, { ignoreSearch: true }).then(function (hit) {
        return hit || caches.match('./index.html');
      });
    };
    var network = fetch(req.url, { cache: 'no-cache', credentials: 'same-origin', redirect: 'manual' });
    // keeps the worker alive until the fresh copy is stored, even if the 3 seconds ran out
    e.waitUntil(network.then(function (res) {
      return store(req.url.split(/[?#]/)[0], res.clone());
    }).catch(function () {}));
    e.respondWith(
      Promise.race([
        network,
        new Promise(function (resolve) { setTimeout(function () { resolve(stored()); }, 3000); })
      ]).catch(stored)
    );
    return;
  }

  // باقي الأصول: الذاكرة أولاً
  e.respondWith(
    caches.match(req).then(function (hit) {
      return hit || fetch(req).then(function (res) {
        store(req, res.clone());
        return res;
      });
    })
  );
});
