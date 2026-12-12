// Adsterra: reads our Smartlink stats and turns them into user earnings.
//
// How it works
//  - /go/CODE sends the visitor to our Adsterra Smartlink with ?psid=CODE (the owner's code).
//  - Every few minutes the Worker asks Adsterra for the impressions and CPM of each psid, per day.
//  - earned = impressions x CPM / 1000 x USER_SHARE. It is recomputed from Adsterra's totals each time,
//    so a run can be repeated safely and a later Adsterra correction is picked up.
//  - Money moves in whole cents; the leftover fraction is carried in micro-dollars so tiny earners still add up.
import { id, isCode, dayOf } from "./lib.js";

export const USER_SHARE = 0.60;          // the user keeps 60% of what Adsterra pays us
export const COMMISSION_RATE = 0.05;     // the inviter gets 5% on top (it does not reduce the invited user)
export const LINKS = ["mainstream", "adult"];

const API = "https://api3.adsterratools.com/publisher/stats.json";
const MICRO = 1e6;                       // 1 USD = 1,000,000 micro
const CENT = 10000;                      // 1 cent = 10,000 micro
const LOCK_MS = 4 * 60 * 1000;
const CHUNK = 100;                       // documents per read, and users per atomic write

export const placementOf = (env, link) => (link === "adult" ? env.ADSTERRA_PLACEMENT_ADULT : env.ADSTERRA_PLACEMENT_MAINSTREAM);
export const destinationOf = (env, link) => (link === "adult" ? env.LINK_ADULT : env.LINK_MAINSTREAM);

/* ---- Visit limit: a visitor IP counts at most VIEW_LIMIT times per link owner in any 24 hours ---- */
export const VIEW_LIMIT = 2;
export const VIEW_WINDOW_MS = 24 * 60 * 60 * 1000;

// docs = what we read for this visit: the code's owner document and the visitor's two marker slots.
// Returns { owner, slot }: slot is "1" or "2" when this visit counts, or null when the limit is reached.
export function viewSlot(docs, code, now = Date.now()) {
  const owner = docs.find((d) => d.id === code && d.uid) || null;
  const live = docs.filter((d) => d.id !== code && d.at && Date.parse(d.at) > now - VIEW_WINDOW_MS);
  if (!owner || live.length >= VIEW_LIMIT) return { owner, slot: null };
  const used = new Set(live.map((d) => d.id.slice(-1)));
  return { owner, slot: used.has("1") ? "2" : "1" };
}

