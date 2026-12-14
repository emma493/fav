# loader.md — Replace the "F" loading screen with the animated gold coin

**For:** opencode (coding agent). **Project root:** the folder that contains `wrangler.toml` (the site is a Cloudflare Worker serving static files, deployed to `favmoney.site`).

## Goal

Every signed-in page currently shows a full-screen loader: a spinning ring with the old "F" logo (`favicon.svg`) in the middle. Replace it with an animated gold dollar coin that **draws itself**: the rim draws, then an inner ring, the coin fills with gold, the "$" is drawn inside it (the S first, then the vertical bar), then a glow and shine, and it loops until the page is ready.

After this change is pushed and deployed, reloading `https://favmoney.site/dashboard` (and the other app pages) must show the coin loader instead of the "F".

## Rules (read first)

1. Change **only** the files listed below. Do **not** edit any `*.html` page. The loader markup (`<div id="page-loader">…</div>`) already exists in all six pages and keeps working as is.
2. Files to change: `css/components.css`, `js/shell.js`, `sw.js`. File to create: `assets/loader-coin.svg`.
3. Keep each file's existing line endings (some files use CRLF). Do not reformat anything you are not told to change.
4. Do not touch `wrangler.toml`, `firebase`, `src/`, `.assetsignore`, or anything under `PTP/` (reference material, not part of the site).

## What was found (so you can confirm before editing)

| What | Where |
|---|---|
| Loader markup (the "F" ring) | `<div id="page-loader" …><div class="pl-ring"><img src="favicon.svg" alt=""></div></div>`, line 17 of `dashboard.html`, `ptp.html`, `invite.html`, `cashout.html`, `profile.html`, `settings.html` |
| Loader styles (spinning ring) | `css/components.css`, the block that starts with `/* Full-page loader */` (the last block in the file) |
| Code that hides the loader | `js/shell.js`, the `hideLoader` function near the bottom |
| Offline cache list | `sw.js` (`CACHE` name and `ASSETS` list) |

Run `grep -n "page-loader\|pl-ring" css/components.css js/shell.js *.html` first. If the results do not match the table, stop and report instead of guessing.

---

## Step 1: Create `assets/loader-coin.svg`

Create this new file with **exactly** this content (the animation lives inside the SVG, so no JavaScript is needed to animate it):

