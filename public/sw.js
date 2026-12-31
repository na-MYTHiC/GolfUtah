// GolfUtah service worker.
//
// Deliberately NOT cache-first for the app shell. An earlier version was,
// with a hardcoded cache name that never changed — which meant a browser
// that had loaded the site once kept running that build's JavaScript
// forever, no matter how many times the app was fixed and redeployed.
// Silently serving a stale build is the worst possible failure for an app
// whose whole job is showing current information.
//
// So: network first for the things that can go stale, falling back to
// cache only when the network is unavailable. That costs a round trip on
// launch and buys never being wrong on purpose. The cache exists for the
// case that actually matters on a phone — no signal at the course.
//
// Content-hashed assets are the exception, and are served cache-first:
// see immutable() below. A file whose name changes whenever its bytes do
// cannot be stale, so re-fetching it is pure latency.

// Stamped with the app version at build time by scripts/stamp-sw.ts.
//
// This has to change on every deploy, and it is the whole reason updates
// reach a running app. A browser decides there is a new worker by
// byte-comparing this file; when it is identical there is no new worker,
// no controllerchange, and no reload — so an installed PWA that is
// resumed rather than cold-started keeps running the build it was opened
// with, however many times it checks. Hand-bumping this was the bug:
// most deploys never touched it.
//
// The literal below is the development fallback. Anything served to a
// phone has been through the build and carries a real version.
const VERSION = 'golfutah-__APP_VERSION__';
const CACHE = `${VERSION}-runtime`;

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

// Defensive: if a worker ever does end up waiting, the page can release it
// rather than the app being stuck on an old build with no way to move on.
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'golfutah-skip-waiting') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Weather and course sites go straight to the network. The tee times
  // are the one thing from another host this worker keeps a copy of.
  if (url.origin !== self.location.origin && !teeTimes(url)) return;

  event.respondWith(immutable(url) ? cacheFirst(request) : networkFirst(request, event));
});

/**
 * Whether this URL can never change without its name changing.
 *
 * Everything Next emits under `_next/static/` carries a content hash in
 * its filename — chunks, CSS, fonts. A new build produces new filenames,
 * so a cached copy of one of these cannot be stale. There is nothing to
 * re-validate and no way to be wrong.
 *
 * Matched by substring rather than prefix because Pages serves the site
 * from /GolfUtah/, so the path is /GolfUtah/_next/static/... — and
 * locally it's /_next/static/...
 *
 * Deliberately NOT the document, sw.js, or anything under /data/: those
 * keep their own names across deploys, so a cached copy of any of them
 * can be last week's. They stay network-first.
 */
function immutable(url) {
  return url.pathname.includes('/_next/static/');
}

/**
 * The published tee times, which live on the repository's `data` branch
 * rather than on this site. Network-first like everything else that goes
 * stale; the kept copy is for a phone with no signal.
 */
function teeTimes(url) {
  return (
    url.hostname === 'raw.githubusercontent.com' &&
    /^\/[^/]+\/GolfUtah\/data\/[\w-]+\.json$/i.test(url.pathname)
  );
}

/**
 * Serve from cache without touching the network, and only fetch on a
 * miss.
 *
 * This is what the note below about content hashes always claimed was
 * happening, and wasn't: every launch still went to the network for all
 * of it. networkFirst's `fetch` doesn't become free just because the
 * response will match — a cold radio at a course still has to complete
 * eight requests before the app renders. Now a repeat launch spends
 * zero.
 */
async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;

  const fresh = await fetch(request);
  if (fresh.ok) cache.put(request, fresh.clone());
  return fresh;
}

// One bar at the first tee is worse than none: requests don't fail, they
// hang. Past this, a kept copy is served and the network's answer is
// stored for next time whenever it lands.
const PATIENCE_MS = 3500;

async function networkFirst(request, event) {
  const cache = await caches.open(CACHE);
  const network = fetch(freshen(request)).then((fresh) => {
    // A navigation can't be answered with a response that was redirected
    // along the way (/courses to /courses/), so send the browser there.
    if (request.mode === 'navigate' && fresh.redirected) return Response.redirect(fresh.url);
    if (fresh.ok) event.waitUntil(keep(cache, request, fresh.clone()));
    return fresh;
  });
  event.waitUntil(network.catch(() => {}));
  const slow = new Promise((resolve) => setTimeout(resolve, PATIENCE_MS)).then(
    // Nothing kept: keep waiting for the network after all.
    async () => (await cache.match(request)) || (await cache.match(request, { ignoreSearch: true })) || network
  );
  try {
    return await Promise.race([network, slow]);
  } catch {
    // The query is ignored because it's the day and the filters, which the
    // page reads for itself: the same document serves every one of them.
    // Matching it exactly meant that offline, only an address already
    // visited letter for letter would open.
    const cached =
      (await cache.match(request)) || (await cache.match(request, { ignoreSearch: true }));
    if (cached) return cached;
    if (request.mode === 'navigate') return offlinePage();
    throw new Error('offline and not cached');
  }
}

/**
 * Files a copy, and drops the oldest days of tee times past a dozen.
 * They'd otherwise pile up, one large file a day, until the next release.
 */
async function keep(cache, request, response) {
  await cache.put(request, response);
  const day = (kept) => /\/(\d{4}-\d\d-\d\d)\.json$/.exec(new URL(kept.url).pathname)?.[1];
  if (!day(request)) return;
  const days = (await cache.keys()).filter(day).sort((a, b) => (day(a) < day(b) ? -1 : 1));
  for (const old of days.slice(0, -12)) await cache.delete(old);
}

/** For a screen never opened before with no signal to open it with. */
function offlinePage() {
  const home = new URL('./', self.registration.scope).href;
  return new Response(
    `<!doctype html><meta name="viewport" content="width=device-width"><title>Offline</title>
<body style="font:18px/1.5 system-ui;background:#0d0d0f;color:#f5f5f6;text-align:center;padding:30vh 24px">
<h1 style="font-size:22px">You're offline</h1>
<p>This page hasn't been opened on this device before.</p>
<p><a style="color:#ff5c7c" href="${home}">Back to tee times</a></p>`,
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}

// "Network first" was quietly not reaching the network.
//
// A plain fetch() goes through the browser's own HTTP cache, and GitHub
// Pages serves the HTML with max-age=600 — so for ten minutes after a
// deploy this worker's "fresh" copy could be the same bytes it was trying
// to replace, and a page held open longer than that never re-fetched at
// all. The document is the one file that decides which build runs, so it
// asks past the HTTP cache.
//
// Only the document. The other thing networkFirst still handles is
// /data/*.json, which must reach the network but is already asked with
// `cache: "no-store"` and a cache-busting query by its caller — see
// loadDay() in lib/static-data.ts.
//
// Content-hashed assets never get here at all; they go to cacheFirst.
//
// A Request cannot be reconstructed with mode 'navigate', hence going by
// url rather than `new Request(request, ...)`.
//
// The manifest gets the same treatment. Phones look at it once a day at
// most to see whether the installed app's look changed, so a ten-minute-old
// copy at the wrong moment costs a whole day.
function freshen(request) {
  if (request.mode !== 'navigate' && !request.url.endsWith('/manifest.json')) return request;
  return new Request(request.url, {
    cache: 'reload',
    credentials: 'same-origin',
    headers: request.headers,
    redirect: 'follow',
  });
}
