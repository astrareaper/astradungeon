// Firestore reads and writes for characters and their campaign copies.
import {
  db, doc, getDoc, setDoc, updateDoc, collection, query, where, getDocs, writeBatch, serverTimestamp
} from "./firebase.js";
import { estado, nombreEnPerfil } from "./estado.js";
import { ms } from "./ui.js";

const uid = () => estado.user.uid;

export async function crearPersonaje(hoja) {
  const ref = doc(collection(db, "characters"));
  await setDoc(ref, {
    ownerUid: uid(),
    name: hoja.historia.nombre || "Sin nombre",
    sheet: hoja,
    campaigns: [],
    origin: {},
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
  return ref.id;
}

export async function guardarPersonaje(id, hoja) {
  await updateDoc(doc(db, "characters", id), { sheet: hoja, name: hoja.historia.nombre || "Sin nombre", updatedAt: serverTimestamp() });
}

export async function misPersonajes() {
  const snap = await getDocs(query(collection(db, "characters"), where("ownerUid", "==", uid())));
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => ms(b.updatedAt) - ms(a.updatedAt));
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
    ownerUid: uid(), name: hoja.historia.nombre, sheet: hoja, campaigns: [],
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
    mode: "principal", status: "pendiente", sheet: personaje.sheet,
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

// Status of each campaign copy, read from the campaign itself.
export async function estadoEnCampanas(personaje) {
  return Promise.all((personaje.campaigns || []).map(async c => {
    try {
      const s = await getDoc(doc(db, "campaigns", c.campaignId, "sheets", c.sheetId));
      return { ...c, status: s.exists() ? s.data().status : "desconocido" };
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

export async function guardarHojaCampana(cid, sid, hoja) {
  await updateDoc(doc(db, "campaigns", cid, "sheets", sid), { sheet: hoja, name: hoja.historia.nombre || "Sin nombre", updatedAt: serverTimestamp() });
}
