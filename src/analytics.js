// Site analytics: visitors, page views, online now, signups, countries, devices, sources.
//
// How it stays cheap and private
//  - Everything is stored as DAILY COUNTERS in analytics/{day}_{shard}. No per-visit log is kept.
//    (4 shards per day, because one Firestore document can only take about 1 write per second.)
//  - "Unique" is decided with small marker documents (avisits, apv, adau). Creating a marker that
//    already exists fails with 409, and that failure is what stops a second count.
//    Markers carry expireAt, so a Firestore TTL policy deletes them (see ANALYTICS.md).
//  - Raw IP addresses are never stored. Visitors are identified by a keyed hash (IP_SALT).
//  - Returning visitors need a first-party cookie (fm_vid: a random ID plus the first day seen).
//    No cookie is set when the browser sends Do Not Track / Global Privacy Control,
//    or when the ANALYTICS_COOKIE variable is "off".
import { verifyIdToken } from "./google.js";
import { json, dayOf, id, usd } from "./lib.js";

export const SHARDS = 4;
const ONLINE_SECONDS = 180;                 // "online" = seen in the last 3 minutes
const COOKIE = "fm_vid";
const COOKIE_DAYS = 400;                    // the longest lifetime browsers allow
const PAGES = ["home", "login", "signup", "invite", "dashboard", "ptp", "cashout", "profile", "settings"];
const BOT = /bot|crawl|spider|preview|curl|wget|headless|lighthouse|pingdom|uptime|monitor|slurp/i;

// Traffic-watch thresholds (views on one Direct Link today)
const SPIKE_MIN = 100, SPIKE_TIMES = 5, UNKNOWN_MIN = 50, UNKNOWN_SHARE = 0.3, NEW_ACCOUNT_MIN = 100;

/* ---------- small helpers ---------- */
const encoder = new TextEncoder();
let hmacKey = null;
async function hmac(env, text) {
  hmacKey ||= await crypto.subtle.importKey("raw", encoder.encode(env.IP_SALT),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", hmacKey, encoder.encode(text)));
  return [...sig.slice(0, 12)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Safe Firestore field name: a-z, 0-9, underscore, never starting with a digit
const key = (s, max = 32) => {
  let k = String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, max);
  if (/^[0-9]/.test(k)) k = "x" + k;
  return k;
};
const hoursFromNow = (h) => new Date(Date.now() + h * 36e5);
const isDay = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const lastDays = (n) => Array.from({ length: n }, (_, i) => dayOf(new Date(Date.now() - (n - 1 - i) * 864e5)));

/* One counter write for a day. amounts: { visitors: 1, "countries.GH": 1, withdrawalCents: 500 } */
export const stat = (db, amounts, day = dayOf()) =>
  db.inc(`analytics/${day}_${Math.floor(Math.random() * SHARDS)}`, { day }, amounts);

export const countryOf = (request) =>
  /^[A-Z]{2}$/.test(request.cf?.country || "") ? request.cf.country : "ZZ";

/* ---------- device, browser, OS ---------- */
export function parseUA(ua = "", touchPoints = 0) {
  const os =
    /Windows Phone/i.test(ua) ? "windows"
    : /Android/i.test(ua) ? "android"
    : /iPhone|iPad|iPod/i.test(ua) ? "ios"
    : /Macintosh|Mac OS X/i.test(ua) ? (touchPoints > 1 ? "ios" : "macos")   // iPadOS pretends to be a Mac
    : /CrOS/i.test(ua) ? "chromeos"
    : /Windows/i.test(ua) ? "windows"
    : /Linux|X11/i.test(ua) ? "linux" : "other";
  const tablet = /iPad|Tablet|PlayBook|Kindle|Silk/i.test(ua)
    || (/Android/i.test(ua) && !/Mobile/i.test(ua))
    || (/Macintosh/i.test(ua) && touchPoints > 1);
  const phone = /Mobi|iPhone|iPod|Windows Phone|Opera Mini/i.test(ua) || os === "android";
  const device = tablet ? "tablet" : phone ? "mobile" : "desktop";
  const browser =
    /FBAN|FBAV|FB_IAB/i.test(ua) ? "facebook_app"
    : /Instagram/i.test(ua) ? "instagram_app"
    : /TikTok|musical_ly|BytedanceWebview/i.test(ua) ? "tiktok_app"
    : /; wv\)/i.test(ua) ? "webview"
    : /Edg(e|A|iOS)?\//.test(ua) ? "edge"
    : /OPR\/|OPT\/|Opera/i.test(ua) ? "opera"
    : /SamsungBrowser/i.test(ua) ? "samsung"
    : /UCBrowser/i.test(ua) ? "uc"
    : /Firefox|FxiOS/i.test(ua) ? "firefox"
    : /Chrome|CriOS|Chromium/i.test(ua) ? "chrome"
    : /Safari/i.test(ua) ? "safari" : "other";
  return { device, browser, os };
}

/* ---------- where the visitor came from ---------- */
const SOURCES = [
  [/(^|\.)google\./, "google"], [/(^|\.)bing\.com$/, "bing"], [/(^|\.)duckduckgo\.com$/, "duckduckgo"],
  [/(^|\.)yahoo\./, "yahoo"],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, "facebook"], [/(^|\.)instagram\.com$/, "instagram"],
  [/(^|\.)(twitter\.com|t\.co|x\.com)$/, "x"], [/(^|\.)(youtube\.com|youtu\.be)$/, "youtube"],
  [/(^|\.)tiktok\.com$/, "tiktok"], [/(^|\.)(whatsapp\.com|wa\.me)$/, "whatsapp"],
  [/(^|\.)(t\.me|telegram\.org)$/, "telegram"], [/(^|\.)reddit\.com$/, "reddit"],
  [/(^|\.)linkedin\.com$/, "linkedin"],
];
export function sourceOf({ ref, utm, inv }, ownHost) {
  if (inv) return "invite";                                  // came with a referral code
  if (utm) { const k = key(utm, 24); if (k) return k; }
  let url;
  try { url = new URL(String(ref || "").slice(0, 300)); } catch { return "direct"; }
  if (url.protocol !== "https:" && url.protocol !== "http:") return "app";
  const host = url.hostname.replace(/^www\./, "");
  if (!host || host === String(ownHost).replace(/^www\./, "")) return "direct";
  for (const [re, name] of SOURCES) if (re.test(host)) return name;
  return key(host, 40) || "other";
}

