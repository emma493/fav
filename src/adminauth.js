// Admin account, password login and Google Authenticator (TOTP) 2FA. Exactly one admin can ever exist.
//
// Flow:  signup (email + password) -> 2FA setup (scan QR, enter code) -> signed in
//        login  (email + password) -> 2FA verify (enter code)         -> signed in
//
// The account lives in ONE Firestore document, admin/account. It is created with "must not exist yet",
// so a second signup is refused by the database itself, even if two requests arrive at the same moment.
// Browsers get an HttpOnly session cookie. Nothing secret is ever readable by page scripts.
import { SignJWT, jwtVerify } from "jose";
import { fail, json, body } from "./lib.js";

const COOKIE = "__Host-fav_admin";
const ACCOUNT = "admin/account";
const STAGE_SECONDS = { setup: 15 * 60, "2fa": 5 * 60, full: 8 * 3600 };
const MAX_FAILS = 5;                    // wrong passwords or codes in a row ...
const LOCK_MS = 15 * 60 * 1000;         // ... lock the admin login for 15 minutes
const PBKDF2_ITERATIONS = 100000;       // the most Cloudflare Workers allows

const enc = new TextEncoder();
const same = (a, b) => a.length === b.length && crypto.subtle.timingSafeEqual(a, b);
const sameText = (a, b) => same(enc.encode(String(a)), enc.encode(String(b)));
const toB64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/* ---- Secret key from the ADMIN_SECRET Worker secret ---- */
function requireSecret(env) {
  if (!env.ADMIN_SECRET || env.ADMIN_SECRET.length < 32) {
    fail(500, "Admin is not set up on the server yet: add the ADMIN_SECRET secret (32 or more characters)");
  }
  return env.ADMIN_SECRET;
}
async function derive(env, purpose) {
  const base = await crypto.subtle.importKey("raw", enc.encode(requireSecret(env)), "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(0), info: enc.encode(purpose) }, base, 256));
}

/* ---- Password hashing (PBKDF2-SHA256, random salt) ---- */
async function hashPassword(password, salt, iterations) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256));
}

/* ---- Encrypts the authenticator secret before it is stored ---- */
async function aesKey(env) {
  return crypto.subtle.importKey("raw", await derive(env, "fav-admin-totp"), "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function seal(env, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(env), enc.encode(text)));
  const out = new Uint8Array(12 + data.length);
  out.set(iv); out.set(data, 12);
  return toB64(out);
}
async function unseal(env, value) {
  const raw = fromB64(value);
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: raw.slice(0, 12) }, await aesKey(env), raw.slice(12)));
}

