const functions = require("firebase-functions");
const admin = require("firebase-admin");
admin.initializeApp();

const db = admin.firestore;

/**
 * Offerwall / ad network postback endpoint.
 * Receives server-to-server callbacks when a user completes an offer.
 * Verify the signature/secret from the offerwall before crediting.
 */
exports.offerwallPostback = functions.https.onRequest(async (req, res) => {
  try {
    // 1. Verify the request is from your offerwall (check secret header or signature)
    const secret = req.headers["x-postback-secret"];
    if (secret !== process.env.POSTBACK_SECRET) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    // 2. Parse payload (adjust fields to match your offerwall)
    const { user_id, amount, transaction_id, offer_id } = req.body;

    if (!user_id || !amount || !transaction_id) {
      return res.status(400).json({ error: "Missing required fields" });
    }

    // 3. Prevent duplicate postbacks
    const existing = await db
      .collection("transactions")
      .where("externalId", "==", transaction_id)
      .limit(1)
      .get();

    if (!existing.empty) {
      return res.status(200).json({ status: "already_processed" });
    }

    // 4. Credit the user balance (server-side only — clients cannot touch balances)
    const userRef = db.collection("users").doc(user_id);
    const balanceRef = db.collection("balances").doc(user_id);

    await db.runTransaction(async (t) => {
      const userDoc = await t.get(userRef);
      if (!userDoc.exists) throw new Error("User not found");

      const balanceDoc = await t.get(balanceRef);
      const currentBalance = balanceDoc.exists ? balanceDoc.data().amount || 0 : 0;

      t.update(userRef, { updatedAt: admin.firestore.FieldValue.serverTimestamp() });

      if (balanceDoc.exists) {
        t.update(balanceRef, {
          amount: currentBalance + parseFloat(amount),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
      } else {
        t.create(balanceRef, {
          userId: user_id,
          amount: parseFloat(amount),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });
      }

      // 5. Record transaction
      t.create(db.collection("transactions").doc(), {
        userId: user_id,
        amount: parseFloat(amount),
        type: "offerwall",
        externalId: transaction_id,
        offerId: offer_id,
        status: "completed",
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
      });

      // 6. Handle referral commission (e.g., 10% to referrer)
      const userData = userDoc.data();
      if (userData && userData.referredBy) {
        const referrerBalanceRef = db.collection("balances").doc(userData.referredBy);
        const referrerDoc = await t.get(referrerBalanceRef);
        const referrerCurrent = referrerDoc.exists ? referrerDoc.data().amount || 0 : 0;
        const commission = parseFloat(amount) * 0.1;

        if (referrerDoc.exists) {
          t.update(referrerBalanceRef, {
            amount: referrerCurrent + commission,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          });
        } else {
          t.create(referrerBalanceRef, {
            userId: userData.referredBy,
            amount: commission,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
          });
        }

        t.create(db.collection("transactions").doc(), {
          userId: userData.referredBy,
          amount: commission,
          type: "referral_commission",
          externalId: transaction_id + "_ref",
          offerId: offer_id,
          status: "completed",
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
        });
      }
    });

    return res.status(200).json({ status: "ok" });
  } catch (err) {
    console.error("Postback error:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
});
