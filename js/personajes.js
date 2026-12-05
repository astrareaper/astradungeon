// Firestore reads and writes for characters and their campaign copies.
import {
  db, doc, getDoc, setDoc, updateDoc, collection, query, where, getDocs, writeBatch, runTransaction, serverTimestamp
} from "./firebase.js?v=202612050425";
import { estado, nombreEnPerfil } from "./estado.js?v=202612050425";
import { ms } from "./ui.js?v=202612050425";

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
export async function estadoEnCampanas(personaje) {
  return Promise.all((personaje.campaigns || []).map(async c => {
    try {
      const s = await getDoc(doc(db, "campaigns", c.campaignId, "sheets", c.sheetId));
      return { ...c, status: s.exists() ? s.data().status : "desconocido", sheet: s.exists() ? s.data().sheet : null };
    } catch {
      return { ...c, status: "desconocido" };
    }
  }));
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

export async function responderPersonaje(cid, solicitud, aprobar, nota = "") {
  const lote = writeBatch(db);
  lote.update(doc(db, "campaigns", cid, "requests", solicitud.id), {
    status: aprobar ? "aprobada" : "rechazada", dmResponse: nota, resolvedAt: serverTimestamp()
  });
  lote.update(doc(db, "campaigns", cid, "sheets", solicitud.sheetId), {
    status: aprobar ? "activo" : "rechazado", updatedAt: serverTimestamp()
  });
  await lote.commit();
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