```svg
<svg class="fm-coin" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128" aria-hidden="true"><style>
.fm-coin{width:100%;height:100%;display:block;overflow:visible;animation:fm-wrap 2.6s linear infinite}
.fm-d{fill:none;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1 2;stroke-dashoffset:1.03}
.fm-rim{animation:fm-rim 2.6s cubic-bezier(.45,.05,.3,1) infinite}
.fm-ring{animation:fm-ring 2.6s cubic-bezier(.45,.05,.3,1) infinite}
.fm-s{animation:fm-s 2.6s cubic-bezier(.4,0,.3,1) infinite}
.fm-bar{animation:fm-bar 2.6s cubic-bezier(.4,0,.3,1) infinite}
.fm-face{opacity:0;animation:fm-face 2.6s ease-out infinite}
.fm-edge{opacity:0;animation:fm-edge 2.6s ease-out infinite}
.fm-shine{animation:fm-shine 2.6s ease-in-out infinite}
@keyframes fm-rim{0%{stroke-dashoffset:1.03}26%,100%{stroke-dashoffset:0}}
@keyframes fm-ring{0%,10%{stroke-dashoffset:1.03}32%,100%{stroke-dashoffset:0}}
@keyframes fm-s{0%,28%{stroke-dashoffset:1.03}46%,100%{stroke-dashoffset:0}}
@keyframes fm-bar{0%,44%{stroke-dashoffset:1.03}54%,100%{stroke-dashoffset:0}}
@keyframes fm-face{0%,22%{opacity:0}40%,100%{opacity:1}}
@keyframes fm-edge{0%,12%{opacity:0}34%,100%{opacity:1}}
@keyframes fm-shine{0%,58%{transform:translateX(-90px)}76%,100%{transform:translateX(150px)}}
@keyframes fm-wrap{
0%{opacity:0;transform:scale(.9);filter:drop-shadow(0 0 0 rgba(247,166,0,0))}
6%{opacity:1;transform:scale(1)}
56%{filter:drop-shadow(0 0 0 rgba(247,166,0,0))}
66%{filter:drop-shadow(0 0 10px rgba(247,166,0,.6))}
78%{filter:drop-shadow(0 0 0 rgba(247,166,0,0))}
92%{opacity:1;transform:scale(1)}
98%,100%{opacity:0;transform:scale(.96)}}
@media (prefers-reduced-motion:reduce){
.fm-coin,.fm-d,.fm-face,.fm-edge,.fm-shine{animation:none!important}
.fm-d{stroke-dashoffset:0}.fm-face,.fm-edge{opacity:1}.fm-shine{display:none}}
</style>
<defs>
<linearGradient id="fmGl" x1="0.15" y1="0" x2="0.85" y2="1"><stop offset="0" stop-color="#FFE59A"/><stop offset=".45" stop-color="#FFC24D"/><stop offset="1" stop-color="#E08F00"/></linearGradient>
<linearGradient id="fmFl" x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="#FFB92E"/><stop offset="1" stop-color="#EE9A00"/></linearGradient>
<linearGradient id="fmEl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#C98200"/><stop offset="1" stop-color="#7A4A00"/></linearGradient>
<linearGradient id="fmDl" gradientUnits="userSpaceOnUse" x1="0" y1="-33" x2="0" y2="35"><stop offset="0" stop-color="#FFF4CC"/><stop offset="1" stop-color="#FFD06A"/></linearGradient>
<clipPath id="fmCl"><circle cx="60" cy="60" r="40"/></clipPath>
</defs>
<circle class="fm-edge" cx="65" cy="65" r="46" fill="url(#fmEl)"/>
<circle class="fm-face" cx="60" cy="60" r="40" fill="url(#fmFl)"/>
<g transform="rotate(-90 60 60)"><circle class="fm-d fm-rim" pathLength="1" cx="60" cy="60" r="43" stroke="url(#fmGl)" stroke-width="7"/></g>
<g transform="rotate(-90 60 60)"><circle class="fm-d fm-ring" pathLength="1" cx="60" cy="60" r="33" stroke="#FFE9A8" stroke-opacity=".85" stroke-width="1.6"/></g>
<g transform="translate(61.6,62.6)" opacity=".7"><path class="fm-d fm-s" pathLength="1" d="M15 -15C15 -22 8 -25 0 -25C-9 -25 -15 -20 -15 -13C-15 -5 -8 -2 0 1C9 4 16 8 16 16C16 23 9 27 0 27C-9 27 -16 23 -17 15" stroke="#8A5200" stroke-width="7.5"/><path class="fm-d fm-bar" pathLength="1" d="M0 -33L0 35" stroke="#8A5200" stroke-width="5"/></g>
<g transform="translate(60,60)"><path class="fm-d fm-s" pathLength="1" d="M15 -15C15 -22 8 -25 0 -25C-9 -25 -15 -20 -15 -13C-15 -5 -8 -2 0 1C9 4 16 8 16 16C16 23 9 27 0 27C-9 27 -16 23 -17 15" stroke="url(#fmDl)" stroke-width="7.5"/><path class="fm-d fm-bar" pathLength="1" d="M0 -33L0 35" stroke="url(#fmDl)" stroke-width="5"/></g>
<g clip-path="url(#fmCl)"><g class="fm-shine"><rect x="20" y="-10" width="14" height="150" fill="#fff" opacity=".35" transform="rotate(20 60 60)"/></g></g>
</svg>
```

## Step 2: Edit `css/components.css`

Find the comment `/* Full-page loader */`. That block runs to the end of the file. **Replace everything from that comment line to the end of the file** with:

