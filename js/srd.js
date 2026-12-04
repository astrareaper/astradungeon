// Loads the static SRD data files once and indexes them by id.
let cache = null;

const ARCHIVOS = ["clases", "origenes", "conjuros", "equipo", "reglas"];

export async function cargarSrd(base = "datos/srd/") {
  if (cache) return cache;
  const leer = async (nombre) => {
    const r = await fetch(`${base}${nombre}.json`);
    if (!r.ok) throw new Error(`No se pudo cargar ${nombre}.json`);
    return r.json();
  };
  const [clases, origenes, conjuros, equipo, reglas] = await Promise.all(ARCHIVOS.map(leer));
  cache = indexar({ clases, origenes, conjuros, equipo, reglas });
  return cache;
}

// Also used by the tests in node, which pass already-parsed JSON.
export function indexar({ clases, origenes, conjuros, equipo, reglas }) {
  const porId = (lista) => Object.fromEntries(lista.map(x => [x.id, x]));
  const objetos = {};
  for (const grupo of ["armas", "armaduras", "paquetes", "objetos", "herramientas"]) {
    for (const o of equipo[grupo]) objetos[o.id] = o;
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
