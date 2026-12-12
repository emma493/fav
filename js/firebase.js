// Firebase is used for login only. All data goes through /api on the Worker.
const firebaseConfig = {
  apiKey: "AIzaSyAbQOmahAYA9aD9pf2PwFZintST-jGazKs",
  authDomain: "favmoney-db.firebaseapp.com",
  projectId: "favmoney-db",
  storageBucket: "favmoney-db.firebasestorage.app",
  messagingSenderId: "465850773929",
  appId: "1:465850773929:web:124a79944838873c4154b8",
  measurementId: "G-TL4CEP2V1D"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
window.fb = { auth };
window.fbAuth = auth;
