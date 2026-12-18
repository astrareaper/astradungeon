// Biblioteca (phase D): Firestore reads and writes for profile libraries, their elements, versions, the public catalogue,
// imports with credit, reports, and the campaign side (activation, public copies, player proposals).
//   bibliotecas/{bid} {autorUid, autorNombre, perfil, principal?, nombre, descripcion, visibilidad privada|enlace|publica,
//     declaracion?, version, cuentas {tipo: n}, origen? {bibliotecaId, autorUid, autorNombre, version}, oculta, creada, editada}
//   bibliotecas/{bid}/elementos/{eid}, bibliotecas/{bid}/versiones/{n} {elementos: {eid: el}, cambios, creada}
//   users/{uid}/libro/{eid}: book content (mechanics + page) — the "Del libro" library, readable only by its owner.
//   campaigns/{cid}.bibliotecas {bid: {nombre, ver: {tipo: oculta|revelado|consultable}}}
//   campaigns/{cid}/biblioteca/{bid_eid} public copies players read · campaigns/{cid}/propuestas/{id} player proposals
//   reportes/{id} · config/admins {uids}
import { db, doc, getDoc, setDoc, updateDoc, collection, query, where, getDocs, writeBatch, serverTimestamp, deleteField } from "./firebase.js?v=202612172250";
import { estado, nombreEnPerfil } from "./estado.js?v=202612172250";
import { cuentasDe, copiaElemento, publicoDe, versionesABorrar, diferencias } from "./homebrew.js?v=202612172250";

const uid = () => estado.user.uid;
export const LIBRO = "libro";
const limpiar = (x) => JSON.parse(JSON.stringify(x, (k, v) => v === undefined ? null : v));

const colElementos = (bid) => bid === LIBRO ? collection(db, "users", uid(), "libro") : collection(db, "bibliotecas", bid, "elementos");
const refElemento = (bid, eid) => bid === LIBRO ? doc(db, "users", uid(), "libro", eid) : doc(db, "bibliotecas", bid, "elementos", eid);

export const bibliotecaLibro = () => ({ id: LIBRO, nombre: "Del libro", descripcion: "Mecánicas y página de contenido de libros. Solo tú lo ves; nunca se comparte.",
  autorUid: uid(), visibilidad: "privada", libro: true, cuentas: {} });

// ---------- Profile libraries ----------
export async function misBibliotecas() {
  const snap = await getDocs(query(collection(db, "bibliotecas"), where("autorUid", "==", uid())));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}
// "Mi biblioteca" exists for each profile from the first visit.
export async function asegurarPrincipal(lista, perfil) {
  if (lista.some(b => b.principal && b.perfil === perfil)) return lista;
  const b = await crearBiblioteca({ nombre: "Mi biblioteca", descripcion: "", perfil, principal: true });
  return [...lista, b];
}
export async function crearBiblioteca({ nombre, descripcion = "", perfil, principal = false, origen = null, visibilidad = "privada" }) {
  const ref = doc(collection(db, "bibliotecas"));
  const datos = limpiar({ autorUid: uid(), autorNombre: nombreEnPerfil(perfil), perfil, principal, nombre, descripcion, visibilidad,
    version: 0, cuentas: {}, oculta: false, ...(origen ? { origen } : {}) });
  await setDoc(ref, { ...datos, creada: serverTimestamp(), editada: serverTimestamp() });
  return { id: ref.id, ...datos };
}
export async function leerBiblioteca(bid) {
  if (bid === LIBRO) return bibliotecaLibro();
  const s = await getDoc(doc(db, "bibliotecas", bid));
  return s.exists() ? { id: s.id, ...s.data() } : null;
}
export async function editarBiblioteca(bid, campos) {
  await updateDoc(doc(db, "bibliotecas", bid), { ...limpiar(campos), editada: serverTimestamp() });
}
export async function borrarBiblioteca(bid) {
  const [els, vers] = await Promise.all([getDocs(colElementos(bid)), getDocs(collection(db, "bibliotecas", bid, "versiones"))]);
  const lote = writeBatch(db);
  els.docs.forEach(d => lote.delete(refElemento(bid, d.id)));
  vers.docs.forEach(d => lote.delete(doc(db, "bibliotecas", bid, "versiones", d.id)));
  lote.delete(doc(db, "bibliotecas", bid));
  await lote.commit();
}
export async function elementosDe(bid) {
  const snap = await getDocs(colElementos(bid));
  return snap.docs.map(d => ({ id: d.id, bid, ...d.data() })).sort((a, b) => (a.nombre || "").localeCompare(b.nombre || ""));
}
// Creates (no id) or replaces an element and keeps the library's counts. `todos` = the current elements of the library.
export async function guardarElemento(bid, el, todos = []) {
  const ref = el.id ? refElemento(bid, el.id) : doc(colElementos(bid));
  const { id, bid: _b, ...resto } = el;
  await setDoc(ref, limpiar({ ...resto, editado: Date.now(), creado: resto.creado || Date.now() }));
  if (bid !== LIBRO) {
    const lista = [...todos.filter(x => x.id !== ref.id), { ...el, id: ref.id }];
    await updateDoc(doc(db, "bibliotecas", bid), { cuentas: cuentasDe(lista), editada: serverTimestamp() });
  }
  return ref.id;
}
export async function borrarElemento(bid, eid, todos = []) {
  const lote = writeBatch(db);
  lote.delete(refElemento(bid, eid));
  if (bid !== LIBRO) lote.update(doc(db, "bibliotecas", bid), { cuentas: cuentasDe(todos.filter(x => x.id !== eid)), editada: serverTimestamp() });
  await lote.commit();
}