```css
/* Full-page loader: animated gold coin (drawn by assets/loader-coin.svg) */
#page-loader {
  position: fixed; inset: 0; z-index: 9999;
  display: grid; place-items: center;
  background: var(--bg);
  transition: opacity .35s ease, visibility .35s;
  animation: pl-failsafe .01s 8s forwards;   /* hides itself after 8s even if JS fails */
}
#page-loader.is-done { opacity: 0; visibility: hidden; pointer-events: none; }
.pl-ring {
  width: 112px; height: 112px;
  background: url("../assets/loader-coin.svg") center / contain no-repeat;
}
.pl-ring img { display: none; }   /* old "F" logo, kept in the HTML but no longer shown */
@keyframes pl-failsafe { to { opacity: 0; visibility: hidden; pointer-events: none; } }
```

Important: the image path is `../assets/loader-coin.svg` (with `../`) because CSS paths are relative to the CSS file, which is inside `css/`. Without the `../` the loader shows blank.

This removes the old spinner rules (`.pl-ring::before`, `@keyframes pl-spin`, and the old reduced-motion rule). The SVG handles reduced motion by itself.

## Step 3: Edit `js/shell.js`

Find this function:

```js
  const hideLoader = () => {
    const l = document.getElementById("page-loader");
    if (!l) return;
    l.classList.add("is-done");
    setTimeout(() => l.remove(), 400);
  };
```

Replace it with:

```js
  // Keep the coin on screen long enough to finish drawing, even when the page is ready sooner.
  // Counted from the start of navigation. Lower it for a quicker loader, raise it to show more of the animation.
  const LOADER_MIN_MS = 1700;
  const hideLoader = () => {
    const l = document.getElementById("page-loader");
    if (!l) return;
    const wait = Math.max(0, LOADER_MIN_MS - performance.now());
    setTimeout(() => {
      l.classList.add("is-done");
      setTimeout(() => l.remove(), 400);
    }, wait);
  };
```

Leave the last line (`window.FMShell = { ready: inject()…finally(hideLoader) };`) unchanged.

## Step 4: Edit `sw.js` (service worker cache)

Two small changes so returning visitors get the new files:

1. Change `const CACHE = "favmoney-v13";` to `const CACHE = "favmoney-v14";`
2. In the `ASSETS` array, change `"assets/logo.svg", "assets/icons.svg",` to `"assets/logo.svg", "assets/icons.svg", "assets/loader-coin.svg",`

## Step 5: Check before deploying

1. `git status` must show exactly: modified `css/components.css`, `js/shell.js`, `sw.js`, and new `assets/loader-coin.svg`. Nothing else.
2. Make sure `assets/loader-coin.svg` is **not** excluded by `.assetsignore` or `.wranglerignore` (it should not be; they only list code, config and `*.md`).
3. Run `npx wrangler dev`, open `http://localhost:8787/dashboard.html` and confirm:
   - The loader shows a gold coin whose rim draws, then the "$" is drawn inside it. The old "F" must not appear.
   - The coin stays about 1.7 seconds, then the page fades in.
   - There are no 404s for `assets/loader-coin.svg` in the browser Network tab.
   - Repeat for `ptp.html`, `invite.html`, `cashout.html`, `profile.html`, `settings.html`.

## Step 6: Deploy

Commit the four files with a message like `Replace F loader with animated coin loader`, push, and deploy using whichever way this project normally goes live: `npm run deploy` (which runs `wrangler deploy`) or the git integration if it is connected.

## Step 7: Confirm it is live

1. Open `https://favmoney.site/assets/loader-coin.svg` in a browser. It should show the coin animating (not a 404).
2. Open `https://favmoney.site/dashboard` in an incognito window and hard-reload (Ctrl+Shift+R). The coin draws itself instead of the "F" ring.
3. If an old "F" still appears for a regular (non-incognito) browser, it is the cached copy: hard-reload once, or clear site data. The bumped `favmoney-v14` cache name makes the service worker drop the old cache on the next visit.

## Rollback

`git revert` the commit, then redeploy. Nothing else depends on these changes.

## Notes

- The landing page (`index.html`) and admin pages do not use `#page-loader`, so they are unchanged.
- `LOADER_MIN_MS` (in `js/shell.js`) sets the minimum time the coin is shown. The full drawing takes about 1.4 seconds.
- This file (`loader.md`) is not deployed to the site, because `.assetsignore` excludes `*.md`.
