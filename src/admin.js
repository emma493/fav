// Admin API: every route here lives under /api/admin/* and is for you only.
import { handleAuth, fullAdmin } from "./adminauth.js";
import { fail, json, usd, dayOf, id, isCode, body, withdrawalRow } from "./lib.js";
import { analyticsReport, online, stat } from "./analytics.js";
import { syncAdsterra } from "./adsterra.js";

const MAX_ADJUST_CENTS = 100000;     // one adjustment can move at most $1,000
const LIST_LIMIT = 100;
const STATUSES = ["pending", "paid", "rejected"];

/* ---- Who is allowed in ---- */
const encoder = new TextEncoder();
function sameSecret(a, b) {
  const x = encoder.encode(a), y = encoder.encode(b);
  return x.length === y.length && crypto.subtle.timingSafeEqual(x, y);
}

// Two ways in: (1) the admin session cookie (password + Google Authenticator, see adminauth.js),
// or (2) the ADMIN_KEY header (for curl, a backup).
async function adminAuth(request, env, db) {
  const key = request.headers.get("x-admin-key");
  if (key) {
    if (env.ADMIN_KEY && sameSecret(key, env.ADMIN_KEY)) return { uid: "admin-key", via: "key" };
    fail(401, "Unauthorized");
  }
  const admin = await fullAdmin(request, env, db);
  if (!admin) fail(401, "Please log in");
  return admin;
}

/* ---- Small helpers ---- */
const cleanText = (value, min, max, message) => {
  const s = typeof value === "string" ? value.trim() : "";
  if (s.length < min || s.length > max) fail(400, message);
  return s;
};

// One line in the audit log. Always written in the same commit as the change it describes.
const logWrite = (db, admin, action, { targetUid = null, ref = null, reason = null, detail = {}, logId = id() } = {}) =>
  db.create(`adminLog/${logId}`, { at: new Date(), by: admin.uid, via: admin.via, action, targetUid, ref, reason, detail });

const userRow = (u) => ({
  uid: u.id, email: u.email, name: u.name, joined: String(u.createdAt),
  balance: usd(u.balanceCents), status: u.status, code: u.code,
});

const adminWithdrawal = (w) => ({
  ...withdrawalRow(w),
  at: String(w.at), uid: w.uid, email: w.email, address: w.address, networkKey: w.network,
  send: usd(w.amountCents - w.feeCents), txHash: w.txHash || null, reason: w.rejectReason || null,
  handledBy: w.handledBy || null,
});

/* ---- Overview numbers ---- */
async function stats(db) {
  const day = dayOf();
  const [all, today, banned, pending, views] = await Promise.all([
    db.aggregate("users", [], {
      users: "count", balance: { sum: "balanceCents" }, withdrawn: { sum: "totalWithdrawnCents" },
    }),
    db.aggregate("users", [{ field: "createdAt", op: "GREATER_THAN_OR_EQUAL", value: new Date(day + "T00:00:00Z") }], { n: "count" }),
    db.aggregate("users", [{ field: "status", op: "EQUAL", value: "banned" }], { n: "count" }),
    db.where("withdrawals", "status", "pending", 500),
    db.where("stats", "date", day, 500),
  ]);
  return {
    users: all.users,
    signupsToday: today.n,
    banned: banned.n,
    owedToUsers: usd(all.balance),
    paidOut: usd(all.withdrawn),
    pendingCount: pending.length,
    pendingAmount: usd(pending.reduce((n, w) => n + w.amountCents, 0)),
    pendingToSend: usd(pending.reduce((n, w) => n + w.amountCents - w.feeCents, 0)),
    viewsToday: views.reduce((n, r) => n + (r.views || 0), 0),
    capped: pending.length >= 500 || views.length >= 500,
  };
}

/* ---- Withdrawals ---- */
async function listWithdrawals(db, status = "pending") {
  let rows;
  if (status === "all") {
    rows = await db.query("withdrawals", { orderBy: "at", limit: LIST_LIMIT });
  } else if (STATUSES.includes(status)) {
    rows = await db.where("withdrawals", "status", status, LIST_LIMIT);
    // Pending: oldest first (pay in order). Others: newest first.
    rows.sort((a, b) => status === "pending" ? String(a.at).localeCompare(String(b.at)) : String(b.at).localeCompare(String(a.at)));
  } else {
    fail(400, "Unknown status");
  }
  return rows.map(adminWithdrawal);
}

