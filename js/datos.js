// All Firestore reads and writes for profiles, campaigns, invites and join requests.
// The structure follows claude/estructura-de-datos.md in the project.
import {
  db, doc, getDoc, setDoc, updateDoc, collection, query, where, getDocs,
  writeBatch, serverTimestamp, arrayUnion, arrayRemove, deleteField
} from "./firebase.js?v=202612172239";
import { estado, nombreEnPerfil } from "./estado.js?v=202612172239";
import { ms } from "./ui.js?v=202612172239";

const uid = () => estado.user.uid;

// ---------- Users and profiles ----------

export async function leerUsuario() {
  const snap = await getDoc(doc(db, "users", uid()));
  estado.usuario = snap.exists() ? snap.data() : null;
  return estado.usuario;
}

export async function crearUsuario(nombre, perfil) {
  const datos = {
    displayName: nombre,
    profiles: { [perfil]: { name: nombre, active: true } },
    activeProfile: perfil,
    createdAt: serverTimestamp()
  };
  await setDoc(doc(db, "users", uid()), datos);
  return leerUsuario();
}

// Switches to a profile, creating it first if the user doesn't have it yet.
export async function cambiarPerfil(perfil) {
  const cambios = { activeProfile: perfil };
  if (!estado.usuario.profiles?.[perfil]?.active) {
    cambios[`profiles.${perfil}`] = { name: estado.usuario.displayName, active: true };
  }
  await updateDoc(doc(db, "users", uid()), cambios);
  return leerUsuario();
}

export async function renombrarPerfil(perfil, nombre) {
  await updateDoc(doc(db, "users", uid()), { [`profiles.${perfil}.name`]: nombre });
  return leerUsuario();
}

// ---------- Campaigns ----------

const porFecha = (a, b) => ms(b.createdAt) - ms(a.createdAt);

export async function misCampanasDM() {
  const q = query(collection(db, "campaigns"), where("dmUid", "==", uid()));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort(porFecha);
}

export async function misCampanasJugador() {
  const q = query(collection(db, "campaigns"), where("memberUids", "array-contains", uid()));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort(porFecha);
}

// The DM deletes a campaign for everyone. A marker in campanasBorradas lets each player's app drop it from their
// characters; the campaign's own documents (sheets, history, convoy…) stay orphaned and unreadable (the rules check the
// campaign exists). Players' personal originals are separate documents and stay as they were.
export async function borrarCampana(c) {
  await setDoc(doc(db, "campanasBorradas", c.id), { nombre: c.name || "", dmUid: uid(), en: serverTimestamp() });
  if (c.inviteCode) { const l = writeBatch(db); l.delete(doc(db, "invites", c.inviteCode)); await l.commit().catch(e => console.warn(e)); }
  const mios = await getDocs(query(collection(db, "characters"), where("ownerUid", "==", uid())));
  for (const d of mios.docs) {
    const lista = d.data().campaigns || [];
    if (lista.some(x => x.campaignId === c.id)) await updateDoc(d.ref, { campaigns: lista.filter(x => x.campaignId !== c.id), updatedAt: serverTimestamp() });
  }
  const lote = writeBatch(db); lote.delete(doc(db, "campaigns", c.id)); await lote.commit();
}

