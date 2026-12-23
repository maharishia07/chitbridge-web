// cb-sw.js — Chit & Bridge service worker (offline Phase 3). Makes the app OPEN with no connection and serve the last-seen
// app shell. Strategy = NETWORK-FIRST with cache fallback: when online you ALWAYS get fresh content (safe for a fast-
// deploying app — no stale-code trap); the cache only answers when the network fails. Mutations (non-GET) are never touched
// here — they are the outbox's job (cb-offline.js). Bump CB_SW_VERSION to invalidate all caches on the next load.
//
// SCOPE = SAME-ORIGIN app shell/static + fonts ONLY. The cross-origin API (Railway) is deliberately NOT intercepted: a
// service worker on Firefox/Safari REJECTS a re-fetch of a cross-origin request, so intercepting it handed back a bogus 503
// for LIVE data (a just-created chit wouldn't appear). The page's own fetch works on every engine, so we stay out of its
// way. (Offline API read-cache is dropped for now — it only ever worked on Chromium; re-add later via a SAME-ORIGIN API
// proxy the SW can actually cache, and restore the logout cache-clear hook then.)
/*
 * OWNS      the offline app-shell service worker: network-first with cache fallback, same-origin only
 * CALLED BY CBOffline.registerSW('/cb-sw.js') at public/app.html:30369 and public/shop.html:576; the default path in public/cb-offline.js:516
 * FLOW      install -> network-first fetch -> cache answers only when the network fails; non-GET never touched
 * CARD      28-platform-and-operations/offline
 */
const CB_SW_VERSION = 'v8'; /* v8 (P2WAVE-SEC L-sec-web-screens-27#L49 · #L99): the api's answers are never cached, so a v7 shell cache of /api JSON is dropped on activate */
// CUSTOMER-DELINK (21 Nov 2026): the shop registers THIS file as /cb-sw.js?set=customer with scope /shop.html. That worker has its own cache, its own
// pre-cache (customer pages only) and falls back to the shop, never to app.html — a customer's phone never stores or opens the back office.
const CB_ENGINE_LOCK = ''; /* written by tools/engine-sri.cjs: empty while the engine-integrity flag is off, else the stamp of engines.lock.json, so a new adoption drops the old shell cache */
const CB_CACHE_TAG = CB_SW_VERSION + (CB_ENGINE_LOCK ? '-' + CB_ENGINE_LOCK : '');
const CUSTOMER_SET = new URL(self.location.href).searchParams.get('set') === 'customer';
const SHELL = (CUSTOMER_SET ? 'cb-shop-' : 'cb-shell-') + CB_CACHE_TAG; // same-origin app shell + static JS
const EXT = 'cb-ext-' + CB_CACHE_TAG; // cross-origin static (fonts)
const KEEP = ['cb-shell-' + CB_CACHE_TAG, 'cb-shop-' + CB_CACHE_TAG, EXT];
const NAV_FALLBACK = CUSTOMER_SET ? '/shop.html' : '/app.html';

// app shell + all lazily-injected cap modules (they are NOT <script> tags, so precache them explicitly)
const CUSTOMER_PRECACHE = ['/shop.html', '/embed.html', '/store.html', '/network-shop.html', '/cb-offline.js', '/app/helpers.js', '/app/cb-words.js', '/app/customer-bar.js'];
const OFFICE_PRECACHE = [
  '/app.html',
  '/app/core.js',
  '/app/helpers.js',
  '/app/cap-admin.js',
  '/app/cap-dispute.js',
  '/app/cap-connector.js', '/app/cap-connector-reissue.js',
  '/app/cap-workforce.js',
  '/app/cap-folders.js', '/app/cap-folders-metrics.js',
  '/app/cap-readiness.js',
  '/app/cap-legend.js',
  '/cb-offline.js',
  '/authority-forms.html',
  '/know-your-business.html',
  '/intake.html',
  '/shop.html',
  '/embed.html'
];

const PRECACHE = CUSTOMER_SET ? CUSTOMER_PRECACHE : OFFICE_PRECACHE;

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(SHELL).then((reply) =>
      // best-effort: a missing/renamed asset must NOT fail the whole install
      Promise.all(PRECACHE.map((item) => reply.add(item).catch(() => null)))
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((item) => item.startsWith('cb-') && !KEEP.includes(item)).map((item) => caches.delete(item))))
      .then(() => self.clients.claim())
  );
});

/* P2WAVE-SEC: a response the server marked no-store or private is never put in the shared shell cache (the shell is static files; the api's JSON is a person's data and nothing clears this cache at sign-out) */
const private_ = (res) => /no-store|private/i.test((res.headers && res.headers.get('Cache-Control')) || '');
// SAME-ORIGIN network-first: fresh when online, cached shell when the network fails; a navigation falls back to app.html.
function networkFirst(req) {
  return fetch(req)
    .then((res) => {
      if (res && (res.ok || res.type === 'opaqueredirect') && !private_(res)) {
        const cp = res.clone();
        caches
          .open(SHELL)
          .then((reply) => reply.put(req, cp))
          .catch(() => null);
      }
      return res;
    })
    .catch(() =>
      caches.match(req).then((reply) => {
        if (reply) return reply;
        if (req.mode === 'navigate') return caches.match(NAV_FALLBACK); // last-resort shell so a navigation still opens (the shop for a customer, never the back office)
        return Response.error();
      })
    );
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return; // mutations pass straight through (outbox owns them)
  let url;
  try {
    url = new URL(req.url);
  } catch (badUrl) {
    return badUrl;
  }
  // SAME-ORIGIN app shell / static → network-first so the app OPENS offline (safe: bump CB_SW_VERSION avoids a stale-code trap)
  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith('/api/') || req.headers.has('Authorization')) return; /* the api behind the same origin (a one-origin deploy) and any signed request go straight to the network, never through the cache */
    event.respondWith(networkFirst(req));
    return;
  }
  // CROSS-ORIGIN fonts → cache-first (avoid repeat external calls)
  if (/(^|\.)(googleapis|gstatic)\.com$/.test(url.hostname)) {
    event.respondWith(
      caches.match(req).then(
        (reply) =>
          reply ||
          fetch(req)
            .then((res) => {
              const cp = res.clone();
              caches
                .open(EXT)
                .then((response) => response.put(req, cp))
                .catch(() => null);
              return res;
            })
            .catch(() => reply || Response.error())
      )
    );
  }
  // CROSS-ORIGIN API (Railway) and anything else → NOT intercepted (see header note); the browser fetches it natively.
});
