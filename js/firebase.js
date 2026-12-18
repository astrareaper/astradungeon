// Firebase setup shared by the whole site.
// These config values only identify the project; access is controlled by firestore.rules.
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-app.js";
import { getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";

export {
  signInWithPopup, signOut, onAuthStateChanged, deleteUser, reauthenticateWithPopup
} from "https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js";
export {
  doc, getDoc, setDoc, updateDoc, collection, query, where, getDocs,
  writeBatch, runTransaction, onSnapshot, serverTimestamp, arrayUnion, arrayRemove, deleteField
} from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDoooxC07XNKlkFeIxuFJ2FSSY13r1G3NI",
  authDomain: "astradungeon.firebaseapp.com",
  projectId: "astradungeon",
  storageBucket: "astradungeon.firebasestorage.app",
  messagingSenderId: "772031353555",
  appId: "1:772031353555:web:1a1e563651022af46b7a26"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const proveedorGoogle = new GoogleAuthProvider();