/* ---- Adsterra Publisher API ---- */
async function pull(env, link, start, finish, groupBy) {
  const q = new URLSearchParams({
    domain: env.ADSTERRA_DOMAIN, placement: placementOf(env, link), start_date: start, finish_date: finish,
  });
  for (const g of groupBy) q.append("group_by[]", g);
  const res = await fetch(`${API}?${q}`, { headers: { "X-API-Key": env.ADSTERRA_API_KEY, Accept: "application/json" } });
  if (!res.ok) throw new Error(`Adsterra ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const items = Array.isArray(data.items) ? data.items : [];
  if (data.itemCount && data.itemCount > items.length) {
    console.error(`Adsterra returned ${items.length} of ${data.itemCount} rows. Paging is not handled yet.`);
  }
  return { items, updatedAt: data.dbLastUpdateTime || null };
}

const days = (n) => Array.from({ length: n }, (_, i) => dayOf(new Date(Date.now() - i * 864e5)));
const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, (i + 1) * n));

// Country names -> 2-letter codes (in case Adsterra sends names instead of codes)
let nameToCode;
function countryCode(v) {
  if (typeof v !== "string") return "ZZ";
  if (/^[A-Za-z]{2}$/.test(v)) return v.toUpperCase();
  if (!nameToCode) {
    nameToCode = {};
    const names = new Intl.DisplayNames(["en"], { type: "region" });
    for (let a = 65; a < 91; a++) for (let b = 65; b < 91; b++) {
      const c = String.fromCharCode(a, b);
      const n = names.of(c);
      if (n && n !== c) nameToCode[n.toLowerCase()] = c;
    }
  }
  return nameToCode[v.toLowerCase()] || "ZZ";
}

/* ---- One lock so two runs never overlap ---- */
async function takeLock(db) {
  return db.transaction(async (tx) => {
    const l = await db.get("system/adsterraLock", tx);
    const now = Date.now();
    if (l && l.until > now) return { result: false };
    return { writes: [db.set("system/adsterraLock", { until: now + LOCK_MS })], result: true };
  });
}

/* ---- The sync ---- */
export async function syncAdsterra(env, db, { sweep = false } = {}) {
  if (!env.ADSTERRA_API_KEY) return { skipped: "ADSTERRA_API_KEY is not set" };
  if (!(await takeLock(db))) return { skipped: "another run is in progress" };

  const status = { at: new Date(), ok: false, rows: 0, credited: 0 };
  try {
    const now = new Date();
    const range = sweep ? days(7) : now.getUTCHours() < 2 ? days(2) : days(1);

    // 1. Pull Adsterra: per-user rows and the day total (used as a safety cap)
    const rows = [];                                    // { code, date, link, impressions, clicks, cpm, earnedMicro }
    for (const link of LINKS) {
      for (const date of range) {
        const [bySub, total] = await Promise.all([
          pull(env, link, date, date, ["placement_sub_id"]),
          pull(env, link, date, date, ["date"]),
        ]);
        if (bySub.updatedAt) status.adsterraUpdatedAt = bySub.updatedAt;
        const day = bySub.items
          .filter((r) => isCode(r.placement_sub_id) && Number(r.impression) > 0)
          .map((r) => {
            const impressions = Math.round(Number(r.impression));
            const cpm = Number(r.cpm) || 0;
            return { code: r.placement_sub_id, date, link, impressions, clicks: Math.round(Number(r.clicks) || 0), cpm, gross: impressions * cpm / 1000 };
          });
        // Never credit more than Adsterra says it paid for the day (small allowance for its rounding)
        const sum = day.reduce((a, r) => a + r.gross, 0);
        const paid = Number(total.items[0]?.revenue) || 0;
        const cap = paid * 1.01 + 0.002;
        const scale = sum > cap && sum > 0 ? cap / sum : 1;
        for (const r of day) rows.push({ ...r, earnedMicro: Math.round(r.gross * scale * USER_SHARE * MICRO) });
      }
    }
    status.rows = rows.length;

    // 2. Compare with what we stored last time; keep only rows that changed
    const key = (r) => `adstats/${r.code}_${r.date}_${r.link}`;
    const prev = new Map();
    for (const part of chunks(rows, CHUNK)) {
      for (const d of await db.getMany(part.map(key))) prev.set("adstats/" + d.id, d);
    }
    const changed = rows.filter((r) => {
      const p = prev.get(key(r));
      return !p || p.earnedMicro !== r.earnedMicro || p.impressions !== r.impressions;
    });

    // 3. Find the owner of each code
    const uidOf = new Map();
    const unknown = [];
    for (const r of changed) {
      const p = prev.get(key(r));
      if (p?.uid) uidOf.set(r.code, p.uid); else if (!unknown.includes(r.code)) unknown.push(r.code);
    }
    for (const part of chunks(unknown, CHUNK)) {
      for (const c of await db.getMany(part.map((c) => "codes/" + c))) uidOf.set(c.id, c.uid);
    }

    // 4. Group by user, then load the users (and their inviters)
    const byUser = new Map();                           // uid -> [rows]
    for (const r of changed) {
      const uid = uidOf.get(r.code);
      if (!uid) continue;
      if (!byUser.has(uid)) byUser.set(uid, []);
      byUser.get(uid).push({ ...r, uid });
    }
    const users = new Map();
    for (const part of chunks([...byUser.keys()], CHUNK)) {
      for (const u of await db.getMany(part.map((u) => "users/" + u))) users.set(u.id, u);
    }

    const inviterIds = [...new Set([...users.values()].map((u) => u.referredBy).filter(Boolean))];
    const inviters = new Set();
    for (const part of chunks(inviterIds, CHUNK)) {
      for (const u of await db.getMany(part.map((x) => "users/" + x))) inviters.add(u.id);
    }

    // 5. Build one atomic write per user: day documents + balance + inviter commission
    const batches = [];
    for (const [uid, list] of byUser) {
      const u = users.get(uid);
      if (!u || u.status !== "active") continue;        // suspended accounts earn nothing
      const delta = list.reduce((a, r) => a + r.earnedMicro - (prev.get(key(r))?.earnedMicro || 0), 0);

      // Earnings may go down if Adsterra corrects a figure. The balance never drops: the difference is
      // taken out of the next earnings instead.
      const total = (u.adCarryMicro || 0) + delta;
      const cents = Math.max(0, Math.floor(total / CENT));
      const carry = total - cents * CENT;

      const commDelta = Math.round(Math.max(0, delta) * COMMISSION_RATE);
      const commTotal = (u.commCarryMicro || 0) + commDelta;
      const paysInviter = u.referredBy && inviters.has(u.referredBy);
      const commCents = paysInviter ? Math.floor(commTotal / CENT) : 0;
      const commCarry = paysInviter ? commTotal - commCents * CENT : 0;

      const writes = list.map((r) => db.set(key(r), {
        uid, code: r.code, date: r.date, link: r.link, impressions: r.impressions, clicks: r.clicks,
        cpm: r.cpm, earnedMicro: r.earnedMicro, updatedAt: now,
      }));
      writes.push(db.inc("users/" + uid, { adCarryMicro: carry, commCarryMicro: commCarry },
        { ...(cents ? { balanceCents: cents, totalEarnedCents: cents } : {}), ...(commCents ? { commissionPaidCents: commCents } : {}) },
        { mustExist: true }));
      if (commCents) {
        writes.push(db.inc("users/" + u.referredBy, {}, { balanceCents: commCents, totalEarnedCents: commCents, referralEarnedCents: commCents }, { mustExist: true }));
      }
      batches.push({ writes, cents: cents + commCents });
    }

    // Each batch is all-or-nothing. A failed one is NOT retried here (a retry could pay twice if the first
    // attempt actually went through); the next run recomputes it from the stored day documents.
    let failed = 0;
    for (const part of chunks(batches, 5)) {
      const results = await Promise.allSettled(part.map((b) => db.commit(b.writes)));
      results.forEach((res, i) => {
        if (res.status === "fulfilled") status.credited += part[i].cents;
        else { failed++; console.error("Adsterra credit failed:", res.reason?.message); }
      });
    }
    status.failed = failed;

    // 6. Once an hour, refresh the "CPM by country" table for each link
    if (sweep) {
      for (const link of LINKS) {
        const { items } = await pull(env, link, days(7)[6], days(1)[0], ["country"]);
        const map = {};
        let revenue = 0, impressions = 0;
        for (const r of items) {
          const imp = Number(r.impression) || 0, rev = Number(r.revenue) || 0;
          revenue += rev; impressions += imp;
          if (imp >= 100) {
            const code = countryCode(r.country);
            map[code] = { cpm: +(rev / imp * 1000).toFixed(2), impressions: imp };
          }
        }
        await db.commit([db.set("system/cpm_" + link, {
          countries: map, avg: impressions ? +(revenue / impressions * 1000).toFixed(2) : 0, at: now,
        })]);
      }
    }
    status.ok = true;
  } catch (e) {
    status.error = String(e.message || e).slice(0, 500);
    console.error("Adsterra sync:", status.error);
  } finally {
    await db.commit([db.set("system/adsterraStatus", status), db.set("system/adsterraLock", { until: 0 })]).catch(() => {});
  }
  return status;
}

/* ---- Read side, used by the API ---- */
export async function loadCpm(db) {
  const docs = await db.getMany(LINKS.map((l) => "system/cpm_" + l));
  const out = {};
  for (const l of LINKS) {
    const d = docs.find((x) => x.id === "cpm_" + l);
    out[l] = d ? { countries: d.countries || {}, avg: d.avg || 0 } : { countries: {}, avg: 0 };
  }
  return out;
}

// What the user earns per 1,000 views: Adsterra's CPM x the user's share
export const userCpm = (cpm) => +(cpm * USER_SHARE).toFixed(2);

// Daily numbers for one user, oldest first, one row per day (both links added together)
export async function userSeries(db, code, dayList) {
  const paths = dayList.flatMap((d) => LINKS.map((l) => `adstats/${code}_${d}_${l}`));
  const found = new Map();
  for (const part of chunks(paths, 100)) for (const d of await db.getMany(part)) found.set(d.id, d);
  return dayList.map((date) => {
    let views = 0, micro = 0;
    for (const l of LINKS) {
      const d = found.get(`${code}_${date}_${l}`);
      if (d) { views += d.impressions || 0; micro += d.earnedMicro || 0; }
    }
    return { date, views, earned: +(micro / MICRO).toFixed(4) };
  });
}