/* ---- TOTP (RFC 6238): what Google Authenticator computes. 6 digits, 30 seconds, SHA-1 ---- */
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export function b32encode(bytes) {
  let bits = 0, value = 0, out = "";
  for (const b of bytes) {
    value = (value << 8) | b; bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
export function b32decode(text) {
  let bits = 0, value = 0;
  const out = [];
  for (const ch of text) {
    const i = B32.indexOf(ch);
    if (i < 0) continue;
    value = (value << 5) | i; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return new Uint8Array(out);
}
export async function totpAt(secret, step) {
  const key = await crypto.subtle.importKey("raw", secret, { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const msg = new DataView(new ArrayBuffer(8));
  msg.setUint32(0, Math.floor(step / 2 ** 32));
  msg.setUint32(4, step >>> 0);
  const h = new Uint8Array(await crypto.subtle.sign("HMAC", key, msg.buffer));
  const o = h[19] & 15;
  const n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1000000).padStart(6, "0");
}
// Returns the 30-second step that matched (one step either side is allowed for clock drift), or null.
// A step that was already used can never be used again, so a code cannot be replayed.
async function checkCode(secretB32, code, lastStep) {
  const clean = String(code || "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(clean)) return null;
  const secret = b32decode(secretB32);
  const now = Math.floor(Date.now() / 30000);
  for (const step of [now - 1, now, now + 1]) {
    if (step <= (lastStep || 0)) continue;
    if (sameText(await totpAt(secret, step), clean)) return step;
  }
  return null;
}

/* ---- Session cookie: a signed token that says how far along the login is ---- */
async function issue(env, stage, account) {
  const ttl = STAGE_SECONDS[stage];
  const token = await new SignJWT({ stage, acc: String(account.createdAt) })
    .setProtectedHeader({ alg: "HS256" }).setSubject("admin")
    .setIssuedAt().setExpirationTime(Math.floor(Date.now() / 1000) + ttl)
    .sign(await derive(env, "fav-admin-session"));
  return `${COOKIE}=${token}; Path=/; Max-Age=${ttl}; Secure; HttpOnly; SameSite=Strict`;
}
const CLEAR = `${COOKIE}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Strict`;

// { stage, account } for a valid cookie, otherwise null. Stages: setup, 2fa, full.
export async function readSession(request, env, db) {
  const part = (request.headers.get("Cookie") || "").split(/;\s*/).find((c) => c.startsWith(COOKIE + "="));
  if (!part) return null;
  let payload;
  try {
    ({ payload } = await jwtVerify(part.slice(COOKIE.length + 1), await derive(env, "fav-admin-session"), { algorithms: ["HS256"] }));
  } catch { return null; }
  const account = await db.get(ACCOUNT);
  // A cookie from an earlier, since-deleted admin account is worthless
  if (!account || payload.sub !== "admin" || payload.acc !== String(account.createdAt)) return null;
  return { stage: payload.stage, account };
}

// Used by the rest of the admin API: a signed-in admin who finished 2FA, or null
export async function fullAdmin(request, env, db) {
  const s = await readSession(request, env, db);
  return s && s.stage === "full" && s.account.totpEnabled ? { uid: "admin", via: "login", email: s.account.email } : null;
}

/* ---- Lock after too many wrong tries ---- */
function assertNotLocked(account) {
  const left = account.lockedUntil ? new Date(account.lockedUntil) - Date.now() : 0;
  if (left > 0) fail(429, `Too many wrong attempts. Try again in ${Math.ceil(left / 60000)} minute(s).`);
}
async function recordFail(db, account) {
  const fails = (account.fails || 0) + 1;
  const lock = fails >= MAX_FAILS;
  await db.commit([db.update(ACCOUNT, { fails: lock ? 0 : fails, lockedUntil: lock ? new Date(Date.now() + LOCK_MS) : null })]);
}
const clearFails = (db, account, extra = {}) =>
  db.commit([db.update(ACCOUNT, { fails: 0, lockedUntil: null, ...extra })]);

const reply = (data, cookie) => {
  const res = json(data);
  if (cookie) res.headers.append("Set-Cookie", cookie);
  return res;
};

const cleanEmail = (value) => {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (email.length > 254 || !/^[^\s@]{1,64}@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, "Enter a valid email address");
  return email;
};

/* ---- Routes under /api/admin/auth/ ---- */
export async function handleAuth(request, env, db, path) {
  const route = request.method + " " + path.replace("/api/admin/auth/", "");

  if (route === "GET status") {
    const configured = !!env.ADMIN_SECRET && env.ADMIN_SECRET.length >= 32;
    const account = await db.get(ACCOUNT);
    const session = configured ? await readSession(request, env, db) : null;
    return json({
      configured, adminExists: !!account, stage: session ? session.stage : "none",
      setupKeyRequired: !account && !!env.ADMIN_SETUP_KEY,
    });
  }

  if (route === "POST logout") return reply({ ok: true }, CLEAR);

  if (route === "POST signup") {
    const { email, password, confirm, setupKey } = await body(request);
    requireSecret(env);
    if (await db.get(ACCOUNT)) fail(409, "An admin account already exists. Use the login page.");
    if (env.ADMIN_SETUP_KEY && !sameText(setupKey ?? "", env.ADMIN_SETUP_KEY)) fail(403, "Wrong setup key");
    const mail = cleanEmail(email);
    if (typeof password !== "string" || password.length < 12 || password.length > 128) fail(400, "Password must be 12 to 128 characters");
    if (password !== confirm) fail(400, "The two passwords do not match");

    const salt = crypto.getRandomValues(new Uint8Array(16));
    const hash = await hashPassword(password, salt, PBKDF2_ITERATIONS);
    const totp = b32encode(crypto.getRandomValues(new Uint8Array(20)));
    try {
      await db.commit([db.create(ACCOUNT, {
        email: mail, salt: toB64(salt), hash: toB64(hash), iterations: PBKDF2_ITERATIONS,
        totpSecret: await seal(env, totp), totpEnabled: false, lastStep: 0, fails: 0, lockedUntil: null, createdAt: new Date(),
      })]);
    } catch (e) {
      if (e.status === 409) fail(409, "An admin account already exists. Use the login page.");
      throw e;
    }
    return reply({ ok: true }, await issue(env, "setup", await db.get(ACCOUNT)));
  }

  if (route === "POST login") {
    const { email, password } = await body(request);
    requireSecret(env);
    const account = await db.get(ACCOUNT);
    if (account) assertNotLocked(account);
    // Work out the hash even with no account or a wrong email, so every attempt takes the same time
    const salt = account ? fromB64(account.salt) : new Uint8Array(16);
    const hash = await hashPassword(typeof password === "string" ? password.slice(0, 128) : "", salt, account ? account.iterations : PBKDF2_ITERATIONS);
    const ok = account && sameText(String(email || "").trim().toLowerCase(), account.email) && same(hash, fromB64(account.hash));
    if (!ok) {
      if (account) await recordFail(db, account);
      fail(401, "Wrong email or password");
    }
    if (account.fails) await clearFails(db, account);
    return reply({ ok: true, next: "2fa" }, await issue(env, account.totpEnabled ? "2fa" : "setup", account));
  }

  // Everything below needs a cookie from the earlier step
  const session = await readSession(request, env, db);
  if (!session) fail(401, "Please log in again");
  const { account } = session;

  if (route === "GET 2fa/setup") {
    if (session.stage !== "setup" || account.totpEnabled) fail(409, "Two-factor login is already set up");
    const secret = await unseal(env, account.totpSecret);
    const issuer = "FavMoney Admin";
    const uri = `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account.email)}` +
      `?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
    return json({ secret, uri, email: account.email });
  }

  if (route === "POST 2fa/enable" || route === "POST 2fa/verify") {
    const enabling = route === "POST 2fa/enable";
    if (enabling ? (session.stage !== "setup" || account.totpEnabled) : (session.stage !== "2fa" || !account.totpEnabled)) {
      fail(409, enabling ? "Two-factor login is already set up" : "Log in with your password first");
    }
    const { code } = await body(request);
    assertNotLocked(account);
    const step = await checkCode(await unseal(env, account.totpSecret), code, account.lastStep);
    if (step === null) { await recordFail(db, account); fail(401, "Wrong code. Check the 6 digits in Google Authenticator."); }
    await clearFails(db, account, enabling ? { totpEnabled: true, lastStep: step } : { lastStep: step });
    return reply({ ok: true, next: "/favadmins" }, await issue(env, "full", account));
  }

  fail(404, "Not found");
}