export async function leerCampana(id) {
  const snap = await getDoc(doc(db, "campaigns", id));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

// reglas: { carga: "libre" | "srd" | "detallada", pesoMonedas } (how carrying weight works in this campaign).
export async function crearCampana({ nombre, descripcion, reglas = { carga: "libre", pesoMonedas: false } }) {
  const ref = doc(collection(db, "campaigns"));
  await setDoc(ref, {
    name: nombre,
    description: descripcion,
    dmUid: uid(),
    dmName: nombreEnPerfil("dm"),
    memberUids: [],
    members: {},
    levelingType: "hitos",
    reglas,
    settings: { acceptVisitors: true, approvalRequired: true, allowMerges: true },
    inviteCode: null,
    createdAt: serverTimestamp()
  });
  await nuevoCodigo(ref.id, nombre, null);
  return ref.id;
}

export async function editarCampana(id, { nombre, descripcion }) {
  await updateDoc(doc(db, "campaigns", id), { name: nombre, description: descripcion });
}

export async function editarReglas(id, reglas) {
  await updateDoc(doc(db, "campaigns", id), { reglas });
}

// ---------- Invite codes ----------

const LETRAS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I/L to avoid confusion

function codigoAleatorio() {
  const numeros = new Uint32Array(6);
  crypto.getRandomValues(numeros);
  return Array.from(numeros, n => LETRAS[n % LETRAS.length]).join("");
}

export function enlaceInvitacion(codigo) {
  return `${location.origin}${location.pathname}#/unirse/${codigo}`;
}

// Creates a new active code for a campaign and turns the previous one off.
export async function nuevoCodigo(campanaId, campanaNombre, codigoAnterior) {
  if (codigoAnterior) {
    await updateDoc(doc(db, "invites", codigoAnterior), { active: false });
  }
  let codigo;
  for (let intento = 0; intento < 5; intento++) {
    codigo = codigoAleatorio();
    const existe = await getDoc(doc(db, "invites", codigo));
    if (!existe.exists()) break;
  }
  await setDoc(doc(db, "invites", codigo), {
    campaignId: campanaId,
    campaignName: campanaNombre,
    dmName: nombreEnPerfil("dm"),
    createdBy: uid(),
    active: true,
    createdAt: serverTimestamp()
  });
  await updateDoc(doc(db, "campaigns", campanaId), { inviteCode: codigo });
  return codigo;
}

export async function desactivarCodigo(campanaId, codigo) {
  await updateDoc(doc(db, "invites", codigo), { active: false });
  await updateDoc(doc(db, "campaigns", campanaId), { inviteCode: null });
}

export async function leerInvitacion(codigo) {
  const snap = await getDoc(doc(db, "invites", codigo.toUpperCase()));
  return snap.exists() ? { code: snap.id, ...snap.data() } : null;
}

// ---------- Join requests ----------

const idSolicitud = (u) => `join_${u}`;

// Player side: sends (or re-sends) a join request using an invite.
// Returns "enviada", "ya_pendiente" or "ya_miembro".
// `personaje`: name of the character the player comes with (sent right after, as a pending sheet), shown to the DM.
export async function enviarSolicitud(invitacion, personaje = "") {
  const cid = invitacion.campaignId;
  const ref = doc(db, "campaigns", cid, "requests", idSolicitud(uid()));
  const puntero = doc(db, "users", uid(), "myRequests", cid);

  const yaTengo = await getDoc(puntero);
  if (yaTengo.exists()) {
    const actual = await getDoc(ref);
    const status = actual.exists() ? actual.data().status : null;
    if (status === "pendiente") return "ya_pendiente";
    if (status === "aprobada" && await soyMiembro(cid)) return "ya_miembro";
  }

  const datos = {
    type: "unirse",
    fromUid: uid(),
    fromName: nombreEnPerfil("player"),
    inviteCode: invitacion.code,
    ...(personaje ? { characterName: personaje } : {}),
    status: "pendiente",
    createdAt: serverTimestamp(),
    resolvedAt: null
  };
  const lote = writeBatch(db);
  if (yaTengo.exists()) lote.update(ref, datos);
  else lote.set(ref, datos);
  lote.set(puntero, {
    campaignId: cid,
    campaignName: invitacion.campaignName,
    dmName: invitacion.dmName || "",
    requestId: idSolicitud(uid()),
    createdAt: serverTimestamp()
  });
  await lote.commit();
  return "enviada";
}

async function soyMiembro(cid) {
  try {
    const c = await leerCampana(cid);
    return !!c && c.memberUids.includes(uid());
  } catch {
    return false; // not readable means not a member
  }
}

// Player side: my requests with their current status.
export async function misSolicitudes() {
  const punteros = await getDocs(collection(db, "users", uid(), "myRequests"));
  const lista = await Promise.all(punteros.docs.map(async p => {
    const info = p.data();
    try {
      const s = await getDoc(doc(db, "campaigns", info.campaignId, "requests", info.requestId));
      return { ...info, status: s.exists() ? s.data().status : "desconocido" };
    } catch {
      return { ...info, status: "desconocido" };
    }
  }));
  return lista.sort(porFecha);
}

// DM side: pending requests of a campaign.
export async function solicitudesPendientes(cid) {
  const q = query(collection(db, "campaigns", cid, "requests"), where("status", "==", "pendiente"));
  const snap = await getDocs(q);
  return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => ms(a.createdAt) - ms(b.createdAt));
}

// DM side: approve (adds the player to the campaign) or reject.
export async function responderSolicitud(cid, solicitud, aprobar) {
  const lote = writeBatch(db);
  lote.update(doc(db, "campaigns", cid, "requests", solicitud.id), {
    status: aprobar ? "aprobada" : "rechazada",
    resolvedAt: serverTimestamp()
  });
  if (aprobar) {
    lote.update(doc(db, "campaigns", cid), {
      memberUids: arrayUnion(solicitud.fromUid),
      [`members.${solicitud.fromUid}`]: { name: solicitud.fromName, joinedAt: serverTimestamp() }
    });
  }
  await lote.commit();
}

