# Analytics

Admin → **Analytics** tab (`/favadmins.html#analytics`). Choose 7, 30 or 90 days. All days are UTC.

## What you get

| Section | Source |
|---|---|
| Online now (members and visitors, last 3 min, refreshes every 20 s) | `presence`, `presenceGuests` |
| Visitors, new vs returning, page views, pages per visitor | `analytics` counters from `js/track.js` |
| Signups per day (invited vs organic), visitor → signup rate | counted inside `ensureUser` |
| Direct Link views per day, site-wide | counted inside `/go/CODE` |
| Active members: today, 7 days, 30 days | `adau` markers, `users.lastSeen` |
| Countries (visitors, link views, signups) | Cloudflare `request.cf.country` |
| Device type, browsers, operating systems, installed-app (PWA) visitors | User-Agent, parsed on the server |
| Traffic sources (Google, Facebook, WhatsApp, invite links, direct, ...) | `Referer`, `utm_source`, invite code |
| Pages, signup funnel | per-page unique markers (`apv`) |
| Withdrawals asked / paid / rejected per day | counted in the withdrawal and admin settle code |
| Top earners, top inviters | `users.totalEarnedCents`, `users.referralCount` |
| Traffic watch | today's per-link `stats` compared with the last 6 days |

## Deploy checklist

1. `npx wrangler deploy` (no new secrets; it uses the existing `IP_SALT`).
2. Turn on Firestore **TTL** so the small "already counted" marker documents clean themselves up.
   Run once (a few minutes to take effect):
   ```
   for c in avisits apv adau visits presence presenceGuests; do
     gcloud firestore fields ttls update expireAt --collection-group=$c --enable-ttl --project=favmoney-db
   done
   ```
   Without TTL everything still works, but those collections grow forever.
3. Optional: add a Cloudflare rate-limiting rule for `POST /api/hit` (for example 60 requests per minute per IP).
   Unique counts cannot be inflated, but raw page-view counts can.

## How "unique" and "returning" work

- A visitor is counted **once per day**. The totals add the days together, so one person on two days counts twice.
- **Returning** = the browser's `fm_vid` cookie was first set on an earlier day. The cookie is a random ID plus
  the first day seen (no name, email or IP). It is first-party, `HttpOnly`, and lasts 400 days.
- Browsers that send Do Not Track / Global Privacy Control get **no cookie**; they are still counted once per day
  (by a keyed hash of IP + browser) and always count as "new".
- Set `ANALYTICS_COOKIE = "off"` in `wrangler.toml` to disable the cookie for everyone. Returning visitors then
  cannot be measured.
- Raw IP addresses are never stored.

## Privacy and the law

The cookie is analytics only. Some places (the EU/UK, and possibly under Ghana's Data Protection Act) expect a
notice or consent for analytics cookies. If you have visitors there, mention the cookie in your privacy policy
or set `ANALYTICS_COOKIE = "off"`. Check with a lawyer for your situation.

## Things worth knowing

- **Starts from zero.** Nothing is backfilled. Charts fill in from the moment you deploy.
- **Top inviters** counts only invites made after you deploy (`users.referralCount` is new).
- **"Online"** needs a page open and visible. Guests stop pinging after about an hour on one tab.
- **Overview tab** is unchanged. "Views today" there still comes from the old per-link `stats` documents.
- **Traffic watch** flags a link when (a) it has 100+ views today and 5x its recent daily average,
  (b) 30%+ of 50+ views have no country (VPN/proxy), or (c) the account is under 48 hours old with 100+ views.
  Thresholds are constants at the top of `src/analytics.js`.
- **Cost.** A first visit is about 5 Firestore document writes. A repeat page load is about 2 writes (plus 2 refused duplicate attempts).
  A ping is 1 write per minute while a tab is visible. Counter documents are sharded 4 ways, so
  traffic can reach about 4 writes per second per counter before Firestore pushes back.

## Files

- `src/analytics.js` – beacon handler, counters, reports, traffic watch
- `js/track.js` – the beacon (loaded by every public and member page)
- `src/google.js` – new `set` and `inc` write helpers
- `src/index.js`, `src/admin.js` – small hooks (signups, link views, withdrawals, two admin routes)
- `js/admin.js`, `favadmins.html` – the Analytics tab and its charts (plain SVG, no libraries)
