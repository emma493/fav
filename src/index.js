import { verifyIdToken, firestore } from "./google.js";
import { handleAdmin } from "./admin.js";
import { handleHit, stat, parseUA, countryOf } from "./analytics.js";
import { HttpError, fail, json, usd, dayOf, id, isCode, shortCode, linkPiece, body, NETWORKS, withdrawalRow } from "./lib.js";
import { syncAdsterra, loadCpm, userCpm, userSeries, destinationOf, viewSlot, COMMISSION_RATE, LINKS } from "./adsterra.js";

/* ---- Money rules (all money is stored in whole cents) ---- */
const SIGNUP_BONUS = 100;          // $1.00
const MIN_WITHDRAWAL = 1000;       // $10.00
// COMMISSION_RATE (5%) and USER_SHARE (60%) live in adsterra.js, next to the code that pays them.

/* Returns the user's record, creating it (with the $1 bonus) the first time. */
async function ensureUser(db, auth, ref, meta = {}) {
  const existing = await db.get("users/" + auth.uid);
  if (existing) return existing;

  const invite = isCode(ref) ? await db.get("codes/" + ref) : null;
  const inviter = invite && invite.uid !== auth.uid ? await db.get("users/" + invite.uid) : null;
  return db.transaction(async (tx) => {
    const again = await db.get("users/" + auth.uid, tx);
    if (again) return { result: again };
    const now = new Date();
    // A short code (3-4 letters/numbers, like "ok8j"). If it is taken, try again; the last tries use 4 characters.
    let code = null;
    for (let i = 0; i < 16 && !code; i++) {
      const c = i < 8 ? linkPiece(3, 4) : shortCode(4);
      if (!(await db.get("codes/" + c, tx))) code = c;
    }
    if (!code) fail(503, "Please try again in a moment");
    const ext = linkPiece(3, 4);       // the second part of this user's second link: random per user, like "pikf"
    const user = {
      email: auth.email,
      name: auth.email.split("@")[0].slice(0, 40),
      createdAt: now,
      balanceCents: SIGNUP_BONUS,
      totalEarnedCents: SIGNUP_BONUS,
      totalWithdrawnCents: 0,
      code, ext,
      referredBy: inviter ? inviter.id : null,
      status: "active",
      notifyPayout: true,
      wallet: null,
      pendingWithdrawal: null,
    };
    return {
      writes: [
        db.create("users/" + auth.uid, user),
        db.create("codes/" + code, { uid: auth.uid, ext }),
        db.create(`users/${auth.uid}/activity/signup-bonus`,
          { type: "bonus", label: "Sign up bonus", amountCents: SIGNUP_BONUS, at: now }),
        // Analytics: signups per day, referred or not, by country and device
        stat(db, {
          signups: 1, [inviter ? "signupsReferred" : "signupsOrganic"]: 1,
          ["signupCountries." + (meta.country || "ZZ")]: 1, ["signupDevices." + (meta.device || "desktop")]: 1,
        }),
        ...(inviter ? [db.inc("users/" + inviter.id, {}, { referralCount: 1 }, { mustExist: true })] : []),
      ],
      result: { id: auth.uid, ...user },
    };
  });
}

const profile = (u) => ({
  id: u.id, name: u.name, email: u.email, joined: String(u.createdAt).slice(0, 10),
  balance: usd(u.balanceCents), pending: 0,
  totalEarned: usd(u.totalEarnedCents), totalWithdrawn: usd(u.totalWithdrawnCents),
  status: u.status, notifyPayout: u.notifyPayout, link: u.link === "adult" ? "adult" : "mainstream",
});

async function dailyStats(db, uid, days) {
  const dates = Array.from({ length: days }, (_, i) => dayOf(new Date(Date.now() - (days - 1 - i) * 864e5)));
  const rows = await db.getMany(dates.map((d) => `stats/${uid}_${d}`));
  const byDate = Object.fromEntries(rows.map((r) => [r.date, r]));
  return dates.map((date) => ({ date, views: byDate[date]?.views || 0, countries: byDate[date]?.countries || {} }));
}

/* ---- Direct link: /go/CODE (first link) and /go/CODE/EXT (second link) ----
   EXT is a short random string that belongs to one user, so the path never says what the link is:
   people post the raw link, so it must read well. The visitor is sent to our Adsterra Smartlink with
   ?psid=CODE, so Adsterra can report the views per user.
   Each visitor IP counts at most once per 24 hours per link owner. Further visits are still sent on,
   but without the tag, so they earn the owner nothing. */
