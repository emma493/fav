// OGAds Offer API. The key stays in the Worker; the browser only ever gets the fields below.
import { fail, json } from "./lib.js";

const API = "https://apptrck.org/api/v2";
export const OFFER_SHARE = 0.60;                       // the user's part of what OGAds pays
const TYPES = { apps: { ctype: "1", names: ["CPI"] }, offers: { ctype: "2", names: ["CPA"] } };   // PIN (4) is left out

// OFFERS_TESTERS: comma-separated emails that can see offers. "*" means everyone (only once crediting works).
function allowed(env, auth) {
  const list = String(env.OFFERS_TESTERS || "").toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);
  return list.includes("*") || (auth.verified && list.includes(auth.email.toLowerCase()));
}

const isHttps = (s) => typeof s === "string" && s.startsWith("https://");

export function toCard(o) {
  const cents = Math.floor(Number(o.payout) * OFFER_SHARE * 100 + 1e-9);     // always rounded down
  if (!(cents >= 1) || !isHttps(o.link)) return null;
  return {
    id: Number(o.offerid),
    title: String(o.name_short || "Offer").slice(0, 80),
    text: String(o.adcopy || "").slice(0, 300),
    image: isHttps(o.picture) ? o.picture : null,
    reward: cents / 100,
    link: o.link,                                      // passed on unchanged, never cached
  };
}

export async function listOffers(request, env, auth, url) {
  const type = TYPES[url.searchParams.get("type")];
  if (!type) fail(400, "Unknown offer type");
  if (!allowed(env, auth)) return json({ soon: true, offers: [] });
  if (!env.OGADS_API_KEY) fail(503, "Offers are not set up yet");

  const q = new URLSearchParams({
    ip: request.headers.get("CF-Connecting-IP") || "",
    user_agent: request.headers.get("User-Agent") || "",
    lang: request.headers.get("Accept-Language") || "en",
    site: url.host + "/earn.html",
    ctype: type.ctype,
    max: "20",
    aff_sub4: auth.uid,                                // comes back in the postback
  });
  let res, data;
  try {
    res = await fetch(`${API}?${q}`, {
      headers: { Authorization: "Bearer " + env.OGADS_API_KEY, Accept: "application/json" },
      signal: AbortSignal.timeout(10000),
    });
    data = await res.json();
  } catch (e) {
    console.error("OGAds:", res?.status, e.message);
    fail(502, "Offers are not available right now");
  }
  if (res.status === 429) fail(429, "Too many requests. Please try again in a minute.");
  if (!data.success || !Array.isArray(data.offers)) {   // most OGAds errors still answer HTTP 200
    console.error("OGAds:", res.status, JSON.stringify(data.error || data.message).slice(0, 300));
    fail(502, "Offers are not available right now");
  }
  return json({ soon: false, offers: data.offers.filter((o) => type.names.includes(o.ctype)).map(toCard).filter(Boolean) });
}