/* ---------- POST /api/hit : the page beacon ---------- */
const noContent = (headers) => new Response(null, { status: 204, headers });

export function handleHit(request, env, ctx, db, url) {
  if (request.method !== "POST") return noContent();
  // Only our own pages may report (cross-site posts are ignored)
  const origin = request.headers.get("Origin");
  if ((origin && origin !== url.origin) || request.headers.get("Sec-Fetch-Site") === "cross-site") return noContent();
  const ua = request.headers.get("User-Agent") || "";
  if (!ua || BOT.test(ua) || Number(request.headers.get("Content-Length") || 0) > 2000) return noContent();

  return (async () => {
    const b = await request.json().catch(() => null);
    if (!b || typeof b !== "object") return noContent();

    const day = dayOf();
    const kind = b.kind === "ping" ? "ping" : "view";
    const page = PAGES.includes(b.page) ? b.page : "other";
    const country = countryOf(request);
    const tp = Math.min(Math.max(Number(b.tp) || 0, 0), 20);
    const agent = parseUA(ua, tp);

    // Visitor identity: a first-party cookie, unless the person opted out of tracking
    const cookiesOn = env.ANALYTICS_COOKIE !== "off" && b.dnt !== 1;
    const found = cookiesOn && (request.headers.get("Cookie") || "").match(new RegExp(`(?:^|;\\s*)${COOKIE}=(\\d{4}-\\d{2}-\\d{2})\\.([a-z0-9]{16})`));
    const firstDay = found && isDay(found[1]) && found[1] <= day ? found[1] : day;
    const rand = found ? found[2] : id(16);
    const returning = !!found && firstDay < day;
    const ip = request.headers.get("CF-Connecting-IP") || "";
    const identity = cookiesOn ? `v|${firstDay}.${rand}|${day}` : `ip|${ip}|${ua}|${day}`;

    ctx.waitUntil(record({
      env, db, request, day, kind, page, country, agent, returning, identity,
      pwa: b.pwa === 1, source: sourceOf({ ref: b.ref, utm: b.utm, inv: b.inv === 1 }, url.hostname),
    }).catch((e) => console.error("analytics:", e.message)));

    const headers = new Headers();
    if (cookiesOn) {
      headers.append("Set-Cookie", `${COOKIE}=${firstDay}.${rand}; Max-Age=${COOKIE_DAYS * 86400}; Path=/; Secure; HttpOnly; SameSite=Lax`);
    }
    return noContent(headers);
  })();
}

