// Firestore reads and writes for characters and their campaign copies.
import {
  db, doc, getDoc, setDoc, updateDoc, collection, query, where, getDocs, writeBatch, runTransaction, serverTimestamp, deleteField
} from "./firebase.js?v=202612172250";
import { estado, nombreEnPerfil } from "./estado.js?v=202612172250";
import { ms, toast } from "./ui.js?v=202612172250";

const uid = () => estado.user.uid;

// Firestore rejects `undefined`: a JSON round trip drops it (and turns it into null inside arrays).
export const limpiar = (x) => JSON.parse(JSON.stringify(x));

// perfil "dm": a character of the DM's own (DM home → Personajes), kept apart from the player's "Mis personajes".
export async function crearPersonaje(hoja, origen = {}, perfil = "player") {
  const ref = doc(collection(db, "characters"));
  await setDoc(ref, {
    ownerUid: uid(), perfil,
    name: hoja.historia.nombre || "Sin nombre",
    sheet: limpiar(hoja),
    campaigns: [],
    origin: origen,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
  return ref.id;
}

export async function guardarPersonaje(id, hoja) {
  await updateDoc(doc(db, "characters", id), { sheet: limpiar(hoja), name: hoja.historia.nombre || "Sin nombre", updatedAt: serverTimestamp() });
}

// Playground fields of a personal character (modoLibre, respaldos = checkpoints) and, optionally, its sheet.
export async function guardarModoLibre(id, campos) {
  const datos = { ...campos, updatedAt: serverTimestamp() };
  if (campos.sheet) { datos.sheet = limpiar(campos.sheet); datos.name = campos.sheet.historia?.nombre || "Sin nombre"; }
  if (campos.respaldos) datos.respaldos = limpiar(campos.respaldos);
  await updateDoc(doc(db, "characters", id), datos);
}

export async function misPersonajes(perfil = "player") {
  const snap = await getDocs(query(collection(db, "characters"), where("ownerUid", "==", uid())));
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(p => (p.perfil === "dm") === (perfil === "dm")).sort((a, b) => ms(b.updatedAt) - ms(a.updatedAt));
}

export async function leerPersonaje(id) {
  const snap = await getDoc(doc(db, "characters", id));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

// Deleting is only allowed while the character isn't in any campaign (legacy flow comes later).
export async function eliminarPersonaje(personaje) {
  if (personaje.campaigns?.length) throw new Error("Este personaje está en una campaña. Por ahora solo se pueden eliminar personajes que no estén en ninguna campaña.");
  const lote = writeBatch(db);
  lote.delete(doc(db, "characters", personaje.id));
  await lote.commit();
}

export async function copiarPersonaje(personaje) {
  const hoja = structuredClone(personaje.sheet);
  hoja.historia.nombre = `${hoja.historia.nombre || "Sin nombre"} (copia)`;
  const ref = doc(collection(db, "characters"));
  await setDoc(ref, {
    ownerUid: uid(), perfil: personaje.perfil || "player", name: hoja.historia.nombre, sheet: hoja, campaigns: [],
    origin: { clonedFrom: personaje.id }, createdAt: serverTimestamp(), updatedAt: serverTimestamp()
  });
  return ref.id;
}

// Sends a copy of the character to a campaign as its Principal, pending DM approval.
export async function enviarACampana(personaje, campana) {
  if (personaje.campaigns?.some(c => c.campaignId === campana.id)) throw new Error("Este personaje ya está en esa campaña.");
  const hojaRef = doc(collection(db, "campaigns", campana.id, "sheets"));
  const solicitudId = `pj_${hojaRef.id}`;
  const lote = writeBatch(db);
  lote.set(hojaRef, {
    characterId: personaje.id, ownerUid: uid(), ownerName: nombreEnPerfil("player"),
    name: personaje.sheet.historia.nombre || "Sin nombre",
    mode: "principal", status: "pendiente", sheet: limpiar(personaje.sheet),
    // the profile's accent colour: used on approval if nobody in the campaign has it
    ...(Number.isInteger(estado.usuario?.colorPerfil) ? { colorPreferido: estado.usuario.colorPerfil } : {}),
    createdAt: serverTimestamp(), updatedAt: serverTimestamp()
  });
  lote.set(doc(db, "campaigns", campana.id, "requests", solicitudId), {
    type: "nuevo_personaje", fromUid: uid(), fromName: nombreEnPerfil("player"),
    sheetId: hojaRef.id, characterName: personaje.sheet.historia.nombre || "Sin nombre",
    status: "pendiente", createdAt: serverTimestamp(), resolvedAt: null
  });
  lote.set(doc(db, "users", uid(), "myRequests", `${campana.id}__${solicitudId}`), {
    campaignId: campana.id, campaignName: campana.name, dmName: campana.dmName || "",
    requestId: solicitudId, type: "nuevo_personaje", characterName: personaje.sheet.historia.nombre || "",
    createdAt: serverTimestamp()
  });
  lote.update(doc(db, "characters", personaje.id), {
    campaigns: [...(personaje.campaigns || []), { campaignId: campana.id, campaignName: campana.name, sheetId: hojaRef.id, mode: "principal" }],
    updatedAt: serverTimestamp()
  });
  await lote.commit();
}

// DM: puts a copy of one of their own characters into one of their campaigns as a PNJ, active straight away.
export async function anadirPnjACampana(personaje, campana) {
  if (personaje.campaigns?.some(c => c.campaignId === campana.id)) throw new Error("Este personaje ya está en esa campaña.");
  const hojaRef = doc(collection(db, "campaigns", campana.id, "sheets"));
  const lote = writeBatch(db);
  lote.set(hojaRef, {
    characterId: personaje.id, ownerUid: uid(), ownerName: nombreEnPerfil("dm"),
    name: personaje.sheet.historia.nombre || "Sin nombre",
    mode: "pnj", status: "activo", sheet: limpiar(personaje.sheet),
    createdAt: serverTimestamp(), updatedAt: serverTimestamp()
  });
  lote.update(doc(db, "characters", personaje.id), {
    campaigns: [...(personaje.campaigns || []), { campaignId: campana.id, campaignName: campana.name, sheetId: hojaRef.id, mode: "pnj" }],
    updatedAt: serverTimestamp()
  });
  await lote.commit();
  return hojaRef.id;
}

// Status of each campaign copy, read from the campaign itself.
// A campaign its DM deleted leaves a marker (`campanasBorradas/{cid}`): the owner's entry is dropped from the character.
export async function estadoEnCampanas(personaje) {
  const lista = await Promise.all((personaje.campaigns || []).map(async c => {
    let s = null;
    try { s = await getDoc(doc(db, "campaigns", c.campaignId, "sheets", c.sheetId)); } catch {}
    if (s?.exists()) return { ...c, status: s.data().status, sheet: s.data().sheet, color: s.data().color };
    try { if ((await getDoc(doc(db, "campanasBorradas", c.campaignId))).exists()) return { ...c, status: "borrada" }; } catch {}
    return { ...c, status: "desconocido" };
  }));
  const borradas = lista.filter(c => c.status === "borrada");
  if (borradas.length && personaje.ownerUid === uid()) {
    const quedan = (personaje.campaigns || []).filter(c => !borradas.some(b => b.campaignId === c.campaignId));
    await updateDoc(doc(db, "characters", personaje.id), { campaigns: quedan, updatedAt: serverTimestamp() }).catch(e => console.warn(e));
    personaje.campaigns = quedan;
    toast(`${borradas.map(b => `«${b.campaignName}»`).join(", ")} ya no existe: su DM la borró. ${personaje.name} sigue en tus personajes.`);
  }
  return lista.filter(c => c.status !== "borrada");
}

// Removes a rejected campaign entry from the character so it can be sent again.
export async function quitarCampanaDeLista(personaje, campaignId) {
  await updateDoc(doc(db, "characters", personaje.id), {
    campaigns: (personaje.campaigns || []).filter(c => c.campaignId !== campaignId),
    updatedAt: serverTimestamp()
  });
}

// ---------- DM side ----------

export async function hojasDeCampana(cid) {
  const snap = await getDocs(collection(db, "campaigns", cid, "sheets"));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function leerHojaCampana(cid, sid) {
  const snap = await getDoc(doc(db, "campaigns", cid, "sheets", sid));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

// `color`: the accent colour the sheet gets when approved (the first one nobody uses).
export async function responderPersonaje(cid, solicitud, aprobar, nota = "", color = null, colorPendiente = false) {
  const lote = writeBatch(db);
  lote.update(doc(db, "campaigns", cid, "requests", solicitud.id), {
    status: aprobar ? "aprobada" : "rechazada", dmResponse: nota, resolvedAt: serverTimestamp()
  });
  lote.update(doc(db, "campaigns", cid, "sheets", solicitud.sheetId), {
    status: aprobar ? "activo" : "rechazado", ...(aprobar && Number.isInteger(color) ? { color } : {}),
    ...(aprobar && colorPendiente ? { colorPendiente: true } : {}), updatedAt: serverTimestamp()
  });
  await lote.commit();
}

// The accent colour of a campaign sheet (its owner, whoever plays it or the DM).
export async function ponerColor(cid, sid, color) {
  await updateDoc(doc(db, "campaigns", cid, "sheets", sid), { color, colorPendiente: deleteField(), updatedAt: serverTimestamp() });
}

// Saves a campaign sheet together with its history entry (the security rules require both).
// `antes` is the version this edit started from. The stored sheet is read again inside a transaction,
// and only the sections this edit changed are applied on top of it, so changes made meanwhile
// (by the DM, the player or another tab) are kept instead of rejected or overwritten.
export async function guardarHojaCampana(cid, sid, hoja, antes, { rol = "player", tipo = "edit", motivo = "" } = {}) {
  const hojaRef = doc(db, "campaigns", cid, "sheets", sid);
  const mia = limpiar(hoja);
  const base = limpiar(antes);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(hojaRef);
    if (!snap.exists()) throw Object.assign(new Error("Esta hoja ya no existe."), { code: "not-found" });
    const previo = snap.data().sheet || {};
    const despues = { ...previo };
    for (const k of new Set([...Object.keys(base), ...Object.keys(mia)])) {
      if (JSON.stringify(base[k]) === JSON.stringify(mia[k])) continue; // this edit didn't touch it
      if (k in mia) despues[k] = mia[k]; else delete despues[k];
    }
    if (!escribirCambioHoja(tx, cid, sid, previo, despues, { rol, tipo, motivo })) return previo; // nothing new to save
    return despues;
  });
}

// Writes a campaign sheet change plus its history entry inside a transaction (the rules require both).
// Used by guardarHojaCampana and by the convoy (js/convoy.js). Returns false when nothing changed.
export function escribirCambioHoja(tx, cid, sid, previo, despues, { rol = "player", tipo = "edit", motivo = "" } = {}) {
  const campos = camposCambiados(previo, despues);
  if (!campos.length) return false;
  const hojaRef = doc(db, "campaigns", cid, "sheets", sid);
  const cambioRef = doc(collection(db, "campaigns", cid, "sheets", sid, "history"));
  tx.set(cambioRef, {
    byUid: uid(), byName: nombreEnPerfil(rol === "dm" ? "dm" : "player"), byRole: rol, kind: tipo,
    at: serverTimestamp(), antes: previo, despues, campos,
    // convoy moves are already logged in the convoy history, so they don't raise an alert
    alert: rol !== "dm" && tipo !== "convoy" && hayAlerta(previo, despues), reason: motivo
  });
  tx.update(hojaRef, {
    sheet: despues, name: despues.historia?.nombre || "Sin nombre", lastChangeId: cambioRef.id, updatedAt: serverTimestamp()
  });
  return true;
}

// Which sections of the sheet changed, in words (for the history list).
function camposCambiados(a, b) {
  const nombres = { estado: "estado en juego", inventario: "inventario", historia: "historia", identidad: "identidad y nivel",
    caracteristicas: "características", elecciones: "elecciones (subida de nivel)", ajustes: "valores fijados por el DM", rasgosPropios: "rasgos personalizados" };
  return Object.keys({ ...a, ...b }).filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map(k => nombres[k] || k);
}

// A player change that the DM should look at: level-up choices, gold going up or new items appearing.
function hayAlerta(a, b) {
  // Level-up choices made by the player are flagged so the DM sees and can review them.
  if (JSON.stringify(a.elecciones || {}) !== JSON.stringify(b.elecciones || {})) return true;
  if ((b.inventario?.oro || 0) > (a.inventario?.oro || 0)) return true;
  const cantidades = (inv) => Object.fromEntries((inv?.objetos || []).map(o => [o.id, o.cantidad]));
  const ca = cantidades(a.inventario), cb = cantidades(b.inventario);
  return Object.entries(cb).some(([id, n]) => n > (ca[id] || 0));
}

export async function historialHoja(cid, sid) {
  const snap = await getDocs(collection(db, "campaigns", cid, "sheets", sid, "history"));
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((x, y) => ms(y.at) - ms(x.at));
}

// ---------- Checkpoints (DM) ----------

export async function crearPuntoControl(cid, nombre, hojas, automatico = false) {
  const ref = doc(collection(db, "campaigns", cid, "checkpoints"));
  await setDoc(ref, {
    name: nombre, auto: automatico, createdBy: uid(), at: serverTimestamp(),
    sheets: Object.fromEntries(hojas.map(h => [h.id, { name: h.name, sheet: limpiar(h.sheet) }]))
  });
  return ref.id;
}

export async function puntosDeControl(cid) {
  const snap = await getDocs(collection(db, "campaigns", cid, "checkpoints"));
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((x, y) => ms(y.at) - ms(x.at));
}

// ---------- Who plays a campaign sheet: loans, companions, handing over, availability ----------
// A sheet can be played by someone other than its owner:
//   jugadorUid / jugadorNombre: who plays it now; asignacion: "prestamo" | "acompanante"; acompanaA: sheetId it goes with.
// Loans: a DM character (PNJ), or a player's character whose owner marked it "cubranme" (they'll be absent).
// Companions: DM characters only. Handing a PNJ over for good ("principal") goes through entregas/{sid}.
// disponibilidad (owner only): null (plays it), "bloqueado" (absent, nobody uses it), "cubranme" (absent, the DM may lend it).
export const controlDe = (h) => h.jugadorUid || h.ownerUid;
// Do I play this sheet as a player? (a DM's own PNJ only counts once it is lent or given to someone)
export const loJuega = (h, quien) => h.mode === "pnj" ? h.jugadorUid === quien : controlDe(h) === quien;
const SIN_ASIGNACION = { jugadorUid: null, jugadorNombre: null, asignacion: null, acompanaA: null, asignadoEn: null };

// Short label for a sheet that someone plays without owning it (for chips, cards and banners).
export function textoAsignacion(h, hojas = []) {
  if (!h.jugadorUid) return "";
  if (h.asignacion === "acompanante") {
    const de = hojas.find(x => x.id === h.acompanaA);
    return de ? `Acompañante de ${de.name}` : "Acompañante";
  }
  return h.mode === "pnj" ? "Préstamo del DM" : `Cubriendo a ${h.ownerName || "un jugador"}`;
}

// Whoever chooses the level-up picks of a sheet: null means the recommended picks go in automatically (PNJ).
export function quienElige(h) {
  if (h.mode === "pnj") return h.asignacion === "acompanante" ? h.jugadorUid : null;
  return h.ownerUid;
}

// DM: a sheet is played by a member (loan or companion).
export async function asignarHoja(cid, sid, { uid: para, nombre, asignacion, acompanaA = null }) {
  await updateDoc(doc(db, "campaigns", cid, "sheets", sid), {
    jugadorUid: para, jugadorNombre: nombre || "", asignacion, acompanaA: asignacion === "acompanante" ? acompanaA : null,
    asignadoEn: serverTimestamp(), updatedAt: serverTimestamp()
  });
}

// DM, owner or the player who has it: the loan or companionship ends.
export async function liberarHoja(cid, sid) {
  await updateDoc(doc(db, "campaigns", cid, "sheets", sid), { ...SIN_ASIGNACION, updatedAt: serverTimestamp() });
}

// Owner: "Juego yo" (null) / "bloqueado" / "cubranme". Leaving "cubranme" ends a loan of the sheet.
export async function marcarDisponibilidad(cid, h, valor) {
  const campos = { disponibilidad: valor || null, updatedAt: serverTimestamp() };
  if (valor !== "cubranme" && h.jugadorUid) Object.assign(campos, SIN_ASIGNACION);
  await updateDoc(doc(db, "campaigns", cid, "sheets", h.id), campos);
}

// Sheets of a campaign that I play without owning them (loans and companions).
export async function hojasAsignadasA(cid, quien = uid()) {
  const snap = await getDocs(query(collection(db, "campaigns", cid, "sheets"), where("jugadorUid", "==", quien)));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

// ---------- Handing a PNJ over to a player as their own character ----------
export async function ofrecerEntrega(cid, h, { uid: para, nombre }) {
  await setDoc(doc(db, "campaigns", cid, "entregas", h.id), {
    sheetId: h.id, paraUid: para, paraNombre: nombre || "", nombrePj: h.name || "Sin nombre", tipo: "principal",
    estado: "ofrecida", deUid: uid(), creado: serverTimestamp()
  });
}

export async function entregasDeCampana(cid) {
  const snap = await getDocs(collection(db, "campaigns", cid, "entregas"));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function misEntregas(cid) {
  const snap = await getDocs(query(collection(db, "campaigns", cid, "entregas"), where("paraUid", "==", uid())));
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(e => e.estado === "ofrecida");
}

export async function retirarEntrega(cid, sid) {
  await updateDoc(doc(db, "campaigns", cid, "entregas", sid), { estado: "retirada", resuelta: serverTimestamp() });
}

export async function rechazarEntrega(cid, e) {
  await updateDoc(doc(db, "campaigns", cid, "entregas", e.id), { estado: "rechazada", resuelta: serverTimestamp() });
}

// The player accepts: the character becomes theirs (a new personal original) and the campaign copy their Principal.
export async function aceptarEntrega(campana, e) {
  const cid = campana.id;
  const h = await leerHojaCampana(cid, e.sheetId);
  if (!h) throw new Error("Este personaje ya no está en la campaña.");
  const pjRef = doc(collection(db, "characters"));
  const lote = writeBatch(db);
  lote.set(pjRef, {
    ownerUid: uid(), perfil: "player", name: h.sheet.historia?.nombre || h.name || "Sin nombre", sheet: limpiar(h.sheet),
    campaigns: [{ campaignId: cid, campaignName: campana.name, sheetId: h.id, mode: "principal" }],
    origin: { entregadoPor: e.deUid, campana: cid }, createdAt: serverTimestamp(), updatedAt: serverTimestamp()
  });
  lote.update(doc(db, "campaigns", cid, "sheets", h.id), {
    ...SIN_ASIGNACION, ownerUid: uid(), ownerName: nombreEnPerfil("player"), mode: "principal", characterId: pjRef.id,
    disponibilidad: null, updatedAt: serverTimestamp()
  });
  lote.update(doc(db, "campaigns", cid, "entregas", e.id), { estado: "aceptada", resuelta: serverTimestamp() });
  await lote.commit();
  return pjRef.id;
}

// DM: campaign entries of their own character whose sheet was handed over (or deleted) leave its list.
export async function limpiarEntregados(personaje) {
  const quedan = [];
  for (const c of personaje.campaigns || []) {
    try {
      const s = await getDoc(doc(db, "campaigns", c.campaignId, "sheets", c.sheetId));
      if (s.exists() && s.data().ownerUid === uid()) quedan.push(c);
    } catch { quedan.push(c); }
  }
  if (quedan.length === (personaje.campaigns || []).length) return personaje;
  await updateDoc(doc(db, "characters", personaje.id), { campaigns: quedan, updatedAt: serverTimestamp() });
  return { ...personaje, campaigns: quedan };
}
