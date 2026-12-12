# How earnings are split (100% → 60% user)

Adsterra pays the site 100% of the revenue for every link view. The site keeps part of it and
credits the user **60%**. This file explains where that happens and exactly what to edit to change it
(for example to 70%).

---

## 1. The logic in plain words

1. A visitor opens `favmoney.site/go/CODE` (or `/go/CODE/EXT`). The Worker redirects them to the
   Adsterra Smartlink with `?psid=CODE`, so Adsterra can report views per user.
2. Every 5 minutes a scheduled job asks Adsterra for the **impressions** and **CPM** of every `psid`
   (every user code), per day and per link.
3. For each user and day the Worker calculates:

   ```
   gross  = impressions x CPM / 1000          <- the full 100% Adsterra pays
   earned = gross x USER_SHARE                <- what the user gets (0.60 = 60%)
   ```
4. The `earned` amount is added to the user's balance (in whole cents; the leftover fraction is
   carried over so tiny earners still add up).
5. If the user was invited by someone, the inviter gets `COMMISSION_RATE` (5%) **of the invited
   user's earnings**, on top. It does not reduce what the invited user gets.
6. The rest stays with the site.

### Example (1,000 impressions at $2.00 CPM, so gross = $2.00)

| | At 60% (now) | At 70% |
|---|---|---|
| User earns | $1.20 | $1.40 |
| Inviter bonus (5% of user's earnings) | $0.06 | $0.07 |
| Site keeps (user not invited) | $0.80 | $0.60 |
| Site keeps (user was invited) | $0.74 | $0.53 |

Note the inviter bonus is 5% of the **user's earnings**, not of the gross. So at 60% it is 3% of
gross, and at 70% it becomes 3.5% of gross.

---

## 2. Files that handle it

| File | What it does with the share |
|---|---|
| `src/adsterra.js` | **The main file.** Defines `USER_SHARE` and `COMMISSION_RATE`, calculates every user's earnings, credits balances. |
| `src/index.js` | Imports the two rates, sends `share` to the website (so the page shows the right %), shows the user's CPM, and starts the scheduled sync every 5 minutes. |
| `js/ptp.js` | Reads `share` from the server and shows "You earn X% of the link's revenue". Has a fallback of `0.6`. |
| `ptp.html` | Contains one line of static text that says 60% (shown before the page loads). |
| `ADSTERRA.md` | Documentation that mentions 60%. Text only, does not affect money. |

Only `src/adsterra.js` decides how much money is paid. Everything else just displays it.

---

## 3. The exact code

### 3a. Where the percentages are defined (the one number to change)

**File:** `src/adsterra.js`, **lines 11–12**

```js
export const USER_SHARE = 0.60;          // the user keeps 60% of what Adsterra pays us
export const COMMISSION_RATE = 0.05;     // the inviter gets 5% on top (it does not reduce the invited user)
```

### 3b. Where the user's earnings are calculated

**File:** `src/adsterra.js`, **line 108** (gross) and **line 115** (apply the share)

```js
// line 108: gross = the full amount Adsterra pays for this user's views
return { code: r.placement_sub_id, date, link, impressions, clicks: ..., cpm, gross: impressions * cpm / 1000 };

// line 115: earned = gross x USER_SHARE, stored in micro-dollars
for (const r of day) rows.push({ ...r, earnedMicro: Math.round(r.gross * scale * USER_SHARE * MICRO) });
```

`scale` (lines 110–114) is a safety cap: the site never credits more than Adsterra says it paid for
that day (1% allowance for rounding).

### 3c. Where the inviter commission is calculated

**File:** `src/adsterra.js`, **line 174**

```js
const commDelta = Math.round(Math.max(0, delta) * COMMISSION_RATE);
```

`delta` is the user's new earnings, so the commission is 5% of those, not of the gross.

### 3d. Where the money is added to the balance

**File:** `src/adsterra.js`, **lines 166–191** (the "Build one atomic write per user" step). The user's
`balanceCents` and `totalEarnedCents` go up by the earned cents, and the inviter's balance goes up by
the commission cents.

### 3e. Where the user's CPM shown on the website is calculated

**File:** `src/adsterra.js`, **line 246**

```js
export const userCpm = (cpm) => +(cpm * USER_SHARE).toFixed(2);
```

This is why the "CPM by country" table and the CPM on the link cards show the user's 60% rate, not
Adsterra's full rate. It follows `USER_SHARE` automatically.

### 3f. Where the share is sent to the website

**File:** `src/index.js`, **line 173** (inside `GET /api/direct-link`)

```js
share: USER_SHARE,
```

And **line 216** (inside `GET /api/referrals`): `rate: COMMISSION_RATE,`

### 3g. Where the sync is started

**File:** `src/index.js`, **lines 308–311**, run by the cron in `wrangler.toml` (`*/5 * * * *`).
Admins can also run it by hand through `src/admin.js` (around line 255–258).

---

## 4. How to change 60% to 70%

### Required (this changes the actual money)

1. Open `src/adsterra.js`, line 11, and change:

   ```js
   export const USER_SHARE = 0.60;
   ```
   to
   ```js
   export const USER_SHARE = 0.70;
   ```
2. Deploy the Worker (`npx wrangler deploy`).

That single change updates the earnings calculation, the user CPM table, and the percentage the
website gets from the server.

### Optional (display text only, nothing to do with money)

| File | Line | Change |
|---|---|---|
| `ptp.html` | 70 | "You earn **60%** of what the link makes..." to 70% |
| `js/ptp.js` | 18 | `link.share \|\| 0.6` to `link.share \|\| 0.7` (only used if the server sends nothing) |
| `ADSTERRA.md` | 20 | "User earns **60%** ... x 0.60" to 70% / 0.70 |

### To change the inviter bonus instead

Change `COMMISSION_RATE` on line 12 of `src/adsterra.js` (for example `0.10` for 10%).

---

## 5. Things to know before you change it

- **It is applied retroactively to recent days.** Every sync re-checks the last 1–2 days, and the
  hourly sweep re-checks the last 7 days. Each of those days is recalculated with the new
  percentage and the **difference is added to users' balances**. So after switching to 70%, users
  receive the extra 10% for roughly the last 7 days of traffic. Days older than 7 days stay at 60%.
  If you want the change to start only from now, deploy it right after a sweep and accept that the
  last week will be topped up, or ask me to add a "starts on date X" rule.
- **Lowering the share** later works the other way: the balance never goes down, the difference is
  taken out of the user's next earnings.
- **Check your margin.** At 70%, the site keeps 30% of gross, and 26.5% when the user was invited
  (because of the 5% inviter bonus on the user's earnings).
- Money is stored in whole cents; amounts below 1 cent are carried over in micro-dollars
  (`MICRO = 1e6`, `CENT = 10000` at the top of `src/adsterra.js`).
- The percentage is one value for every user. There is no per-user share.
