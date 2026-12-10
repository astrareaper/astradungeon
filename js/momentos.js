// Memorial (phase C), pure logic. campaigns/{cid}/momentos/{id}:
// { titulo, texto, tipo, sesion (number or null), personajes: [sheetId], nombres: [name], secreto, destacado, creado, autorUid }.
// The DM writes them; players read only those that aren't secret (the rules enforce it). A secret moment is revealed later
// (secreto → false) and only then notifies the party. A "caido" moment marks its characters as fallen once it is public.

export const TIPOS_MOMENTO = [
  ["hazana", "Hazaña"], ["caido", "Caído"], ["hallazgo", "Hallazgo"], ["traicion", "Traición"],
  ["nivel", "Subida de nivel"], ["encuentro", "Encuentro"], ["otro", "Momento"],
];
export const nombreTipo = (t) => (TIPOS_MOMENTO.find(([v]) => v === t) || TIPOS_MOMENTO.at(-1))[1];

const ms = (t) => (t?.toMillis ? t.toMillis() : typeof t === "number" ? t : 0);

// Newest first: by session number, then by creation time.
export const ordenarMomentos = (l = []) => [...l].sort((a, b) => (b.sesion || 0) - (a.sesion || 0) || ms(b.creado) - ms(a.creado));

// What players can see (the DM sees everything).
export const visibles = (l = [], soyDm = false) => soyDm ? l : l.filter(m => !m.secreto);

// The moment for the front page: the newest highlighted one, otherwise the newest public one.
export function destacado(l = []) {
  const pub = ordenarMomentos(l.filter(m => !m.secreto));
  return pub.find(m => m.destacado) || pub[0] || null;
}

// Counts per kind for the filter pills, in the order of TIPOS_MOMENTO.
export function porTipo(l = []) {
  return TIPOS_MOMENTO.map(([v, t]) => [v, t, l.filter(m => (m.tipo || "otro") === v).length]).filter(([, , n]) => n);
}

// The moment a party level-up leaves (milestone or XP): who went up and to which level.
export function momentoDeNivel(hojas, nivel, sesion = null) {
  const nombres = hojas.map(h => h.name);
  return {
    tipo: "nivel", titulo: `El grupo llega a nivel ${nivel}`,
    texto: nombres.length ? `${lista(nombres)} ${nombres.length === 1 ? "sube" : "suben"} a nivel ${nivel}.` : "",
    personajes: hojas.map(h => h.id), nombres, sesion, secreto: false, destacado: false,
  };
}

export function lista(nombres) {
  if (nombres.length <= 1) return nombres.join("");
  return `${nombres.slice(0, -1).join(", ")} y ${nombres.at(-1)}`;
}

// Sheets a public "caido" moment marks as fallen (and that aren't marked yet).
export function caidosPorMarcar(m, hojas = []) {
  if (m.tipo !== "caido" || m.secreto) return [];
  return hojas.filter(h => (m.personajes || []).includes(h.id) && !h.caido);
}
