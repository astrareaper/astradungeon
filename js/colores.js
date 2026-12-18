// Accent colours (pure). Each campaign sheet has its own (`sheet doc .color`, an index into PALETA_PJ), unique inside the
// campaign unless the DM forces a repeat. Monsters have reserved colours by rank (never offered to players).
// The CSS classes are `color-pj-<n>` (sets --pj) and `rango-<rango>`.

export const PALETA_PJ = [
  ["Turquesa", "#5fd6c9"], ["Ámbar", "#f5cd52"], ["Magenta", "#e874d6"], ["Celeste", "#74abf3"], ["Mandarina", "#f59e4e"],
  ["Jade", "#72d283"], ["Lavanda", "#b893f2"], ["Coral", "#ef7d6d"], ["Lima", "#c4e05a"], ["Plata", "#cfd8dc"]
];
export const RANGOS = [["normal", "Normal"], ["elite", "Élite"], ["jefe", "Jefe"], ["legendario", "Legendario"]];

// The colour each active sheet shows: its own if set, otherwise the first free one in the order they joined.
export function coloresDeCampana(hojas) {
  const res = {};
  const usados = new Set();
  const conColor = hojas.filter(h => Number.isInteger(h.color));
  for (const h of conColor) { res[h.id] = h.color; usados.add(h.color); }
  const orden = hojas.filter(h => !Number.isInteger(h.color))
    .sort((a, b) => (a.createdAt?.seconds ?? 0) - (b.createdAt?.seconds ?? 0) || String(a.id).localeCompare(String(b.id)));
  for (const h of orden) {
    let i = PALETA_PJ.findIndex((_, k) => !usados.has(k));
    if (i < 0) i = Object.keys(res).length % PALETA_PJ.length;
    res[h.id] = i;
    usados.add(i);
  }
  return res;
}
// First colour nobody in the campaign uses (for a sheet that is approved or added now).
export function colorLibre(hojas, excepto = null) {
  const usados = new Set(Object.entries(coloresDeCampana(hojas.filter(h => h.id !== excepto))).map(([, c]) => c));
  const i = PALETA_PJ.findIndex((_, k) => !usados.has(k));
  return i < 0 ? 0 : i;
}
// The colour a sheet gets when it is approved: the owner's profile colour if it's free, otherwise the first free one
// (and the player is asked to pick: `pendiente`).
export function colorParaHoja(hojas, preferido) {
  const usados = new Set(Object.values(coloresDeCampana(hojas)));
  if (Number.isInteger(preferido) && !usados.has(preferido)) return { color: preferido, pendiente: false };
  return { color: colorLibre(hojas), pendiente: Number.isInteger(preferido) };
}
// Who already has each colour (for the picker: taken ones show greyed out with the name).
export function ocupados(hojas, excepto) {
  const cols = coloresDeCampana(hojas);
  const res = {};
  for (const h of hojas) if (h.id !== excepto) res[cols[h.id]] = h.name;
  return res;
}
// A monster's rank: what the DM chose, or "legendario" when it has legendary actions.
export const rangoDe = (p, monstruo) => p.rango || (monstruo?.legendarias?.length ? "legendario" : "normal");

// Meaning colours (design session 1, 2026-12-09): muted colours that come from the data. The brand accent (cyan) stays for
// actions and progress; these never fill main buttons. CSS classes set `--sig` (rareza-*, escuela-*) or `--clase` (clase-*).
export const RAREZAS = ["comun", "poco-comun", "rara", "muy-rara", "legendaria", "artefacto"];
export const ESCUELAS = ["abjuracion", "adivinacion", "conjuracion", "encantamiento", "evocacion", "ilusion", "nigromancia", "transmutacion"];
export const CLASES = ["barbaro", "bardo", "clerigo", "druida", "guerrero", "monje", "paladin", "explorador", "picaro", "hechicero", "brujo", "mago"];
// "Poco común" → "poco-comun", "Evocación" → "evocacion".
export const slug = t => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim().replace(/\s+/g, "-");
export function claseRareza(rareza) { const s = slug(rareza); return RAREZAS.includes(s) ? `rareza-${s}` : ""; }
export function claseEscuela(escuela) { const s = slug(escuela); return ESCUELAS.includes(s) ? `escuela-${s}` : ""; }
export function claseDeClase(id) { const s = slug(id); return CLASES.includes(s) ? `clase-${s}` : ""; }
