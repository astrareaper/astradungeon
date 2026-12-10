// XP levelling (block A9, pure). Campaigns level by milestones ("hitos") or by experience ("experiencia",
// `reglas.nivelacion`). By default the party shares one XP track (`campaign.xpGrupo` = the XP of each member) and
// levels up together; a sheet may follow another rule (`identidad.progresion`):
//   "grupo" (default) · "individual" (own `identidad.xp`) · "fijo" (stays at its level) · "dueno" (a companion: levels with
//   the character it goes with). Rules suggest, never block: reaching a threshold only marks "Lista para subir".
export const UMBRALES = [0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000,
  195000, 225000, 265000, 305000, 355000]; // minimum XP for levels 1–20 (SRD)

export const PROGRESIONES = [["grupo", "Con el grupo"], ["individual", "Experiencia propia"], ["fijo", "Nivel fijo"], ["dueno", "Sube con su compañero"]];
export const umbral = (nivel) => UMBRALES[Math.max(1, Math.min(20, nivel)) - 1];
export function nivelPorXp(xp) {
  let n = 1;
  while (n < 20 && (xp || 0) >= UMBRALES[n]) n++;
  return n;
}
export const porExperiencia = (c) => (c?.reglas?.nivelacion || (c?.levelingType === "xp" ? "experiencia" : "hitos")) === "experiencia";
export function progresionDe(h) {
  const p = h?.sheet?.identidad?.progresion;
  if (p === "dueno" && !h.acompanaA) return "grupo";
  return ["individual", "fijo", "dueno"].includes(p) ? p : "grupo";
}
// The XP a sheet counts with (null when it doesn't use XP).
export function xpDe(c, h) {
  const p = progresionDe(h);
  if (p === "grupo") return c?.xpGrupo ?? umbral(h.sheet.identidad.nivel || 1);
  if (p === "individual") return h.sheet.identidad.xp ?? umbral(h.sheet.identidad.nivel || 1);
  return null;
}
// For the bar: { xp, desde, hasta, pct } between this level's threshold and the next (level 20: full).
export function progreso(xp, nivel) {
  const desde = umbral(nivel), hasta = nivel >= 20 ? desde : UMBRALES[nivel];
  const pct = nivel >= 20 ? 100 : Math.max(0, Math.min(100, Math.round(100 * (xp - desde) / (hasta - desde))));
  return { xp, desde, hasta, pct };
}
// Can this sheet go up a level now? (hojas: the campaign's active sheets, for companions that follow their partner)
export function listaParaSubir(c, h, hojas = []) {
  const nivel = h.sheet.identidad.nivel || 1;
  if (nivel >= 20) return false;
  const p = progresionDe(h);
  if (p === "fijo") return false;
  if (p === "dueno") { const d = hojas.find(x => x.id === h.acompanaA); return !!d && (d.sheet.identidad.nivel || 1) > nivel; }
  if (!porExperiencia(c)) return false;
  if (p === "individual" && nivel + 1 > limiteNivel(c, hojas)) return false; // the gap safeguard
  return nivelPorXp(xpDe(c, h)) > nivel;
}

// Which rules a sheet may use: "fijo" is meant for the DM's characters (PNJ, companions, someone handed over for a while);
// "dueno" only for companions.
export function opcionesProgresion(h) {
  const delDm = h.mode === "pnj" || h.asignacion === "acompanante";
  return PROGRESIONES.filter(([v]) => v === "grupo" || v === "individual" || (v === "fijo" && delDm) || (v === "dueno" && h.acompanaA));
}

// Safeguard against characters drifting apart: `reglas.difNivel` (default 3; null/0 = no limit) is the most levels a sheet
// with its own XP may go above the party. The party's level is the highest among the sheets that follow the group.
export const DIF_NIVEL = 3;
export const difNivel = (c) => { const d = c?.reglas?.difNivel; return d === undefined ? DIF_NIVEL : (d > 0 ? d : null); };
export const nivelGrupo = (hojas) => Math.max(1, ...hojas.filter(h => progresionDe(h) === "grupo").map(h => h.sheet.identidad.nivel || 1));
export function limiteNivel(c, hojas) { const d = difNivel(c); return d ? Math.min(20, nivelGrupo(hojas) + d) : 20; }
// Own XP given past the limit is kept just under the next level (the DM can still raise the level by hand).
// Never below what the sheet's current level already needs: a sheet already past the limit just stops gaining.
export function xpConTope(c, hojas, xp, nivel = 1) {
  const l = limiteNivel(c, hojas);
  return l >= 20 ? xp : Math.max(Math.min(xp, UMBRALES[l] - 1), Math.min(xp, umbral(nivel)));
}
// Levels a sheet is above the allowed gap (0 = fine).
export function nivelesSobreLimite(c, h, hojas) {
  if (progresionDe(h) === "fijo" || progresionDe(h) === "dueno") return 0;
  return Math.max(0, (h.sheet.identidad.nivel || 1) - limiteNivel(c, hojas));
}
// How many levels a sheet is behind the party beyond the allowed gap (0 = fine). Fixed-level sheets never count.
export function nivelesDetras(c, h, hojas) {
  const d = difNivel(c); if (!d || progresionDe(h) === "fijo") return 0;
  const atras = nivelGrupo(hojas) - (h.sheet.identidad.nivel || 1);
  return atras > d ? atras : 0;
}
// Sheets the party-wide level-up touches: those that follow the group (individual and fixed ones level apart).
export const subenConElGrupo = (hojas) => hojas.filter(h => progresionDe(h) === "grupo");
// Companions that follow one of these sheets and would fall behind after it levels up.
export function companerosQueSiguen(hojas, subidas) {
  const ids = new Set(subidas.map(h => h.id));
  return hojas.filter(h => progresionDe(h) === "dueno" && ids.has(h.acompanaA) && !ids.has(h.id));
}
// XP of an encounter per character present (floor), the way the SRD splits it.
export const repartir = (total, presentes) => Math.floor((total || 0) / Math.max(1, presentes));
