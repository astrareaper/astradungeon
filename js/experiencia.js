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
  return nivelPorXp(xpDe(c, h)) > nivel;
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
