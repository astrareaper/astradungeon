// Loads the static SRD data files once and indexes them by id.
let cache = null;

const ARCHIVOS = ["clases", "origenes", "conjuros", "equipo", "reglas", "niveles", "magicos"];

export async function cargarSrd(base = "datos/srd/") {
  if (cache) return cache;
  const leer = async (nombre) => {
    const r = await fetch(`${base}${nombre}.json?v=202612050425`);
    if (!r.ok) throw new Error(`No se pudo cargar ${nombre}.json`);
    return r.json();
  };
  const [clases, origenes, conjuros, equipo, reglas, niveles, magicos] = await Promise.all(ARCHIVOS.map(leer));
  cache = indexar({ clases, origenes, conjuros, equipo, reglas, niveles, magicos });
  return cache;
}

// Also used by the tests in node, which pass already-parsed JSON.
// Magic items (`magicos`) join the equipment as the group "magicos" (their ids start with "m_").
export function indexar({ clases, origenes, conjuros, equipo, reglas, niveles, magicos = null }) {
  const porId = (lista) => Object.fromEntries(lista.map(x => [x.id, x]));
  if (niveles) clases = { ...clases, clases: clases.clases.map(c => fusionarNiveles(c, niveles.clases[c.id])) };
  if (magicos) equipo = { ...equipo, magicos: magicos.objetos };
  const objetos = {};
  for (const grupo of ["armas", "armaduras", "paquetes", "aventura", "objetos", "herramientas", "magicos"]) {
    for (const o of equipo[grupo] || []) objetos[o.id] = o;
  }
  return {
    clases: porId(clases.clases),
    listaClases: clases.clases,
    espacios: clases.espacios,
    competencia: clases.competencia,
    especies: porId(origenes.especies),
    listaEspecies: origenes.especies,
    trasfondos: porId(origenes.trasfondos),
    listaTrasfondos: origenes.trasfondos,
    dotes: porId(origenes.dotes),
    listaDotes: origenes.dotes,
    conjuros: porId(conjuros.conjuros),
    listaConjuros: conjuros.conjuros,
    objetos,
    equipo,
    caracteristicas: reglas.caracteristicas,
    habilidades: porId(reglas.habilidades),
    listaHabilidades: reglas.habilidades,
    idiomas: reglas.idiomas,
    reglas
  };
}

// Merges a class's level 2-20 data (datos/srd/niveles.json) into its level-1 entry from clases.json.
// A feature with the same name and level replaces the level-1 one; the rest is appended in level order.
export function fusionarNiveles(clase, extra) {
  if (!extra) return { ...clase, alSubir: [], subclases: [], catalogos: {} };
  const rasgos = clase.rasgos.map(r => extra.rasgos.find(x => x.nombre === r.nombre && (x.nivel || 1) === (r.nivel || 1)) || r);
  for (const r of extra.rasgos) if (!rasgos.includes(r)) rasgos.push(r);
  rasgos.sort((a, b) => (a.nivel || 1) - (b.nivel || 1));
  return {
    ...clase, rasgos,
    progresion: { ...clase.progresion, ...(extra.progresion || {}) },
    alSubir: extra.alSubir || [], subclases: extra.subclases || [], catalogos: extra.catalogos || {}
  };
}