async function visit(request, env, ctx, code, ext) {
  const main = env.LINK_MAINSTREAM;
  if (!main) return Response.redirect(new URL("/", request.url).toString(), 302);
  const untagged = (link = "mainstream") => Response.redirect(destinationOf(env, link) || main, 302);

  const ua = request.headers.get("User-Agent") || "";
  const ip = request.headers.get("CF-Connecting-IP") || "";
  // Bots and link previews are sent on without the owner's tag, so they earn nothing
  if (request.method !== "GET" || !isCode(code) || !ua || !ip || /bot|crawl|spider|preview|curl|wget|headless/i.test(ua)) {
    return untagged();
  }

  try {
    const db = firestore(env);
    // Keyed hash, so raw IP addresses are never stored
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.IP_SALT),
      { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(ip));
    const hash = [...new Uint8Array(sig).slice(0, 12)].map((b) => b.toString(16).padStart(2, "0")).join("");

    const docs = await db.getMany(["codes/" + code, `visits/${code}_${hash}_1`, `visits/${code}_${hash}_2`]);
    const { owner, slot } = viewSlot(docs, code);
    // The second link only works with the owner's own EXT; anything else goes to the first link
    const link = owner && ext && owner.ext === ext ? "adult" : "mainstream";
    if (!owner || !slot) return untagged(link);          // unknown code, or this visitor already counted today

    const now = new Date(), day = dayOf(now);
    const country = /^[A-Z]{2}$/.test(request.cf?.country || "") ? request.cf.country : "ZZ";
    await db.commit([
      db.set(`visits/${code}_${hash}_${slot}`, { at: now, day, expireAt: new Date(now.getTime() + 48 * 36e5) }),
      db.count(`stats/${owner.uid}_${day}`, { uid: owner.uid, date: day }, ["views", "countries." + country]),
      stat(db, { linkViews: 1, ["linkCountries." + country]: 1 }, day),   // site-wide total for Analytics
    ]);
    return Response.redirect(`${destinationOf(env, link) || main}?psid=${code}`, 302);
  } catch (e) {
    console.error("visit:", e.message);                 // never block the visitor because of our own database
    return Response.redirect(`${main}?psid=${code}`, 302);
  }
}

