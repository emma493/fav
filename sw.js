// Network-first: users always get fresh pages after a deploy; the cache is only the offline fallback.
const CACHE = "favmoney-v23"; // bump on every structural change
const ASSETS = [
  "dashboard.html", "ptp.html", "invite.html", "cashout.html", "profile.html", "settings.html",
  "css/ads.css",
  "css/base.css", "css/layout.css", "css/components.css", "css/pages.css",
  "js/ads.js",
  "js/app.js", "js/shell.js", "js/data.js", "js/firebase.js", "js/track.js",
  "js/dashboard.js", "js/ptp.js", "js/invite.js", "js/cashout.js", "js/profile.js", "js/settings.js",
  "partials/topbar.html", "partials/bottom-nav.html", "partials/drawer.html",
  "assets/logo.svg", "assets/icons.svg", "assets/loader-coin.svg",
  "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "favicon.svg",
  "js/install.js", "icons/coin-192.png", "icons/coin-512.png",
];

self.addEventListener("install", (e) => {
  // add one by one so a single missing file never blocks the install
  e.waitUntil(caches.open(CACHE)
    .then((c) => Promise.allSettled(ASSETS.map((u) => c.add(new Request(u, { cache: "reload" })))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim())));

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || url.pathname.startsWith("/api/") || url.pathname.startsWith("/favadmins")) return;   // never cache API or third parties
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true })
        .then((hit) => hit || (req.mode === "navigate" ? caches.match("dashboard.html") : null)
        || new Response("You are offline.", { status: 503, headers: { "Content-Type": "text/plain" } }))));
});