// DM removes a player, or a player leaves (same write, the rules check who does it).
export async function quitarDeCampana(cid, jugadorUid) {
  // Loans and companions this player had in the campaign end first (while they can still write).
  const asignadas = await getDocs(query(collection(db, "campaigns", cid, "sheets"), where("jugadorUid", "==", jugadorUid)));
  if (asignadas.docs.length) {
    const lote = writeBatch(db);
    asignadas.docs.forEach(d => lote.update(doc(db, "campaigns", cid, "sheets", d.id), { jugadorUid: null, jugadorNombre: null, asignacion: null, acompanaA: null, asignadoEn: null, updatedAt: serverTimestamp() }));
    await lote.commit();
  }
  await updateDoc(doc(db, "campaigns", cid), {
    memberUids: arrayRemove(jugadorUid),
    [`members.${jugadorUid}`]: deleteField()
  });
}

export const salirDeCampana = (cid) => quitarDeCampana(cid, uid());

// Crónica (A5): the table's organisation `mesa {horario, lugar, minimo, notas}` and the DM's summary of the last session
// `ultimaVez {texto, sesion, editado}` live on the campaign doc (the DM writes, members read).
export async function guardarMesa(cid, mesa) {
  await updateDoc(doc(db, "campaigns", cid), { mesa });
}
export async function guardarUltimaVez(cid, { texto, sesion }) {
  await updateDoc(doc(db, "campaigns", cid), { ultimaVez: { texto, sesion: sesion || null, editado: serverTimestamp() } });
}

// ---------- Sessions and attendance (phase B) ----------
// campaigns/{cid}/sesiones/{id}; the DM writes everything, each player only their own entry in `asistencia`.
const colSesiones = (cid) => collection(db, "campaigns", cid, "sesiones");
export async function sesionesDe(cid) {
  const snap = await getDocs(colSesiones(cid));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}
export async function crearSesion(cid, { numero, fecha, lugar, nota }) {
  const ref = doc(colSesiones(cid));
  await setDoc(ref, { numero, fecha, lugar: lugar || "", nota: nota || "", estado: "programada", asistencia: {},
    creada: serverTimestamp(), creadaPor: uid() });
  return ref.id;
}
// DM: date/place/note, closing (jugada + resumen) or cancelling (cancelada + motivo).
export async function editarSesion(cid, id, campos) {
  await updateDoc(doc(db, "campaigns", cid, "sesiones", id), { ...campos, editada: serverTimestamp() });
}
export async function borrarSesion(cid, id) {
  const lote = writeBatch(db); lote.delete(doc(db, "campaigns", cid, "sesiones", id)); await lote.commit();
}
// A player's answer (only their own key; the rules check it).
export async function responderAsistencia(cid, id, respuesta) {
  await updateDoc(doc(db, "campaigns", cid, "sesiones", id), { [`asistencia.${uid()}`]: { ...respuesta, en: serverTimestamp() } });
}

// ---------- Memorial (phase C) ----------
// campaigns/{cid}/momentos/{id}: the DM writes; players may only list the public ones (the query must say so for the rules).
const colMomentos = (cid) => collection(db, "campaigns", cid, "momentos");
export async function momentosDe(cid, soyDm) {
  const snap = await getDocs(soyDm ? colMomentos(cid) : query(colMomentos(cid), where("secreto", "==", false)));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}
export async function crearMomento(cid, m) {
  const ref = doc(colMomentos(cid));
  await setDoc(ref, { titulo: m.titulo, texto: m.texto || "", tipo: m.tipo || "otro", sesion: m.sesion || null,
    personajes: m.personajes || [], nombres: m.nombres || [], secreto: !!m.secreto, destacado: !!m.destacado,
    creado: serverTimestamp(), autorUid: uid() });
  return ref.id;
}
export async function editarMomento(cid, id, campos) {
  await updateDoc(doc(db, "campaigns", cid, "momentos", id), campos);
}
export async function borrarMomento(cid, id) {
  const lote = writeBatch(db); lote.delete(doc(db, "campaigns", cid, "momentos", id)); await lote.commit();
}
// A fallen character (from a public "Caído" moment); `null` brings them back. Only the DM; the sheet itself doesn't change.
export async function marcarCaido(cid, sid, momentoId) {
  await updateDoc(doc(db, "campaigns", cid, "sheets", sid), { caido: momentoId ? { momentoId, en: serverTimestamp() } : deleteField() });
}

// XP levelling (A9): the party's shared XP (each member's XP) lives on the campaign doc; only the DM writes it.
export async function guardarXpGrupo(cid, xp) {
  await updateDoc(doc(db, "campaigns", cid), { xpGrupo: Math.max(0, Math.floor(xp)) });
}
