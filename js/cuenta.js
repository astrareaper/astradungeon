// The person's own account: profile page data (avatar, accent colour, about, favourite classes), privacy acceptance,
// first-time guides, "download my data" and deleting the account. Everything lives on users/{uid} (owner-only rule).
import { auth, proveedorGoogle, deleteUser, reauthenticateWithPopup, signOut,
  db, doc, getDocs, updateDoc, collection, query, where, writeBatch, serverTimestamp } from "./firebase.js?v=202612180009";
import { estado } from "./estado.js?v=202612180009";
import { leerUsuario, misCampanasDM, misCampanasJugador, borrarCampana, salirDeCampana } from "./datos.js?v=202612180009";
import { misBibliotecas, borrarBiblioteca } from "./bibliotecas.js?v=202612180009";

const uid = () => estado.user.uid;
export const VERSION_PRIVACIDAD = "2026-12-17";

// {avatar, colorPerfil, acerca, clasesFav, nombres: {player, dm}}
export async function guardarPerfil({ avatar, colorPerfil, acerca, clasesFav, nombres = {} }) {
  const cambios = { avatar: avatar || null, colorPerfil: Number.isInteger(colorPerfil) ? colorPerfil : null,
    acerca: String(acerca || "").slice(0, 600), clasesFav: (clasesFav || []).slice(0, 3), editadoPerfil: serverTimestamp() };
  for (const [perfil, nombre] of Object.entries(nombres)) {
    const n = String(nombre || "").trim().slice(0, 40);
    if (n && estado.usuario?.profiles?.[perfil]) cambios[`profiles.${perfil}.name`] = n;
  }
  await updateDoc(doc(db, "users", uid()), cambios);
  return leerUsuario();
}

export const privacidadAceptada = () => estado.usuario?.privacidad?.version === VERSION_PRIVACIDAD;
export async function aceptarPrivacidad() {
  await updateDoc(doc(db, "users", uid()), { privacidad: { version: VERSION_PRIVACIDAD, en: serverTimestamp() } });
  return leerUsuario();
}

// First-time guides: users.guias {player: "hecha"|"saltada", dm: …}; null = not seen yet.
export const guiaPendiente = (perfil) => !estado.usuario?.guias?.[perfil];
export async function marcarGuia(perfil, valor = "hecha") {
  await updateDoc(doc(db, "users", uid()), { [`guias.${perfil}`]: valor });
  return leerUsuario();
}
export async function repetirGuias() {
  await updateDoc(doc(db, "users", uid()), { guias: {} });
  return leerUsuario();
}

// Everything that is the person's own, as one JSON (characters, libraries with their elements, profile).
export async function misDatos() {
  const [perso, bibs, libro] = await Promise.all([
    getDocs(query(collection(db, "characters"), where("ownerUid", "==", uid()))),
    misBibliotecas(),
    getDocs(collection(db, "users", uid(), "libro"))
  ]);
  const bibliotecas = [];
  for (const b of bibs) {
    const els = await getDocs(collection(db, "bibliotecas", b.id, "elementos"));
    bibliotecas.push({ ...b, elementos: els.docs.map(d => ({ id: d.id, ...d.data() })) });
  }
  const { privacidad, ...usuario } = estado.usuario || {};
  return {
    formato: "astradungeon-cuenta", version: 1, exportado: new Date().toISOString(), email: estado.user.email || "",
    perfil: usuario, privacidad: privacidad || null,
    personajes: perso.docs.map(d => ({ id: d.id, ...d.data() })),
    bibliotecas, delLibro: libro.docs.map(d => ({ id: d.id, ...d.data() })),
    campanasDm: (await misCampanasDM()).map(c => ({ id: c.id, nombre: c.name, descripcion: c.description || "" })),
    campanasJugador: (await misCampanasJugador()).map(c => ({ id: c.id, nombre: c.name }))
  };
}

// Deletes the account, in an order that keeps every step allowed by the rules:
// campaigns I run (as "Borrar campaña"), leave the ones I play, my libraries, my characters, my private docs,
// the users doc, and finally the Google sign-in for this site. Sheets I left inside other people's campaigns stay with
// their DM (the rules don't let a player delete them). `paso(texto)` reports progress.
export async function eliminarCuenta(paso = () => {}) {
  paso("Borrando las campañas que diriges…");
  for (const c of await misCampanasDM()) await borrarCampana(c);
  paso("Saliendo de las campañas donde juegas…");
  for (const c of await misCampanasJugador()) await salirDeCampana(c.id).catch(e => console.warn(e));
  paso("Borrando tus bibliotecas…");
  for (const b of await misBibliotecas()) await borrarBiblioteca(b.id).catch(e => console.warn(e));
  paso("Borrando tus personajes y tus datos…");
  const borrar = async (refs) => {
    for (let i = 0; i < refs.length; i += 400) {
      const lote = writeBatch(db);
      refs.slice(i, i + 400).forEach(r => lote.delete(r));
      await lote.commit();
    }
  };
  const [perso, reqs, libro] = await Promise.all([
    getDocs(query(collection(db, "characters"), where("ownerUid", "==", uid()))),
    getDocs(collection(db, "users", uid(), "myRequests")),
    getDocs(collection(db, "users", uid(), "libro"))
  ]);
  await borrar([...perso.docs, ...reqs.docs, ...libro.docs].map(d => d.ref));
  await borrar([doc(db, "users", uid())]);
  paso("Cerrando tu acceso…");
  const user = auth.currentUser;
  if (user) {
    try { await deleteUser(user); } catch (e) {
      // Google asks to sign in again before deleting an old session
      if (e?.code !== "auth/requires-recent-login") throw e;
      await reauthenticateWithPopup(user, proveedorGoogle);
      await deleteUser(user);
    }
  }
  await signOut(auth).catch(() => {});
}

