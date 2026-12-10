// Phase 6.3: minimal service worker. Caches the app shell so FavMoney opens fast and still loads offline.
// Bump VERSION whenever a shell file changes, so users get the new files.
const VERSION = 'fm-shell-v2';
const SHELL = [
  'dashboard.html', 'earn.html', 'daily.html', 'games.html', 'invite.html', 'cashout.html',
  'levels.html', 'leaderboard.html', 'contests.html', 'proofs.html', 'help.html', 'settings.html', 'index.html',
  'favmoney.css', 'favmoney.js', 'js/boosts.js', 'js/freeze.js', 'js/levels.js', 'js/community.js', 'js/games.js', 'js/settings.js', 'js/pwa.js',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'
];

self.addEventListener('install', e => {
  // add files one by one so a missing file (for example index.html on a test server) never blocks the install
  e.waitUntil(caches.open(VERSION).then(c => Promise.allSettled(SHELL.map(u => c.add(new Request(u, { cache: 'reload' })))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('fm-') && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Stale-while-revalidate: answer from the cache at once, refresh it in the background.
const swr = async (req, ignoreSearch) => {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(req, { ignoreSearch });
  const net = fetch(req).then(res => { if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone()); return res }).catch(() => null);
  return hit || (await net) || null;
};

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  // pages: cache first, fall back to the dashboard shell when a page was never cached
  if (req.mode === 'navigate') {
    e.respondWith(swr(req, true).then(r => r || caches.match('dashboard.html') || new Response('You are offline.', { status: 503, headers: { 'Content-Type': 'text/plain' } })));
    return;
  }
  const same = url.origin === location.origin;
  const fonts = /(^|\.)(fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net)$/.test(url.hostname);
  if (same || fonts) e.respondWith(swr(req, same).then(r => r || Response.error()));
});
