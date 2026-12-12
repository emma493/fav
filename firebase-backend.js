// Firebase backend adapter - bridges localStorage (instant UI) with Firestore (persistence)
// Call DB.init(auth, db) after Firebase is initialized
const DB = {
  ready: false,
  uid: null,
  auth: null,
  db: null,

  init(auth, db) {
    this.auth = auth;
    this.db = db;
    this.ready = true;
    auth.onAuthStateChanged(user => {
      this.uid = user ? user.uid : null;
      if (user) {
        this.loadFromFirestore(user.uid);
      } else {
        this.uid = null;
      }
    });
  },

  // Load all user data from Firestore into localStorage on login
  async loadFromFirestore(uid) {
    try {
      const snap = await this.db.collection('users').doc(uid).collection('data').get();
      snap.forEach(doc => {
        try { localStorage.setItem('fm_' + doc.id, JSON.stringify(doc.data().v)); } catch(e) {}
      });
      // Also load transactions
      const txSnap = await this.db.collection('users').doc(uid).collection('proofs').orderBy('at', 'desc').limit(50).get();
      const txs = txSnap.docs.map(d => ({ ...d.data(), id: d.id }));
      localStorage.setItem('fm_tx', JSON.stringify(txs));
    } catch(e) { console.log('DB load error', e); }
  },

  // Read: localStorage first (fast), Firestore as backup
  g(k, d) {
    try {
      const v = localStorage.getItem('fm_' + k);
      return v === null ? d : JSON.parse(v);
    } catch(e) { return d; }
  },

  // Write: localStorage (instant) + Firestore (background)
  s(k, v) {
    try { localStorage.setItem('fm_' + k, JSON.stringify(v)); } catch(e) {}
    if (!this.ready || !this.uid) return;
    // Fire and forget - don't block UI
    this.db.collection('users').doc(this.uid).collection('data').doc(k)
      .set({ v, updatedAt: firebase.firestore.FieldValue.serverTimestamp() })
      .catch(e => console.log('DB write error', k, e));
  },

  // Transaction/proof operations
  async addTx(type, amount, note, provider = 'manual') {
    if (!this.ready || !this.uid) return;
    try {
      await this.db.collection('users').doc(this.uid).collection('proofs').add({
        uid: this.uid, amount, label: type || note, status: 'done', provider,
        at: firebase.firestore.FieldValue.serverTimestamp()
      });
    } catch(e) { console.log('DB addTx error', e); }
  },

  async getTxs(limit = 30) {
    if (!this.ready || !this.uid) return [];
    try {
      const snap = await this.db.collection('users').doc(this.uid).collection('proofs')
        .orderBy('at', 'desc').limit(limit).get();
      return snap.docs.map(d => ({ ...d.data(), id: d.id }));
    } catch(e) { return []; }
  },

  // Update balance in wallets collection
  async setWallet(field, value) {
    if (!this.ready || !this.uid) return;
    try {
      await this.db.collection('users').doc(this.uid).collection('wallets').doc(field)
        .set({ [field]: value, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
    } catch(e) {}
  },

  // Save user profile
  async saveProfile(profile) {
    if (!this.ready || !this.uid) return;
    try {
      await this.db.collection('users').doc(this.uid).set({ ...profile, updatedAt: firebase.firestore.FieldValue.serverTimestamp() }, { merge: true });
    } catch(e) {}
  }
};

// Make available globally
window.DB = DB;

// Override S.s to also sync to Firestore
const _origS = window.S || {};
window.S = {
  ..._origS,
  s(k, v) {
    if (_origS.s) _origS.s(k, v);
    DB.s(k, v);
  }
};