// Runs after the response has been sent
async function record(c) {
  const { env, db, day } = c;
  const vh = await hmac(env, c.identity);
  const header = c.request.headers.get("Authorization") || "";
  let member = null;
  if (header.startsWith("Bearer ")) {
    try { member = await verifyIdToken(header.slice(7), env.FIREBASE_PROJECT_ID); } catch { /* treated as a guest */ }
  }
  const now = new Date();
  const seen = { seen: now, page: c.page, country: c.country, device: c.agent.device, expireAt: hoursFromNow(24) };

  // 1. Presence ("online now")
  await db.commit([db.set(member ? `presence/${member.uid}` : `presenceGuests/${vh}`, seen)]);
  if (c.kind === "ping") return;

  // 2. One count per visitor per day, with the breakdowns (country, device, browser, OS, source)
  const counts = {
    visitors: 1, [c.returning ? "returningVisitors" : "newVisitors"]: 1,
    ["countries." + c.country]: 1, ["devices." + c.agent.device]: 1,
    ["browsers." + c.agent.browser]: 1, ["os." + c.agent.os]: 1, ["sources." + c.source]: 1,
  };
  if (c.pwa) counts.pwaVisitors = 1;
  await once(db, `avisits/${day}_${vh}`, stat(db, counts, day));

  // 3. Page views, plus one count per visitor per page per day (for the signup funnel)
  const views = { pageviews: 1, ["pages." + c.page]: 1 };
  const fresh = await once(db, `apv/${day}_${vh}_${c.page}`, stat(db, { ...views, ["pageVisitors." + c.page]: 1 }, day));
  if (!fresh) await db.commit([stat(db, views, day)]);

  // 4. Daily active members, and when each member was last seen
  if (member && await once(db, `adau/${day}_${member.uid}`, stat(db, { activeUsers: 1 }, day))) {
    await db.commit([db.update("users/" + member.uid, { lastSeen: day })]).catch(() => {});
  }
}

// Creates a marker and applies the write in one commit. A 409 means "already counted": returns false.
async function once(db, markerPath, write) {
  try {
    await db.commit([db.create(markerPath, { day: markerPath.slice(markerPath.indexOf("/") + 1, markerPath.indexOf("/") + 11), expireAt: hoursFromNow(48) }), write]);
    return true;
  } catch (e) {
    if (e.status === 409) return false;
    throw e;
  }
}

/* ---------- Reports for the admin page ---------- */
export async function online(db) {
  const recent = [{ field: "seen", op: "GREATER_THAN_OR_EQUAL", value: new Date(Date.now() - ONLINE_SECONDS * 1000) }];
  const [m, g] = await Promise.all([
    db.aggregate("presence", recent, { n: "count" }),
    db.aggregate("presenceGuests", recent, { n: "count" }),
  ]);
  return { members: m.n, guests: g.n, windowSeconds: ONLINE_SECONDS };
}

const SCALARS = ["visitors", "newVisitors", "returningVisitors", "pwaVisitors", "pageviews", "signups", "signupsReferred",
  "signupsOrganic", "linkViews", "activeUsers", "withdrawals", "withdrawalCents", "withdrawalsPaid", "paidCents", "withdrawalsRejected"];
const MAPS = ["countries", "devices", "browsers", "os", "sources", "pages", "pageVisitors", "linkCountries", "signupCountries", "signupDevices"];

async function readMany(db, paths) {
  const chunks = [];
  for (let i = 0; i < paths.length; i += 100) chunks.push(db.getMany(paths.slice(i, i + 100)));
  return (await Promise.all(chunks)).flat();
}
function addCounts(into, from = {}) {
  for (const [k, v] of Object.entries(from)) if (typeof v === "number") into[k] = (into[k] || 0) + v;
}
const top = (obj = {}, n) => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, n);

const cache = new Map();                                    // 60 seconds, so refresh clicks stay cheap
export async function analyticsReport(db, days) {
  days = [7, 30, 90].includes(days) ? days : 30;
  let hit = cache.get(days);
  if (!hit || Date.now() - hit.at > 60000) {
    hit = { at: Date.now(), data: await build(db, days) };
    cache.set(days, hit);
  }
  return { ...hit.data, online: await online(db) };
}

