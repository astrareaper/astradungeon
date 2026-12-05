// Casting spells from the sheet: which slot a spell uses, casting with a higher-level slot ("Lanzar potenciado"),
// cantrip upgrades by character level, concentration and consumed components. Pure functions (no DOM, no Firestore);
// the sheet (js/vistas/hoja.js) draws the buttons and saves through `aplicar`.

// Free slots per level (index 0 = level 1).
export function espaciosLibres(espacios = [], usados = []) {
  return espacios.map((n, i) => Math.max(0, (n || 0) - (usados[i] || 0)));
}

// The slot a spell of `nivel` would use: its own level if free, else the lowest higher one (null = can't cast).
// Pact Magic always casts at the pact level.
export function nivelParaLanzar(nivel, espacios, usados, pacto = false) {
  const libres = espaciosLibres(espacios, usados);
  if (pacto) {
    const i = libres.findIndex((n, j) => n > 0 && j + 1 >= nivel);
    return i >= 0 ? i + 1 : null;
  }
  for (let n = nivel; n <= libres.length; n++) if (libres[n - 1] > 0) return n;
  return null;
}

// Higher slot levels with free slots (for "Lanzar potenciado"). Pact casters can't choose (always the pact level).
export function nivelesPotenciar(nivel, espacios, usados, pacto = false) {
  if (pacto) return [];
  const libres = espaciosLibres(espacios, usados);
  const res = [];
  for (let n = nivel + 1; n <= libres.length; n++) if (libres[n - 1] > 0) res.push(n);
  return res;
}

// "1d6" × 3 → "3d6"; "2d8" × 2 → "4d8"; "5" × 2 → "10".
export function multiplicarDados(dados, k) {
  const m = /^(\d+)d(\d+)$/.exec(dados);
  if (m) return `${Number(m[1]) * k}d${m[2]}`;
  const n = Number(dados);
  return Number.isFinite(n) ? String(n * k) : dados;
}

// What casting `c` with a slot of `nivelEspacio` adds, in Spanish ("+2d6 de daño", "+2 dardos"), or "" if nothing.
export function efectoPotenciado(c, nivelEspacio) {
  const m = c?.mejora;
  if (!m || nivelEspacio <= c.nivel) return "";
  if (m.porNivel) {
    const k = nivelEspacio - m.porNivel.sobre;
    return k > 0 ? `+${multiplicarDados(m.porNivel.dados, k)} de ${m.porNivel.que}` : "";
  }
  if (m.extra) {
    const k = nivelEspacio - m.extra.sobre;
    if (k <= 0) return "";
    const plural = { objetivo: "objetivos", dardo: "dardos", rayo: "rayos", bestia: "bestias", humanoide: "humanoides" }[m.extra.que] || m.extra.que;
    return `+${k} ${k === 1 ? m.extra.que : plural}`;
  }
  return "ver mejora";
}

// A cantrip's value at the character's level (levels 1, 5, 11, 17), e.g. "2d10".
export function valorTruco(c, nivelPj) {
  const t = c?.mejora?.trucos;
  if (!t) return "";
  return t[nivelPj >= 17 ? 3 : nivelPj >= 11 ? 2 : nivelPj >= 5 ? 1 : 0];
}

// Material components the spell consumes ("polvo de oro de 25+ po"), or "".
export function componenteConsumido(c) {
  const m = /M \((.*)\)$/.exec(c?.componentes || "");
  return m && /consume/i.test(m[1]) ? m[1].replace(/,?\s*que el conjuro consume/i, "") : "";
}

// Concentration save after taking damage: DC 10 or half the damage, whichever is higher (max 30).
export const cdConcentracion = (dano) => Math.min(30, Math.max(10, Math.floor(dano / 2)));

// Can this character cast the spell as a ritual? (2024: any caster, for a prepared Ritual spell;
// a wizard also from the spellbook.)
export function puedeRitual(c, { preparado, enLibro = false, esMago = false }) {
  return !!c?.ritual && (preparado || (esMago && enLibro));
}

// ---------- Getting slots back and trading them for other resources (what players do from the Conjuros tab) ----------
// Slot recovery features: "suma" = choose spent slots whose levels add up to half the class level (rounded up), none above
// `maxNivel`; "pacto" = spent pact slots, up to half the maximum (rounded up), all of them from level 20 (Eldritch Master).
// `propia`: tracked on its own key, because the feature's use counter belongs to something else (Natural Recovery's free cast).
export const RECUPERACIONES = [
  { clase: "mago", rasgo: "Recuperación arcana", tipo: "suma", maxNivel: 5, cuando: "al terminar un descanso corto" },
  { clase: "druida", rasgo: "Recuperación natural", tipo: "suma", maxNivel: 5, propia: true, cuando: "al terminar un descanso corto" },
  { clase: "brujo", rasgo: "Astucia mágica", tipo: "pacto", cuando: "con un rito de 1 minuto" }
];

// How many pact slots Magical Cunning gives back now.
export function recuperaPacto(total, gastados, nivel) {
  return Math.min(gastados, nivel >= 20 ? total : Math.ceil(total / 2));
}

// Archdruid's Nature Magician: Wild Shape uses → one slot, 2 levels per use (max level 9).
export const usosParaEspacio = (nivel) => Math.ceil(nivel / 2);
