export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, x-postback-secret",
    };

    // Handle CORS preflight
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    // ==========================================
    // 1. Serve Firebase config to frontend
    // ==========================================
    if (url.pathname === "/api/config" && request.method === "GET") {
      return new Response(
        JSON.stringify({
          apiKey: env.FIREBASE_API_KEY,
          authDomain: env.FIREBASE_AUTH_DOMAIN,
          projectId: env.FIREBASE_PROJECT_ID,
          storageBucket: env.FIREBASE_STORAGE_BUCKET,
          messagingSenderId: env.FIREBASE_MESSAGING_SENDER_ID,
          appId: env.FIREBASE_APP_ID,
          measurementId: env.FIREBASE_MEASUREMENT_ID,
        }),
        {
          headers: { "Content-Type": "application/json", ...corsHeaders },
        }
      );
    }

    // ==========================================
    // 2. Offerwall / ad network postback
    // ==========================================
    if (url.pathname === "/api/postback" && request.method === "POST") {
      try {
        // Verify postback secret (set via `wrangler secret put POSTBACK_SECRET`)
        const secret = request.headers.get("x-postback-secret");
        if (!secret || secret !== env.POSTBACK_SECRET) {
          return new Response(JSON.stringify({ error: "Unauthorized" }), {
            status: 401,
            headers: { "Content-Type": "application/json", ...corsHeaders },
          });
        }

        const body = await request.json();
        const { user_id, amount, transaction_id, offer_id } = body;

        if (!user_id || !amount || !transaction_id) {
          return new Response(JSON.stringify({ error: "Missing fields" }), {
            status: 400,
            headers: { "Content-Type": "application/json", ...corsHeaders },
          });
        }

        // TODO: Check for duplicate transaction_id in your DB (KV, D1, or Firestore REST API)

        // TODO: Credit user balance in your database
        // Example using Firestore REST API (requires Firebase project number):
        // const firestoreUrl = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`;
        // await fetch(firestoreUrl, { method: "POST", ... });

        return new Response(
          JSON.stringify({ status: "ok", transaction_id }),
          { headers: { "Content-Type": "application/json", ...corsHeaders } }
        );
      } catch (err) {
        return new Response(JSON.stringify({ error: "Internal error" }), {
          status: 500,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        });
      }
    }

    // ==========================================
    // 3. Referral attribution (example)
    // ==========================================
    if (url.pathname === "/api/referral" && request.method === "POST") {
      try {
        const body = await request.json();
        const { referredBy, newUserId } = body;

        if (!referredBy || !newUserId) {
          return new Response(JSON.stringify({ error: "Missing fields" }), {
            status: 400,
            headers: { "Content-Type": "application/json", ...corsHeaders },
          });
        }

        // TODO: Save referral mapping in your DB
        return new Response(
          JSON.stringify({ status: "ok", referrer: referredBy, referred: newUserId }),
          { headers: { "Content-Type": "application/json", ...corsHeaders } }
        );
      } catch (err) {
        return new Response(JSON.stringify({ error: "Internal error" }), {
          status: 500,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        });
      }
    }

    return new Response("Not found", { status: 404, headers: corsHeaders });
  },
};