/* ---- API for signed-in users ---- */
async function api(request, env, ctx, url) {
  const db = firestore(env);
  const path = url.pathname;
  const method = request.method;
  if (path.startsWith("/api/admin/")) return handleAdmin(request, env, db, url);
  if (path === "/api/hit") return handleHit(request, env, ctx, db, url);       // public page beacon (analytics)

  const token = (request.headers.get("Authorization") || "").replace(/^Bearer /, "");
  let auth;
  try { auth = await verifyIdToken(token, env.FIREBASE_PROJECT_ID); }
  catch { fail(401, "Please log in again"); }

  const route = `${method} ${path}`;
  const meta = { country: countryOf(request), device: parseUA(request.headers.get("User-Agent") || "").device };
  if (route === "POST /api/signup") {
    const { ref } = await body(request);
    return json(profile(await ensureUser(db, auth, ref, meta)));
  }

  const user = await ensureUser(db, auth, undefined, meta);
  if (user.status !== "active") fail(403, "This account is suspended");
  const me = "users/" + auth.uid;

  switch (route) {
    case "GET /api/me":
      return json(profile(user));

    case "PATCH /api/me": {
      const patch = await body(request);
      const changes = {};
      if (typeof patch.name === "string" && patch.name.trim().length >= 2) changes.name = patch.name.trim().slice(0, 40);
      if (typeof patch.notifyPayout === "boolean") changes.notifyPayout = patch.notifyPayout;
      if (Object.keys(changes).length) await db.commit([db.update(me, changes)]);
      return json({ ok: true });
    }

    case "GET /api/direct-link": {
      const [cpm, status] = await Promise.all([loadCpm(db), db.get("system/adsterraStatus")]);
      if (!user.ext) {                                    // accounts made before the second link existed
        user.ext = linkPiece(3, 4);
        await db.commit([db.update(me, { ext: user.ext }), db.update("codes/" + user.code, { ext: user.ext })]);
      }
      const view = (l) => ({
        url: l === "adult" ? `${url.origin}/go/${user.code}/${user.ext}` : `${url.origin}/go/${user.code}`,
        cpm: userCpm(cpm[l].avg),
      });
      const selected = user.link === "adult" ? "adult" : "mainstream";
      return json({
        url: view(selected).url, code: user.code, link: selected, cpm: view(selected).cpm,
        links: { mainstream: view("mainstream"), adult: view("adult") },
        updatedAt: status?.ok ? status.at : null,
      });
    }

    case "PUT /api/direct-link": {
      const { link } = await body(request);
      if (!LINKS.includes(link)) fail(400, "Unknown link type");
      await db.commit([db.update(me, { link })]);
      return json({ ok: true, link });
    }

    case "GET /api/stats/series": {
      const days = Math.min(Math.max(parseInt(url.searchParams.get("days"), 10) || 30, 1), 30);
      const dates = Array.from({ length: days }, (_, i) => dayOf(new Date(Date.now() - (days - 1 - i) * 864e5)));
      return json(await userSeries(db, user.code, dates));
    }

    case "GET /api/stats/countries": {
      // Real impressions and real money per country, from the day documents the Adsterra sync stores.
      // No CPM is sent to the browser.
      const dates = Array.from({ length: 30 }, (_, i) => dayOf(new Date(Date.now() - (29 - i) * 864e5)));
      const docs = await db.getMany(dates.flatMap((d) => LINKS.map((l) => `adstats/${user.code}_${d}_${l}`)));
      const totals = {};
      const add = (c, views, micro) => {
        const t = (totals[c] = totals[c] || { views: 0, micro: 0 });
        t.views += views; t.micro += micro;
      };
      for (const d of docs) {
        if (d.countries) for (const [c, v] of Object.entries(d.countries)) add(c, v.i || 0, v.m || 0);
        else add("ZZ", d.impressions || 0, d.earnedMicro || 0);        // a day that is not split by country yet
      }
      const names = new Intl.DisplayNames(["en"], { type: "region" });
      const nameOf = (c) => { if (c === "ZZ") return "Unknown"; try { return names.of(c); } catch { return c; } };
      return json(Object.entries(totals)
        .filter(([, t]) => t.views > 0)
        .sort((a, b) => b[1].views - a[1].views || b[1].micro - a[1].micro)
        .slice(0, 10)
        .map(([code, t]) => ({ code, name: nameOf(code), views: t.views, est: t.micro / 1e6 })));
    }

    case "GET /api/activity": {
      const rows = await db.newest(me, "activity", "at");
      return json(rows.map((a) => ({ type: a.type, label: a.label, amount: usd(a.amountCents), at: a.at })));
    }

    case "GET /api/referrals": {
      const friends = await db.where("users", "referredBy", auth.uid);
      return json({
        link: `${url.origin}/r/${user.code}`,
        rate: COMMISSION_RATE,
        list: friends.map((f) => ({
          name: f.email[0] + "***" + f.email.split("@")[0].slice(-1),
          joined: String(f.createdAt).slice(0, 10),
          earnedYou: usd(f.commissionPaidCents || 0),
          status: f.status === "active" ? "active" : "inactive",
        })),
      });
    }

    case "GET /api/withdrawals": {
      const rows = await db.where("withdrawals", "uid", auth.uid);
      rows.sort((a, b) => String(b.at).localeCompare(String(a.at)));
      return json(rows.map(withdrawalRow));
    }

    case "POST /api/withdrawals": {
      if (!auth.verified) fail(403, "Verify your email first (check your inbox), then log in again");
      const { network, address, amount } = await body(request);
      const net = Object.hasOwn(NETWORKS, network) ? NETWORKS[network] : fail(400, "Unknown network");
      if (typeof address !== "string" || !net.pattern.test(address)) fail(400, "Invalid wallet address");
      const cents = Math.round(Number(amount) * 100);
      if (!Number.isSafeInteger(cents) || cents < MIN_WITHDRAWAL) fail(400, "Minimum withdrawal is $10.00");

      await db.transaction(async (tx) => {
        const u = await db.get(me, tx);
        if (u.pendingWithdrawal) fail(409, "You already have a pending withdrawal");
        if (cents > u.balanceCents) fail(400, "Amount is higher than your balance");
        const wid = id(), now = new Date();
        return {
          writes: [
            db.update(me, { balanceCents: u.balanceCents - cents, pendingWithdrawal: wid }),
            db.create("withdrawals/" + wid, {
              uid: auth.uid, email: u.email, network, address,
              amountCents: cents, feeCents: net.fee, status: "pending", at: now,
            }),
            db.create(`${me}/activity/${wid}`,
              { type: "withdrawal", label: net.label + " withdrawal", amountCents: -cents, at: now }),
            stat(db, { withdrawals: 1, withdrawalCents: cents }),
          ],
        };
      });
      return json({ ok: true });
    }

    case "GET /api/payout-wallet":
      return json(user.wallet);

    case "PUT /api/payout-wallet": {
      const { network, address } = await body(request);
      if (!Object.hasOwn(NETWORKS, network) || typeof address !== "string" || !NETWORKS[network].pattern.test(address)) {
        fail(400, "Invalid wallet address");
      }
      await db.commit([db.update(me, { wallet: { network, address } })]);
      return json({ ok: true });
    }

    case "DELETE /api/payout-wallet":
      await db.commit([db.update(me, { wallet: null })]);
      return json({ ok: true });
  }
  fail(404, "Not found");
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    const go = url.pathname.match(/^\/go\/([^/]+)(?:\/([^/]+))?$/);
    if (go) return visit(request, env, ctx, go[1], go[2]);

    const invite = url.pathname.match(/^\/r\/([^/]+)$/);
    if (invite) {
      const to = new URL("/signup.html", url);
      if (isCode(invite[1])) to.searchParams.set("ref", invite[1]);
      return Response.redirect(to.toString(), 302);
    }

    if (url.pathname.startsWith("/api/")) {
      try {
        return await api(request, env, ctx, url);
      } catch (e) {
        if (e instanceof HttpError) return json({ error: e.message }, e.status);
        console.error(e.stack || e.message);
        return json({ error: "Something went wrong. Please try again." }, 500);
      }
    }
    return env.ASSETS.fetch(request);
  },

  // Runs on the cron schedule in wrangler.toml: pulls Adsterra's numbers and credits the users.
  // Once an hour (first 5 minutes) it also re-checks the last 7 days and refreshes the country CPMs.
  async scheduled(event, env, ctx) {
    const sweep = new Date(event.scheduledTime).getUTCMinutes() < 5;
    ctx.waitUntil(syncAdsterra(env, firestore(env), { sweep }));
  },
};