// Mark a pending withdrawal paid (needs the transaction ID) or reject it (needs a reason; money goes back).
async function settle(db, admin, wid, input) {
  const status = input.status;
  if (status !== "paid" && status !== "rejected") fail(400, "status must be paid or rejected");
  let txHash = null, reason = null;
  if (status === "paid") {
    txHash = String(input.txHash || "").trim();
    if (!/^[A-Za-z0-9]{8,128}$/.test(txHash)) fail(400, "Enter the transaction ID (letters and numbers only)");
  } else {
    reason = cleanText(input.reason, 3, 200, "Give a reason (3 to 200 characters)");
  }

  await db.transaction(async (tx) => {
    const w = await db.get("withdrawals/" + wid, tx);
    if (!w) fail(404, "Withdrawal not found");
    if (w.status !== "pending") fail(409, "Already " + w.status);
    const u = await db.get("users/" + w.uid, tx);
    if (!u) fail(404, "User not found");
    const now = new Date();
    const writes = [];
    if (status === "paid") {
      writes.push(
        db.update("withdrawals/" + wid, { status, txHash, paidAt: now, handledBy: admin.uid }),
        db.update("users/" + w.uid, { totalWithdrawnCents: u.totalWithdrawnCents + w.amountCents, pendingWithdrawal: null }));
    } else {
      writes.push(
        db.update("withdrawals/" + wid, { status, rejectReason: reason, handledAt: now, handledBy: admin.uid }),
        db.update("users/" + w.uid, { balanceCents: u.balanceCents + w.amountCents, pendingWithdrawal: null }),
        db.create(`users/${w.uid}/activity/${id()}`,
          { type: "refund", label: "Withdrawal refunded", amountCents: w.amountCents, at: now }));
    }
    writes.push(stat(db, status === "paid" ? { withdrawalsPaid: 1, paidCents: w.amountCents } : { withdrawalsRejected: 1 }));
    writes.push(logWrite(db, admin, status === "paid" ? "withdrawal.paid" : "withdrawal.rejected", {
      targetUid: w.uid, ref: wid, reason,
      detail: { amountCents: w.amountCents, feeCents: w.feeCents, network: w.network, address: w.address, txHash },
    }));
    return { writes };
  });
  return { ok: true };
}

/* ---- Users ---- */
async function findUsers(db, q) {
  q = (q || "").trim();
  let rows = [];
  if (!q) {
    rows = await db.query("users", { orderBy: "createdAt", limit: 25 });
  } else if (q.includes("@")) {
    rows = await db.where("users", "email", q.toLowerCase(), 5);
  } else if (isCode(q.toLowerCase())) {
    const owner = await db.get("codes/" + q.toLowerCase());
    const u = owner && await db.get("users/" + owner.uid);
    rows = u ? [u] : [];
  } else if (/^[A-Za-z0-9]{6,128}$/.test(q)) {
    const u = await db.get("users/" + q);
    rows = u ? [u] : [];
  }
  return rows.map(userRow);
}

async function userDetail(db, uid) {
  const u = await db.get("users/" + uid);
  if (!u) fail(404, "User not found");
  const [refs, wds, acts, inviter] = await Promise.all([
    db.aggregate("users", [{ field: "referredBy", op: "EQUAL", value: uid }], { n: "count" }),
    db.where("withdrawals", "uid", uid, 50),
    db.newest("users/" + uid, "activity", "at", 20),
    u.referredBy ? db.get("users/" + u.referredBy) : null,
  ]);
  wds.sort((a, b) => String(b.at).localeCompare(String(a.at)));
  return {
    ...userRow(u),
    totalEarned: usd(u.totalEarnedCents), totalWithdrawn: usd(u.totalWithdrawnCents),
    banReason: u.banReason || null, wallet: u.wallet || null, pendingWithdrawal: u.pendingWithdrawal || null,
    referredBy: inviter ? { uid: inviter.id, email: inviter.email } : null,
    referrals: refs.n, lastSeen: u.lastSeen || null,
    withdrawals: wds.map(adminWithdrawal),
    activity: acts.map((a) => ({ type: a.type, label: a.label, amount: usd(a.amountCents), at: String(a.at) })),
  };
}

// Ban or unban. A banned user can no longer use the API. Their balance stays untouched.
async function setStatus(db, admin, uid, input) {
  const status = input.status;
  if (status !== "banned" && status !== "active") fail(400, "status must be banned or active");
  if (uid === admin.uid) fail(400, "You cannot ban yourself");
  const reason = status === "banned" ? cleanText(input.reason, 3, 200, "Give a reason (3 to 200 characters)") : null;
  await db.transaction(async (tx) => {
    const u = await db.get("users/" + uid, tx);
    if (!u) fail(404, "User not found");
    return {
      writes: [
        db.update("users/" + uid, { status, banReason: reason }),
        logWrite(db, admin, status === "banned" ? "user.ban" : "user.unban", { targetUid: uid, reason, detail: { was: u.status } }),
      ],
    };
  });
  return { ok: true };
}

