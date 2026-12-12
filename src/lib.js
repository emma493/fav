// Small helpers shared by the Worker files (index.js, admin.js, google.js).

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const fail = (status, message) => { throw new HttpError(status, message); };

export const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
});

export const usd = (cents) => (cents || 0) / 100;
export const dayOf = (d = new Date()) => d.toISOString().slice(0, 10);
export const id = (len = 20) => {
  const abc = "abcdefghijkmnpqrstuvwxyz23456789";
  return [...crypto.getRandomValues(new Uint8Array(len))].map((b) => abc[b % abc.length]).join("");
};
// Public link pieces (the CODE and the EXT in /go/CODE/EXT) are short, 2-4 characters, letters and numbers,
// like "ok8j" or "higo". No l/0/1 so they are easy to read. Because vowels are allowed, a tiny blocklist
// stops a random piece from spelling something rude. Older 8-character codes still work.
const CODE_ALPHABET = "abcdefghijkmnopqrstuvwxyz23456789";
const BLOCKED = ["ass", "sex", "fuk", "fck", "cum", "tit", "dik", "dck", "gay", "fag", "nig", "wtf", "kkk", "porn", "shit", "fuck", "cock", "dick", "cunt", "slut", "anal", "rape", "nazi", "piss", "twat", "hoe", "xxx"];
export const shortCode = (len = 4) => {
  for (;;) {
    const c = [...crypto.getRandomValues(new Uint8Array(len))].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
    if (!BLOCKED.some((w) => c.includes(w))) return c;
  }
};
// A random length of 2 to 4 (mostly 3-4, so there is room for many users), e.g. "ok8j", "higo", "x7p"
export const linkPiece = (min = 3, max = 4) => shortCode(min + (crypto.getRandomValues(new Uint8Array(1))[0] % (max - min + 1)));
export const isCode = (s) => typeof s === "string" && /^[a-z0-9]{2,8}$/.test(s);
export const body = async (request) => {
  const data = await request.json().catch(() => null);
  if (!data || typeof data !== "object" || Array.isArray(data)) fail(400, "Invalid request");
  return data;
};

export const NETWORKS = {
  usdt_trc20: { label: "USDT (TRC20)", fee: 100, pattern: /^T[1-9A-HJ-NP-Za-km-z]{33}$/ },
  solana: { label: "Solana (SOL)", fee: 0, pattern: /^(?!T[1-9A-HJ-NP-Za-km-z]{33}$)[1-9A-HJ-NP-Za-km-z]{32,44}$/ },
};

// What a user sees about their own withdrawal. "note" is the reason you gave when rejecting.
export const withdrawalRow = (w) => ({
  id: w.id, at: String(w.at).slice(0, 10), network: NETWORKS[w.network].label,
  amount: usd(w.amountCents), fee: usd(w.feeCents), status: w.status,
  note: w.status === "rejected" ? (w.rejectReason || null) : null,
});
