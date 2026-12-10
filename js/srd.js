// Loads the static SRD data files once and indexes them by id.
import { PROVISIONES, PROVISION_SRD } from "./provisiones.js?v=202612100300";
let cache = null;

const ARCHIVOS = ["clases", "origenes", "conjuros", "equipo", "reglas", "niveles", "magicos"];

export async function cargarSrd(base = "datos/srd/") {
  if (cache) return cache;
  const leer = async (nombre) => {
    const r = await fetch(`${base}${nombre}.json?v=202612100300`);
    if (!r.ok) throw new Error(`No se pudo cargar ${nombre}.json`);
    return r.json();
  };
  const [clases, origenes, conjuros, equipo, reglas, niveles, magicos] = await Promise.all(ARCHIVOS.map(leer));
  cache = indexar({ clases, origenes, conjuros, equipo, reglas, niveles, magicos });
  return cache;
}

// The SRD bestiary (≈570 KB) loads apart, only where the DM needs it (Bestiario, encounters).
let bestiario = null;
export async function cargarMonstruos(base = "datos/srd/") {
  if (bestiario) return bestiario;
  const nombre = "monstruos"; // same URL form as above, so versionar.py stamps it too
  const r = await fetch(`${base}${nombre}.json?v=202612100300`);
  if (!r.ok) throw new Error("No se pudo cargar monstruos.json");
  const { monstruos } = await r.json();
  bestiario = { lista: monstruos, porId: Object.fromEntries(monstruos.map(m => [m.id, m])) };
  return bestiario;
}

// Also used by the tests in node, which pass already-parsed JSON.
// Magic items (`magicos`) join the equipment as the group "magicos" (their ids start with "m_").
export function indexar({ clases, origenes, conjuros, equipo, reglas, niveles, magicos = null }) {
  const porId = (lista) => Object.fromEntries(lista.map(x => [x.id, x]));
  if (niveles) clases = { ...clases, clases: clases.clases.map(c => fusionarNiveles(c, niveles.clases[c.id])) };
  if (magicos) equipo = { ...equipo, magicos: magicos.objetos };
  // provisions (AstraDungeon's own list) join as the group "provisiones"; SRD rations count as provisions too
  equipo = { ...equipo, provisiones: PROVISIONES, aventura: (equipo.aventura || []).map(o => PROVISION_SRD[o.id] ? { ...o, provision: PROVISION_SRD[o.id] } : o) };
  const objetos = {};
  for (const grupo of ["armas", "armaduras", "paquetes", "aventura", "objetos", "herramientas", "magicos", "provisiones"]) {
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
