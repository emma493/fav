// Talks to Google: checks Firebase login tokens and reads/writes Firestore as a service account.
import { SignJWT, importPKCS8, jwtVerify, createRemoteJWKSet } from "jose";
import { HttpError } from "./lib.js";

const JWKS = createRemoteJWKSet(new URL(
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));

export async function verifyIdToken(token, projectId) {
  const { payload } = await jwtVerify(token, JWKS, {
    issuer: `https://securetoken.google.com/${projectId}`,
    audience: projectId,
    algorithms: ["RS256"],
  });
  if (!payload.sub) throw new Error("no uid");
  return { uid: payload.sub, email: payload.email || "", verified: payload.email_verified === true };
}

let cached = { token: null, exp: 0 };
async function accessToken(env) {
  const now = Math.floor(Date.now() / 1000);
  if (cached.token && now < cached.exp - 60) return cached.token;
  const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
  const jwt = await new SignJWT({ scope: "https://www.googleapis.com/auth/datastore" })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(sa.client_email).setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt(now).setExpirationTime(now + 3600)
    .sign(await importPKCS8(sa.private_key, "RS256"));
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: jwt }),
  });
  if (!res.ok) throw new Error("Google token error " + res.status);
  const data = await res.json();
  cached = { token: data.access_token, exp: now + data.expires_in };
  return cached.token;
}

/* ---- Firestore value conversion ---- */
const enc = (v) =>
  v === null || v === undefined ? { nullValue: null }
  : v instanceof Date ? { timestampValue: v.toISOString() }
  : typeof v === "boolean" ? { booleanValue: v }
  : Number.isInteger(v) ? { integerValue: String(v) }
  : typeof v === "number" ? { doubleValue: v }
  : typeof v === "string" ? { stringValue: v }
  : { mapValue: { fields: encFields(v) } };
const encFields = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, enc(v)]));
const dec = (v) =>
  "integerValue" in v ? Number(v.integerValue)
  : "mapValue" in v ? decFields(v.mapValue.fields)
  : "nullValue" in v ? null
  : Object.values(v)[0];
const decFields = (f = {}) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, dec(v)]));
const decDoc = (d) => ({ id: d.name.split("/").pop(), ...decFields(d.fields) });

/* ---- Query filters: [{ field, op, value }] -> Firestore "where" ---- */
const filterOf = (filters = []) => {
  const list = filters.map((f) => ({ fieldFilter: { field: { fieldPath: f.field }, op: f.op, value: enc(f.value) } }));
  if (!list.length) return undefined;
  return list.length === 1 ? list[0] : { compositeFilter: { op: "AND", filters: list } };
};