// ---------- Versions, public catalogue, imports (D3) ----------
export async function versionesDe(bid) {
  const snap = await getDocs(collection(db, "bibliotecas", bid, "versiones"));
  return snap.docs.map(d => ({ n: Number(d.id), ...d.data() })).sort((a, b) => b.n - a.n);
}
const mapa = (els) => Object.fromEntries(els.map(e => [e.id, copiaElemento(e)]));
// Publishes the current elements as version n+1 (keeps the last few) and makes the library visible as chosen.
export async function publicarVersion(b, elementos, { visibilidad, declaracion }) {
  const vers = await versionesDe(b.id);
  const n = (b.version || 0) + 1;
  const cambios = diferencias(vers[0]?.elementos || {}, mapa(elementos));
  const lote = writeBatch(db);
  lote.set(doc(db, "bibliotecas", b.id, "versiones", String(n)), limpiar({ elementos: mapa(elementos), cambios, creada: Date.now() }));
  for (const v of versionesABorrar([n, ...vers.map(v => v.n)])) lote.delete(doc(db, "bibliotecas", b.id, "versiones", String(v)));
  lote.update(doc(db, "bibliotecas", b.id), { version: n, visibilidad, declaracion: !!declaracion, editada: serverTimestamp() });
  await lote.commit();
  return { n, cambios };
}
export async function bibliotecasPublicas() {
  const snap = await getDocs(query(collection(db, "bibliotecas"), where("visibilidad", "==", "publica"), where("oculta", "==", false)));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}
// Elements as the original published them (the last version), falling back to the live elements.
export async function publicadosDe(b) {
  if (b.version) {
    const s = await getDoc(doc(db, "bibliotecas", b.id, "versiones", String(b.version)));
    if (s.exists()) return Object.entries(s.data().elementos || {}).map(([id, e]) => ({ id, ...e }));
  }
  return elementosDe(b.id);
}
// A copy in my profile with an immutable link to the original (the rules check the author and version).
export async function importarBiblioteca(original, perfil) {
  const els = await publicadosDe(original);
  const origen = { bibliotecaId: original.id, autorUid: original.autorUid, autorNombre: original.autorNombre || "", version: original.version || 0 };
  const b = await crearBiblioteca({ nombre: original.nombre, descripcion: original.descripcion || "", perfil, origen });
  const lote = writeBatch(db);
  for (const e of els) lote.set(doc(db, "bibliotecas", b.id, "elementos", e.id), limpiar({ ...copiaElemento(e, { importado: e.id }), creado: Date.now(), editado: Date.now() }));
  lote.update(doc(db, "bibliotecas", b.id), { cuentas: cuentasDe(els) });
  await lote.commit();
  return b;
}
// Brings an imported copy to the original's latest version: imported elements are replaced or removed, my own additions stay.
export async function actualizarCopia(copia, original) {
  const [mios, nuevos] = await Promise.all([elementosDe(copia.id), publicadosDe(original)]);
  const lote = writeBatch(db);
  const ids = new Set(nuevos.map(e => e.id));
  for (const e of mios) if (e.importado && !ids.has(e.importado)) lote.delete(doc(db, "bibliotecas", copia.id, "elementos", e.id));
  for (const e of nuevos) lote.set(doc(db, "bibliotecas", copia.id, "elementos", e.id), limpiar({ ...copiaElemento(e, { importado: e.id }), creado: Date.now(), editado: Date.now() }));
  const quedan = [...mios.filter(e => !e.importado), ...nuevos];
  lote.update(doc(db, "bibliotecas", copia.id), { origen: { ...copia.origen, version: original.version || 0 }, cuentas: cuentasDe(quedan), editada: serverTimestamp() });
  await lote.commit();
}
export async function reportar(b, motivo) {
  await setDoc(doc(collection(db, "reportes")), { bibliotecaId: b.id, nombre: b.nombre, autorUid: b.autorUid, motivo, deUid: uid(), creado: serverTimestamp() });
}
export async function soyAdmin() {
  try { const s = await getDoc(doc(db, "config", "admins")); return !!s.exists() && (s.data().uids || []).includes(uid()); } catch { return false; }
}
export async function ocultarBiblioteca(bid, oculta) {
  await updateDoc(doc(db, "bibliotecas", bid), { oculta });
}

