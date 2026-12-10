// Encounters (phase 3b). The game is played at the table: the DM runs everything here, players only watch.
// campaigns/{cid}/encuentros/{eid}            public (party reads): { nombre, estado: preparando|en_curso|terminado,
//                                             ronda, turnoId, orden: [{ id, nombre, tipo: pj|monstruo, sheetId?, clase?, color?,
//                                             iniciales?, vida?, condiciones }] } (no numbers)
// campaigns/{cid}/encuentros/{eid}/dm/privado  DM only: { participantes: [{ id, tipo, nombre, iniciativa, desempate, bonoIni, clase?, color?,
//                                             sheetId? | monstruoId?, ca, pg, pgMax, condiciones, notas }] }
// Monsters show only their name, health state ("vida") and conditions to players; every number stays private.
import { db, doc, collection, getDoc, getDocs, writeBatch, serverTimestamp } from "./firebase.js?v=202612100132";
import { limpiar } from "./personajes.js?v=202612100132";

export { CONDICIONES, VIDA, estadoVida, ordenar, escalaIniciativa, moverEnTabla, moverEnLinea, iniciales, COLORES_PJ, siguienteColor } from "./iniciativa.js?v=202612100132";
import { estadoVida, ordenar, iniciales } from "./iniciativa.js?v=202612100132";

// What players may see.
export function vistaPublica(participantes) {
  return ordenar(participantes).map(p => limpiar({
    id: p.id, nombre: p.nombre, tipo: p.tipo === "monstruo" ? "monstruo" : "pj", sheetId: p.sheetId,
    clase: p.clase, color: p.color, iniciales: p.tipo === "monstruo" ? iniciales(p.nombre) : undefined, rango: p.tipo === "monstruo" ? p.rango || "normal" : undefined,
    vida: p.tipo === "monstruo" ? estadoVida(p.pg, p.pgMax) : undefined, condiciones: p.condiciones || []
  }));
}

// Next / previous turn, skipping defeated monsters; going past the last one starts a new round.
export function moverTurno(participantes, turnoId, ronda, paso = 1) {
  const vivos = ordenar(participantes).filter(p => !(p.tipo === "monstruo" && p.pg <= 0));
  if (!vivos.length) return { turnoId: null, ronda };
  const i = vivos.findIndex(p => p.id === turnoId);
  if (i < 0) return { turnoId: vivos[0].id, ronda: Math.max(1, ronda) };
  let j = i + paso, r = ronda;
  if (j >= vivos.length) { j = 0; r++; }
  if (j < 0) { j = vivos.length - 1; r = Math.max(1, r - 1); }
  return { turnoId: vivos[j].id, ronda: r };
}

export const tirarD20 = (azar = Math.random) => 1 + Math.floor(azar() * 20);
export const nuevoId = () => Math.random().toString(36).slice(2, 10);
export const pxTotal = (participantes, bestiario) => participantes
  .filter(p => p.tipo === "monstruo" && p.pg <= 0)
  .reduce((t, p) => t + (p.px ?? bestiario?.porId[p.monstruoId]?.px ?? 0), 0);

// ---------- Firestore ----------
const refPublico = (cid, eid) => doc(db, "campaigns", cid, "encuentros", eid);
const refPrivado = (cid, eid) => doc(db, "campaigns", cid, "encuentros", eid, "dm", "privado");

export async function encuentros(cid) {
  const snap = await getDocs(collection(db, "campaigns", cid, "encuentros"));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }));
}

export async function leerEncuentro(cid, eid) {
  const [pub, priv] = await Promise.all([getDoc(refPublico(cid, eid)), getDoc(refPrivado(cid, eid))]);
  if (!pub.exists()) return null;
  return { id: eid, ...pub.data(), participantes: priv.exists() ? priv.data().participantes || [] : [] };
}

// Writes both halves together: the private list and the public view derived from it.
export async function guardarEncuentro(cid, e) {
  const lote = writeBatch(db);
  lote.set(refPublico(cid, e.id), limpiar({
    nombre: e.nombre, estado: e.estado, ronda: e.ronda || 0, turnoId: e.turnoId || null,
    orden: vistaPublica(e.participantes), creado: e.creado || serverTimestamp(), actualizado: serverTimestamp()
  }));
  lote.set(refPrivado(cid, e.id), limpiar({ participantes: e.participantes }));
  await lote.commit();
}

export async function crearEncuentro(cid, nombre) {
  const id = nuevoId() + nuevoId();
  await guardarEncuentro(cid, { id, nombre, estado: "preparando", ronda: 0, turnoId: null, participantes: [] });
  return id;
}

export async function borrarEncuentro(cid, eid) {
  const lote = writeBatch(db);
  lote.delete(refPrivado(cid, eid));
  lote.delete(refPublico(cid, eid));
  await lote.commit();
}
