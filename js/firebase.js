// Favmoney Firebase bootstrap (compat SDK, no build step).
(function() {
  function loadScript(src) {
    return new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = false;
      s.onload = resolve;
      document.head.appendChild(s);
    });
  }

  (async function() {
    if (!window.firebase) {
      await loadScript('https://www.gstatic.com/firebasejs/12.4.0/firebase-app-compat.js');
      await loadScript('https://www.gstatic.com/firebasejs/12.4.0/firebase-auth-compat.js');
      await loadScript('https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore-compat.js');
    }

    const firebaseConfig = {
      apiKey: "AIzaSyAbQOmahAYA9aD9pf2PwFZintST-jGazKs",
      authDomain: "favmoney-db.firebaseapp.com",
      projectId: "favmoney-db",
      storageBucket: "favmoney-db.firebasestorage.app",
      messagingSenderId: "465850773929",
      appId: "1:465850773929:web:124a79944838873c4154b8",
      measurementId: "G-TL4CEP2V1D"
    };

    const app = firebase.initializeApp(firebaseConfig);
    const auth = firebase.auth();
    const db = firebase.firestore();

    window.fb = { app, auth, db };
    window.fbAuth = auth;
    window.fbDb = db;

    window.fbDoc = (path) => firebase.firestore().doc(path);
    window.fbGetDoc = async (path) => { const s = await firebase.firestore().doc(path).get(); return s.exists() ? s.data() : null; };
    window.fbSetDoc = async (path, data, merge = true) => { await firebase.firestore().doc(path).set(data, { merge }); };
    window.fbUpdateDoc = async (path, data) => { await firebase.firestore().doc(path).update(data); };
    window.fbAddDoc = async (path, data) => { const r = await firebase.firestore().collection(path).add(data); return r.id; };
    window.fbGetDocs = async (path, constraints = []) => { let q = firebase.firestore().collection(path); constraints.forEach(c => { q = q.where(...c); }); const s = await q.get(); return s.docs.map(d => ({ id: d.id, ...d.data() })); };
    window.fbOrderBy = (field, dir = 'desc') => firebase.firestore().orderBy(field, dir);
    window.fbLimit = (n) => firebase.firestore().limit(n);
    window.fbWhere = (field, op, val) => firebase.firestore().where(field, op, val);
  })();
})();
