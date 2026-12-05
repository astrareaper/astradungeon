// In-memory stand-in for Firebase Auth (tests only).
const usuario = { uid: "u_prueba", displayName: "Erik Prueba", email: "erik@prueba.test" };
let actual = null; const oyentes = [];
export const getAuth = () => ({});
export class GoogleAuthProvider {}
export const onAuthStateChanged = (_a, cb) => { oyentes.push(cb); setTimeout(() => cb(actual), 10); return () => {}; };
export const signInWithPopup = async () => { actual = usuario; oyentes.forEach(cb => cb(actual)); return { user: usuario }; };
export const signOut = async () => { actual = null; oyentes.forEach(cb => cb(null)); };
// Tests only: sign in as someone else (a second player) or back as the first user.
window.__cambiarUsuario = (u) => { actual = u || usuario; oyentes.forEach(cb => cb(actual)); };
