# Backend contract

Every `FM.api.*` function in `js/data.js` is one endpoint. Pages never read mock data directly, so
replacing a function body with a `fetch` is the only change needed per endpoint.

| FM.api function         | Suggested endpoint             | Returns |
|-------------------------|--------------------------------|---------|
| getUser()               | GET    /api/me                 | id, name, email, joined, balance, pending, totalEarned, totalWithdrawn, status, notifyPayout |
| getDirectLink()         | GET    /api/direct-link        | url, code, link, cpm, share, links:{mainstream,adult}:{url,cpm}, updatedAt |
| setLinkType()           | PUT    /api/direct-link        | {ok, link}; body {link: "mainstream"\|"adult"} |
| getSeries(days)         | GET    /api/stats/series?days= | [{date, views, earned}] (oldest first, one row per day, zero-filled) |
| getCountries()          | GET    /api/stats/countries    | [{code, name, cpm, views}] |
| getActivity()           | GET    /api/activity           | [{type, label, amount, at}] (newest first) |
| getReferrals()          | GET    /api/referrals          | {link, rate, list:[{name, joined, earnedYou, status}]}; names already masked (`j***n`) |
| getWithdrawals()        | GET    /api/withdrawals        | [{id, at, network, amount, fee, status}] (status: pending / paid / rejected) |
| requestWithdrawal()     | POST   /api/withdrawals        | {ok}; body {network, address, amount} |
| updateProfile()         | PATCH  /api/me                 | {ok}; body may hold `name` and/or `notifyPayout` |
| changePassword()        | POST   /api/password           | {ok}; body {current, next} |
| getPayoutWallet()       | GET    /api/payout-wallet      | {network, address} or null |
| savePayoutWallet()      | PUT    /api/payout-wallet      | {ok}; body {network, address} |
| clearPayoutWallet()     | DELETE /api/payout-wallet      | {ok} |

Network keys used by the front end: `usdt_trc20` (wallet endpoints) and the display labels
`USDT (TRC20)` / `Solana (SOL)` (withdrawal body). Pick one canonical form on the server and change
`js/cashout.js` and `js/settings.js` to send it.

Dates: `joined`, withdrawal `at` and series `date` are `YYYY-MM-DD`; activity `at` is an ISO timestamp.
The UI formats all of them in UTC.

## Rules the server must enforce (never trust the browser)
- Balances change only on the server.
- Count only valid views (dedupe by IP, filter bots, country from IP).
- Credit 5% referral commission on top of the invited user's earnings; it must not reduce theirs.
- Re-validate wallet address, minimum amount, fee and available balance on withdrawal. The browser
  only checks the format, and a TRON address can pass the Solana format check, so validate per network.
- Wallet addresses are stored server-side only, never in browser storage.
- Rate-limit withdrawals, password changes and login attempts.
- Firestore rules: users read their own documents; balances, earnings, transactions are server-write only.

## Swap pattern (one function at a time)

```js
// before (mock)
getUser: () => wait(MOCK.user),
// after (real)
getUser: () => fetch("/api/me", { credentials: "include" }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }),
```

Throwing on a non-OK response matters: `FM.run()` catches it and shows the toast plus Retry card.

Then set `FM.config.requireAuth = true` and add an auth guard in `js/app.js` (redirect to
`FM.config.loginUrl` when `/api/me` returns 401).

## Cleanup when the backend lands
- Remove the `?empty` and `?fail` test switches and the `MOCK` object from `js/data.js`.
- Mock withdrawals and wallet reset on every page load; that is expected until real storage exists.
- Worker routes under `/api/*` already run before static assets (`run_worker_first` in `wrangler.toml`).