// Add or remove money. opId (made by the page) makes a double click harmless.
async function adjust(db, admin, uid, input) {
  const opId = String(input.opId || "");
  if (!/^[a-z0-9]{12,40}$/.test(opId)) fail(400, "Invalid request");
  const cents = Math.round(Number(input.amount) * 100);
  if (!Number.isSafeInteger(cents) || cents === 0) fail(400, "Enter an amount, for example 5 or -2.50");
  if (Math.abs(cents) > MAX_ADJUST_CENTS) fail(400, "One adjustment can be at most $1,000");
  const reason = cleanText(input.reason, 3, 200, "Give a reason (3 to 200 characters)");
  const note = input.note ? cleanText(input.note, 1, 60, "The note for the user can be at most 60 characters") : null;

  return db.transaction(async (tx) => {
    if (await db.get("adminLog/" + opId, tx)) return { result: { ok: true, duplicate: true } };
    const u = await db.get("users/" + uid, tx);
    if (!u) fail(404, "User not found");
    const balanceCents = u.balanceCents + cents;
    if (balanceCents < 0) fail(400, "That would take the balance below $0.00");
    const changes = { balanceCents };
    if (cents > 0) changes.totalEarnedCents = u.totalEarnedCents + cents;   // credits count as earnings, debits do not
    return {
      writes: [
        db.update("users/" + uid, changes),
        db.create(`users/${uid}/activity/adj-${opId}`,
          { type: "adjustment", label: note || "Balance adjustment", amountCents: cents, at: new Date() }),
        logWrite(db, admin, "user.adjust", {
          targetUid: uid, reason, logId: opId, detail: { amountCents: cents, note, balanceBefore: u.balanceCents, balanceAfter: balanceCents },
        }),
      ],
      result: { ok: true, balance: usd(balanceCents) },
    };
  });
}

/* ---- Audit log ---- */
async function auditLog(db) {
  const rows = await db.query("adminLog", { orderBy: "at", limit: 50 });
  return rows.map((r) => ({
    id: r.id, at: String(r.at), by: r.by, via: r.via, action: r.action,
    targetUid: r.targetUid, ref: r.ref, reason: r.reason, detail: r.detail || {},
  }));
}

/* ---- Router ---- */
export async function handleAdmin(request, env, db, url) {
  const path = url.pathname.replace(/\/+$/, "");
  const method = request.method;
  let m;

  // Writes must come from our own pages (the session cookie is also SameSite=Strict)
  const origin = request.headers.get("Origin");
  if (method !== "GET" && origin && origin !== url.origin) fail(403, "Bad origin");

  if (path.startsWith("/api/admin/auth/")) return handleAuth(request, env, db, path);
  const admin = await adminAuth(request, env, db);

  if (method === "GET" && path === "/api/admin/me") return json({ admin: true, uid: admin.uid, via: admin.via, email: admin.email || null });
  if (method === "GET" && path === "/api/admin/stats") return json(await stats(db));
  if (method === "GET" && path === "/api/admin/log") return json(await auditLog(db));
  if (method === "GET" && path === "/api/admin/analytics") return json(await analyticsReport(db, parseInt(url.searchParams.get("days"), 10)));
  if (method === "GET" && path === "/api/admin/online") return json(await online(db));

  // Adsterra: last sync result, and a button to run it now (use ?sweep=1 to also re-check the last 7 days)
  if (method === "GET" && path === "/api/admin/adsterra") return json(await db.get("system/adsterraStatus") || { never: true });
  if (method === "POST" && path === "/api/admin/adsterra/sync") {
    return json(await syncAdsterra(env, db, { sweep: url.searchParams.get("sweep") === "1" }));
  }

  if (method === "GET" && path === "/api/admin/withdrawals") {
    return json(await listWithdrawals(db, url.searchParams.get("status") || "pending"));
  }
  if (method === "POST" && (m = path.match(/^\/api\/admin\/withdrawals\/([a-z0-9]+)$/))) {
    return json(await settle(db, admin, m[1], await body(request)));
  }

  if (method === "GET" && path === "/api/admin/users") return json(await findUsers(db, url.searchParams.get("q")));
  if (method === "GET" && (m = path.match(/^\/api\/admin\/users\/([A-Za-z0-9]{6,128})$/))) {
    return json(await userDetail(db, m[1]));
  }
  if (method === "POST" && (m = path.match(/^\/api\/admin\/users\/([A-Za-z0-9]{6,128})\/status$/))) {
    return json(await setStatus(db, admin, m[1], await body(request)));
  }
  if (method === "POST" && (m = path.match(/^\/api\/admin\/users\/([A-Za-z0-9]{6,128})\/adjust$/))) {
    return json(await adjust(db, admin, m[1], await body(request)));
  }
  fail(404, "Not found");
}
