// Notification rules (pure, block A4). Two levels with their own colour in the bell:
// "para_ti" (yellow): addressed to you (your uid, or "dm" for the DM) or waiting for your action;
// "campana" (blue): the campaign log, sent to everyone. Older than DIAS_VISIBLES days, a notice no longer shows.
export const DIAS_VISIBLES = 90;

// A notice's level: the stored one, else derived from who it was sent to.
export function nivelAviso(a) {
  if (a?.nivel === "para_ti" || a?.nivel === "campana") return a.nivel;
  return (a?.para || ["todos"]).includes("todos") ? "campana" : "para_ti";
}
// The level stored when sending.
export const nivelDePara = (para) => (Array.isArray(para) ? para : [para]).includes("todos") ? "campana" : "para_ti";

// Only recent notices (`msDe` turns a Firestore timestamp into milliseconds; a pending one counts as now).
export function recientes(avisos, ahora = Date.now(), msDe = (t) => t?.toMillis ? t.toMillis() : ahora) {
  const limite = ahora - DIAS_VISIBLES * 86400000;
  return avisos.filter(a => msDe(a.creado) >= limite);
}

// Unread counts by level for one person.
export function cuentas(avisos, uid) {
  const r = { para_ti: 0, campana: 0 };
  for (const a of avisos) if (!(a.leidoPor || []).includes(uid)) r[nivelAviso(a)]++;
  return r;
}

// App news ("Astra · Novedades", datos/novedades.json, newest first): the ones newer than the last one seen.
export function novedadesSinVer(lista, vista) {
  if (!Array.isArray(lista) || !lista.length) return [];
  if (!vista) return lista.slice(0, 1);
  const i = lista.findIndex(n => n.id === vista);
  return i < 0 ? lista.slice(0, 1) : lista.slice(0, i);
}
