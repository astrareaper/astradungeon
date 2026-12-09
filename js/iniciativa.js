// Encounter rules without Firestore (pure, tested by pruebas/combate.test.mjs): conditions, health states, the
// initiative order and how the DM reorders it (table drag and timeline drop), the timeline scale, monster initials.

export const CONDICIONES = ["agarrado", "apresado", "asustado", "aturdido", "cegado", "derribado", "ensordecido", "envenenado",
  "hechizado", "incapacitado", "inconsciente", "invisible", "paralizado", "petrificado", "agotamiento"];

// Health state from the hit points left: Sano (full) · Tocado (above half) · Debilitado (half or less) ·
// Moribundo (a quarter or less) · Derrotado (0).
export const VIDA = { sano: "Sano", tocado: "Tocado", debilitado: "Debilitado", moribundo: "Moribundo", derrotado: "Derrotado" };
export function estadoVida(pg, pgMax) {
  if (pg <= 0) return "derrotado";
  if (pg >= pgMax) return "sano";
  if (pg <= pgMax / 4) return "moribundo";
  if (pg <= pgMax / 2) return "debilitado";
  return "tocado";
}

// Initiative order: higher first; ties by the DM's tie-break (`desempate`, set when he reorders), then the initiative
// bonus, then name.
export function ordenar(participantes) {
  return [...participantes].sort((a, b) => (b.iniciativa ?? -99) - (a.iniciativa ?? -99)
    || (a.desempate ?? 999) - (b.desempate ?? 999) || (b.bonoIni || 0) - (a.bonoIni || 0) || a.nombre.localeCompare(b.nombre));
}

// The timeline runs from 0 to 20, or to the next multiple of 5 above the highest initiative (22 → 25, 27 → 30).
export const escalaIniciativa = (participantes) => Math.max(20, Math.ceil(Math.max(0, ...participantes.map(p => p.iniciativa ?? 0)) / 5) * 5);

// Tie-breaks follow the current order (0, 1, 2…), so the next sort keeps it.
function fijarDesempates(participantes, ids) {
  ids.forEach((id, i) => { const p = participantes.find(x => x.id === id); if (p) p.desempate = i; });
}

// The DM dragged `id` in the table to position `destino` (0 = top) of the order. If it still touches someone with its
// initiative, it keeps it; otherwise it takes one less than the one above (one more than the one below when it's at the
// top; the same value when it lands between two equal ones). Changes the participants in place.
export function moverEnTabla(participantes, id, destino) {
  const lista = ordenar(participantes).map(p => p.id).filter(x => x !== id);
  const k = Math.max(0, Math.min(lista.length, destino));
  lista.splice(k, 0, id);
  const p = participantes.find(x => x.id === id);
  const arriba = participantes.find(x => x.id === lista[k - 1]);
  const abajo = participantes.find(x => x.id === lista[k + 1]);
  const ini = p.iniciativa;
  const toca = (v) => v != null && ini != null && v === ini;
  if (!(toca(arriba?.iniciativa) || toca(abajo?.iniciativa))) {
    if (arriba?.iniciativa != null && abajo?.iniciativa != null && arriba.iniciativa === abajo.iniciativa) p.iniciativa = arriba.iniciativa;
    else if (arriba?.iniciativa != null) p.iniciativa = arriba.iniciativa - 1;
    else if (abajo?.iniciativa != null) p.iniciativa = abajo.iniciativa + 1;
  }
  // whoever is below and now ranks higher than the moved one keeps its place by tie-break only if equal; a lower
  // neighbour with a higher number can't happen because the value comes from the one above
  fijarDesempates(participantes, lista);
  return ordenar(participantes).map(x => x.id);
}

// The DM dropped `id` on the timeline at `valor`: it takes that initiative and goes after the ones already there.
export function moverEnLinea(participantes, id, valor) {
  const p = participantes.find(x => x.id === id);
  p.iniciativa = Math.round(valor);
  const resto = ordenar(participantes.filter(x => x.id !== id));
  const i = resto.findIndex(x => (x.iniciativa ?? -99) < p.iniciativa);
  const lista = resto.map(x => x.id);
  lista.splice(i < 0 ? lista.length : i, 0, id);
  fijarDesempates(participantes, lista);
  return ordenar(participantes).map(x => x.id);
}

// Initials for a monster's token: "Lobo 1" → "L1", "Lobo terrible 2" → "LT2", "Goblin" → "G".
export function iniciales(nombre) {
  const m = /^(.*?)(?:\s+(\d+))?$/.exec(String(nombre).trim());
  const letras = m[1].split(/\s+/).filter(w => w.length > 2 || /^[A-ZÁÉÍÓÚÑ]/.test(w)).slice(0, 2).map(w => w[0].toUpperCase()).join("") || String(nombre)[0]?.toUpperCase() || "?";
  return letras + (m[2] || "");
}
// Accent colours for the party's tokens and names (8, then they repeat).
export const COLORES_PJ = 8;
export const siguienteColor = (participantes) => {
  const usados = participantes.filter(p => p.tipo !== "monstruo" && p.color != null).map(p => p.color);
  for (let i = 0; i < COLORES_PJ; i++) if (!usados.includes(i)) return i;
  return usados.length % COLORES_PJ;
};