/* ---- Firestore REST ---- */
export function firestore(env) {
  const root = `projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`;
  const base = "https://firestore.googleapis.com/v1/";
  const name = (path) => `${root}/${path}`;

  async function call(url, body) {
    const res = await fetch(base + url, {
      method: body ? "POST" : "GET",
      headers: { Authorization: "Bearer " + (await accessToken(env)), "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 404 && !body) return null;
    if (!res.ok) {
      const err = new Error(`Firestore ${res.status}: ${await res.text()}`);
      err.status = res.status;
      throw err;
    }
    return res.json();
  }

  const db = {
    async get(path, tx) {
      const d = await call(name(path) + (tx ? "?transaction=" + encodeURIComponent(tx) : ""));
      return d && decDoc(d);
    },
    async getMany(paths) {
      const rows = await call(root + ":batchGet", { documents: paths.map(name) });
      return rows.filter((r) => r.found).map((r) => decDoc(r.found));
    },
    // Single equality filter only, so no composite indexes are needed
    async where(collection, field, value, limit = 200, parent = "") {
      const rows = await call(root + (parent ? "/" + parent : "") + ":runQuery", {
        structuredQuery: {
          from: [{ collectionId: collection }],
          where: { fieldFilter: { field: { fieldPath: field }, op: "EQUAL", value: enc(value) } },
          limit,
        },
      });
      return rows.filter((r) => r.document).map((r) => decDoc(r.document));
    },
    async newest(parent, collection, field, limit = 20) {
      const rows = await call(`${root}/${parent}:runQuery`, {
        structuredQuery: {
          from: [{ collectionId: collection }],
          orderBy: [{ field: { fieldPath: field }, direction: "DESCENDING" }],
          limit,
        },
      });
      return rows.filter((r) => r.document).map((r) => decDoc(r.document));
    },

    // General query on a top-level collection. Use ONE filter, or one orderBy, to avoid composite indexes.
    async query(collection, { where = [], orderBy, desc = true, limit = 100 } = {}) {
      const structuredQuery = { from: [{ collectionId: collection }], limit };
      const f = filterOf(where);
      if (f) structuredQuery.where = f;
      if (orderBy) structuredQuery.orderBy = [{ field: { fieldPath: orderBy }, direction: desc ? "DESCENDING" : "ASCENDING" }];
      const rows = await call(root + ":runQuery", { structuredQuery });
      return rows.filter((r) => r.document).map((r) => decDoc(r.document));
    },
    // Counts and sums without reading every document. aggs: { alias: "count" | { sum: "field" } }
    async aggregate(collection, where, aggs) {
      const structuredQuery = { from: [{ collectionId: collection }] };
      const f = filterOf(where);
      if (f) structuredQuery.where = f;
      const aggregations = Object.entries(aggs).map(([alias, a]) =>
        a === "count" ? { alias, count: {} } : { alias, sum: { field: { fieldPath: a.sum } } });
      const rows = await call(root + ":runAggregationQuery", { structuredAggregationQuery: { structuredQuery, aggregations } });
      const fields = rows?.[0]?.result?.aggregateFields || {};
      return Object.fromEntries(Object.keys(aggs).map((k) => [k, fields[k] ? Number(Object.values(fields[k])[0]) : 0]));
    },

    /* Write builders, used with commit() */
    create: (path, data) => ({ update: { name: name(path), fields: encFields(data) }, currentDocument: { exists: false } }),
    update: (path, data) => ({
      update: { name: name(path), fields: encFields(data) },
      updateMask: { fieldPaths: Object.keys(data) },
      currentDocument: { exists: true },
    }),
    // Creates the document if needed, then adds 1 to each counter
    count: (path, data, counters) => ({
      update: { name: name(path), fields: encFields(data) },
      updateMask: { fieldPaths: Object.keys(data) },
      updateTransforms: counters.map((fieldPath) => ({ fieldPath, increment: { integerValue: "1" } })),
    }),
    // Writes the whole document, creating it or replacing it (used for presence pings)
    set: (path, data) => ({ update: { name: name(path), fields: encFields(data) } }),
    // Adds amounts to counters, creating the document if needed. amounts: { "countries.US": 1, cents: 250 }
    // mustExist: refuse (instead of creating a stub document) when the document is missing
    inc: (path, data, amounts, { mustExist = false } = {}) => ({
      update: { name: name(path), fields: encFields(data) },
      updateMask: { fieldPaths: Object.keys(data) },
      updateTransforms: Object.entries(amounts).map(([fieldPath, n]) => ({ fieldPath, increment: { integerValue: String(n) } })),
      ...(mustExist ? { currentDocument: { exists: true } } : {}),
    }),
    commit: (writes, transaction) => call(root + ":commit", { writes, transaction }),

    // All reads inside fn() must pass `tx`. Retries if another request changed the same data.
    async transaction(fn) {
      for (let attempt = 0; ; attempt++) {
        const { transaction: tx } = await call(root + ":beginTransaction", {});
        try {
          const { writes = [], result } = await fn(tx);
          await db.commit(writes, tx);
          return result;
        } catch (e) {
          // Release the lock so other requests are not held up (errors here do not matter)
          await call(root + ":rollback", { transaction: tx }).catch(() => {});
          // Only retry when Firestore says the data changed; our own errors (HttpError) go straight out
          if (e instanceof HttpError || e.status !== 409 || attempt >= 3) throw e;
        }
      }
    },
  };
  return db;
}
