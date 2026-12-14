# Adsterra integration

Users get two links on the PTP page. Mainstream is selected by default; Adult sits beside it.

| | URL shown to the user | Sends the visitor to | Adsterra placement |
|---|---|---|---|
| Mainstream | `/go/CODE` | `LINK_MAINSTREAM?psid=CODE` | 32824894 (Smartlink_49) |
| Adult | `/go/CODE/EXT` | `LINK_ADULT?psid=CODE` | 32824865 (Smartlink_48) |

`CODE` is the user's short code (4 characters, for example `k8jd`). `EXT` is a short random string that belongs to that user (for example `pw4f`), so the path never says what the link is, because people post the raw link. A wrong `EXT` just goes to the first link. Both URLs always work. Choosing a card changes which URL the page shows, copies, shares and turns into a QR code.
Links people already shared keep sending visitors where they were created for.

## View limit
Each visitor IP counts at most **once per 24 hours** for one user (both link types share the limit).
Visits after that are still sent on, but **without** the user's tag, so Adsterra's revenue for them is not credited to that user.
Visitors who share one IP (some mobile networks) share the limit. Raw IPs are never stored, only a keyed hash.
The limit decides who is credited; it does not change what Adsterra itself counts or pays.

## Money rules (src/adsterra.js)
- User earns **60%** of Adsterra's revenue: `impressions x CPM / 1000 x 0.60`, per day, per link, per user.
- Inviter earns **5%** on top (the invited user's share is not reduced).
- Adsterra's per-user CPM is used, so a user whose traffic is from higher-paying countries earns more.
- Never credit more than Adsterra reports for the day (1% allowance for its rounding). If rows add up to more, everyone is scaled down.
- Every run recomputes from Adsterra's totals. Running twice changes nothing. A later correction is picked up.
- If Adsterra lowers a figure, the balance never drops; the difference comes out of the user's next earnings.
- Fractions of a cent are carried (`adCarryMicro`, `commCarryMicro`), so small earners still add up.
- Suspended users earn nothing while suspended.
- Unknown sub-IDs (for example `test1`) are ignored.

## Timing
Cron runs every 5 minutes (`wrangler.toml`). Each run reads today (and yesterday for the first 2 UTC hours).
In the first 5 minutes of every hour it also re-checks the last 7 days and refreshes the "CPM by country" table.
The PTP page shows when the numbers were last pulled.
Faster: change `*/5` to `*/2`. It costs more Firestore reads, roughly in proportion to active users.

## Deploy
1. Create a fresh Adsterra API token (the earlier one went through a terminal, so replace it if you shared it anywhere).
2. `npx wrangler secret put ADSTERRA_API_KEY`
3. `npx wrangler deploy`
4. Run once by hand, then check the result:
   - `curl -X POST -H "x-admin-key: YOUR_ADMIN_KEY" "https://favmoney.site/api/admin/adsterra/sync?sweep=1"`
   - `curl -H "x-admin-key: YOUR_ADMIN_KEY" https://favmoney.site/api/admin/adsterra`
   `ok: true` and a recent `at` means it works. `error` says what Adsterra or Firestore refused.
5. Test with your own account: open your `/go/CODE` once, wait for Adsterra to report it, run the sync, and watch your balance.

## New Firestore data (all Worker-only, rules unchanged)
- `codes/{code}`: `uid`, `ext`
- `adstats/{code}_{date}_{link}`: impressions, clicks, cpm, earnedMicro per user per day per link
- `system/adsterraStatus`, `system/adsterraLock`, `system/cpm_mainstream`, `system/cpm_adult`
- `users/{uid}`: `link`, `ext`, `adCarryMicro`, `commCarryMicro`, `commissionPaidCents`, `referralEarnedCents`

## Not verified yet (I could not call Adsterra from here)
- Whether Adsterra pages long results. The code logs a warning if a response has fewer rows than `itemCount`.
- Whether `country` comes back as a code or a name (both are handled).
- How Adsterra behaves with thousands of different sub-IDs. Start with a few users.
- Whether Adsterra allows paid-per-view traffic and an adult link on this domain. Ask their support in writing.

## Codes
New users get a 4-character code (letters without vowels, plus digits 2-9), so a code can never spell a word. About 450,000 are possible; if a code is taken a new one is drawn, and after 8 misses a 5-character code is used. Older 8-character codes keep working. Users made before this change get their `EXT` the first time they open the PTP page.

## Per-country earnings (dashboard "Top countries")
- Each sync run also asks Adsterra for rows grouped by user code AND country, and checks that the rows add up to the day's total impressions. Adsterra has no paging, so a short answer is otherwise invisible.
- If the answer is short, the Worker asks again one country at a time (Adsterra's `country` filter). If that is still short, `GET /api/admin/adsterra` shows a text in `warnings`. An empty `warnings` means every check passed.
- The user's real earnings for the day (`earnedMicro`) are shared out over the countries by impressions x CPM, so the country amounts always add up to what was credited. Stored in `adstats/{code}_{date}_{link}` as `countries: { GH: { i: impressions, m: micro-dollars } }`.
- A day whose split is missing (older than 7 days, or not computable yet) is shown under "Unknown" until the next run fixes it. The hourly sweep fills in the last 7 days.
- `GET /api/stats/countries` returns `{ code, name, views, est }`. No CPM per country is sent to the browser.