async function build(db, days) {
  const dates = lastDays(days);
  const rows = await readMany(db, dates.flatMap((d) => Array.from({ length: SHARDS }, (_, i) => `analytics/${d}_${i}`)));

  // Add the shards of each day together
  const perDay = {};
  for (const r of rows) {
    const d = (perDay[r.day || r.id.slice(0, 10)] ||= { maps: {} });
    for (const f of SCALARS) d[f] = (d[f] || 0) + (r[f] || 0);
    for (const m of MAPS) addCounts((d.maps[m] ||= {}), r[m]);
  }

  const series = dates.map((date) => {
    const d = perDay[date] || {};
    const row = { date };
    for (const f of SCALARS) row[f] = d[f] || 0;
    row.withdrawalUsd = usd(row.withdrawalCents);
    row.paidUsd = usd(row.paidCents);
    return row;
  });
  const totals = Object.fromEntries(SCALARS.map((f) => [f, series.reduce((n, r) => n + r[f], 0)]));
  totals.withdrawalUsd = usd(totals.withdrawalCents);
  totals.paidUsd = usd(totals.paidCents);
  const maps = Object.fromEntries(MAPS.map((m) => [m, {}]));
  for (const d of Object.values(perDay)) for (const m of MAPS) addCounts(maps[m], d.maps[m]);

  const names = new Intl.DisplayNames(["en"], { type: "region" });
  const codes = new Set([...Object.keys(maps.countries), ...Object.keys(maps.linkCountries), ...Object.keys(maps.signupCountries)]);
  const countries = [...codes].map((code) => ({
    code, name: code === "ZZ" ? "Unknown" : (() => { try { return names.of(code); } catch { return code; } })(),
    visitors: maps.countries[code] || 0, linkViews: maps.linkCountries[code] || 0, signups: maps.signupCountries[code] || 0,
  })).sort((a, b) => b.visitors - a.visitors || b.linkViews - a.linkViews || b.signups - a.signups).slice(0, 15);

  const list = (obj, n) => top(obj, n).map(([name, count]) => ({ name, count }));
  const devices = ["mobile", "desktop", "tablet"].map((name) => ({ name, count: maps.devices[name] || 0, signups: maps.signupDevices[name] || 0 }));
  const pages = Object.keys({ ...maps.pages, ...maps.pageVisitors }).map((name) => ({ name, views: maps.pages[name] || 0, visitors: maps.pageVisitors[name] || 0 }))
    .sort((a, b) => b.views - a.views);

  const funnel = [
    { label: "Visitors", count: totals.visitors },
    { label: "Opened the signup page", count: maps.pageVisitors.signup || 0 },
    { label: "Signed up", count: totals.signups },
    { label: "Requested a withdrawal", count: totals.withdrawals },
    { label: "Withdrawal paid", count: totals.withdrawalsPaid },
  ];

  const weekAgo = dayOf(new Date(Date.now() - 6 * 864e5)), monthAgo = dayOf(new Date(Date.now() - 29 * 864e5));
  const [week, month, earners, inviters, watch] = await Promise.all([
    db.aggregate("users", [{ field: "lastSeen", op: "GREATER_THAN_OR_EQUAL", value: weekAgo }], { n: "count" }),
    db.aggregate("users", [{ field: "lastSeen", op: "GREATER_THAN_OR_EQUAL", value: monthAgo }], { n: "count" }),
    db.query("users", { orderBy: "totalEarnedCents", limit: 10 }),
    db.query("users", { orderBy: "referralCount", limit: 10 }),
    trafficWatch(db),
  ]);

  return {
    days, generatedAt: new Date().toISOString(),
    series, totals,
    returningRate: totals.visitors ? totals.returningVisitors / totals.visitors : 0,
    active: { today: series[series.length - 1].activeUsers, week: week.n, month: month.n },
    countries, devices, browsers: list(maps.browsers, 8), os: list(maps.os, 8), sources: list(maps.sources, 10), pages, funnel,
    earners: earners.map((u) => ({ uid: u.id, email: u.email, amount: usd(u.totalEarnedCents) })),
    inviters: inviters.filter((u) => u.referralCount > 0).map((u) => ({ uid: u.id, email: u.email, count: u.referralCount })),
    watch,
  };
}

/* ---------- Traffic watch: Direct Links with odd traffic today ---------- */
async function trafficWatch(db) {
  const rows = await db.where("stats", "date", dayOf(), 200);
  const busiest = rows.filter((r) => r.uid).sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 10);
  if (!busiest.length) return [];

  const before = Array.from({ length: 6 }, (_, i) => dayOf(new Date(Date.now() - (i + 1) * 864e5)));
  const [users, history] = await Promise.all([
    readMany(db, busiest.map((r) => "users/" + r.uid)),
    readMany(db, busiest.flatMap((r) => before.map((d) => `stats/${r.uid}_${d}`))),
  ]);
  const byId = Object.fromEntries(users.map((u) => [u.id, u]));
  const earlier = {};
  for (const h of history) earlier[h.uid] = (earlier[h.uid] || 0) + (h.views || 0);

  return busiest.map((r) => {
    const views = r.views || 0, average = (earlier[r.uid] || 0) / 6, unknown = (r.countries || {}).ZZ || 0, u = byId[r.uid];
    const reasons = [];
    if (views >= SPIKE_MIN && views >= SPIKE_TIMES * Math.max(average, 1)) reasons.push(`${views} views today, usually about ${Math.round(average)} a day`);
    if (views >= UNKNOWN_MIN && unknown / views >= UNKNOWN_SHARE) reasons.push(`${Math.round(unknown / views * 100)}% of views have no country (VPN or proxy?)`);
    if (u && views >= NEW_ACCOUNT_MIN && Date.now() - Date.parse(u.createdAt) < 48 * 36e5) reasons.push("Account is less than 48 hours old");
    return { uid: r.uid, email: u ? u.email : "", views, reasons };
  }).sort((a, b) => b.reasons.length - a.reasons.length || b.views - a.views);
}
