// Favmoney Firebase bootstrap (ES module, CDN, Pages-safe, no npm build step).
import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-app.js';
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-auth.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/12.4.0/firebase-firestore.js';

export const firebaseConfig = {
  apiKey: "AIzaSyAbQOmahAYA9aD9pf2PwFZintST-jGazKs",
  authDomain: "favmoney-db.firebaseapp.com",
  projectId: "favmoney-db",
  storageBucket: "favmoney-db.firebasestorage.app",
  messagingSenderId: "465850773929",
  appId: "1:465850773929:web:124a79944838873c4154b8",
  measurementId: "G-TL4CEP2V1D"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

export { onAuthStateChanged };