// ---------- Campaign side (D2) ----------
const refCopia = (cid, bid, eid) => doc(db, "campaigns", cid, "biblioteca", `${bid}_${eid}`);
export async function activarEnCampana(cid, bid, activa) {
  await updateDoc(doc(db, "campaigns", cid), { [`bibliotecas.${bid}`]: activa ? limpiar(activa) : deleteField() });
}
export async function copiasDeCampana(cid) {
  const snap = await getDocs(collection(db, "campaigns", cid, "biblioteca"));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}
// Public copies of these elements for the players (revealed or consultable).
export async function publicarEnCampana(cid, bid, elementos, motivo = "revelado") {
  const lote = writeBatch(db);
  for (const e of elementos) lote.set(refCopia(cid, bid, e.id), limpiar({ ...publicoDe(e), bid, eid: e.id, motivo, en: Date.now() }));
  await lote.commit();
}
export async function quitarDeCampana(cid, ids) {
  const lote = writeBatch(db);
  for (const id of ids) lote.delete(doc(db, "campaigns", cid, "biblioteca", id));
  await lote.commit();
}
// A player proposes one of their elements to the DM of a campaign they play in.
export async function proponer(cid, el) {
  const ref = doc(collection(db, "campaigns", cid, "propuestas"));
  await setDoc(ref, limpiar({ deUid: uid(), deNombre: nombreEnPerfil("jugador"), elemento: copiaElemento(el), estado: "pendiente", creada: Date.now() }));
  return ref.id;
}
export async function propuestasDe(cid, soyDm) {
  const q = soyDm ? collection(db, "campaigns", cid, "propuestas") : query(collection(db, "campaigns", cid, "propuestas"), where("deUid", "==", uid()));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}
export async function resolverPropuesta(cid, id, estadoNuevo) {
  await updateDoc(doc(db, "campaigns", cid, "propuestas", id), { estado: estadoNuevo, resuelta: Date.now() });
}

// ---------- Shops (D5): campaigns/{cid}/tiendas/{tid} (DM writes; players read open ones) and their pedidos ----------
export async function tiendasDe(cid, soyDm) {
  const col = collection(db, "campaigns", cid, "tiendas");
  const snap = await getDocs(soyDm ? col : query(col, where("abierta", "==", true)));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}
// Opens (or reopens) a library shop in the campaign; its stock starts from the library each time it is opened fresh.
export async function abrirTienda(cid, el, existente = null) {
  const id = existente?.id || `${el.bid}_${el.id}`;
  const datos = existente ? { abierta: true } : limpiar({ nombre: el.nombre, descripcion: el.datos?.descripcion || "", objetos: el.datos?.objetos || [], abierta: true, bid: el.bid, eid: el.id });
  if (existente) await updateDoc(doc(db, "campaigns", cid, "tiendas", id), datos);
  else await setDoc(doc(db, "campaigns", cid, "tiendas", id), { ...datos, creada: serverTimestamp() });
  return id;
}
export async function editarTienda(cid, tid, campos) {
  await updateDoc(doc(db, "campaigns", cid, "tiendas", tid), limpiar(campos));
}
export async function pedirEnTienda(cid, tid, pedido) {
  const ref = doc(collection(db, "campaigns", cid, "tiendas", tid, "pedidos"));
  await setDoc(ref, limpiar({ ...pedido, deUid: uid(), estado: "pendiente", creado: Date.now() }));
}
export async function pedidosDe(cid, tid, soyDm) {
  const col = collection(db, "campaigns", cid, "tiendas", tid, "pedidos");
  const snap = await getDocs(soyDm ? col : query(col, where("deUid", "==", uid())));
  return snap.docs.map(d => ({ id: d.id, tid, ...d.data() }));
}
export async function resolverPedido(cid, tid, pid, estadoNuevo) {
  await updateDoc(doc(db, "campaigns", cid, "tiendas", tid, "pedidos", pid), { estado: estadoNuevo, resuelto: Date.now() });
}

// Shop offers that were turned down (rejected by the player or withdrawn by the DM) give their stock back once:
// the shop keeps the ids of the offers already returned in `devueltos`.
export async function devolverExistencias(cid, tiendas) {
  const snap = await getDocs(query(collection(db, "campaigns", cid, "tratos"), where("estado", "in", ["rechazado", "cancelado"])));
  const tratos = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(t => t.tienda?.tid);
  const cambiadas = [];
  for (const t of tiendas) {
    const nuevos = tratos.filter(x => x.tienda.tid === t.id && !(t.devueltos || []).includes(x.id));
    if (!nuevos.length) continue;
    const objetos = (t.objetos || []).map(o => ({ ...o }));
    for (const x of nuevos) { const o = objetos.find(y => y.id === x.tienda.itemId); if (o && o.stock != null) o.stock += x.tienda.cantidad || 1; }
    const devueltos = [...(t.devueltos || []), ...nuevos.map(x => x.id)].slice(-200);
    await updateDoc(doc(db, "campaigns", cid, "tiendas", t.id), { objetos: limpiar(objetos), devueltos });
    Object.assign(t, { objetos, devueltos });
    cambiadas.push(t.nombre);
  }
  return cambiadas;
}
