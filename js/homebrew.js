// Biblioteca (phase D), pure logic: element kinds, what each kind keeps public, how library elements become catalog
// objects, monsters or custom traits, campaign visibility, and version differences.
// A library element: { id, tipo, nombre, datos, entrada?, notaDm?, libro?: {titulo, pagina}, importado?, basadoEn? }.
// `datos` keeps the shape the rest of the app already uses (object `def`, monster like monstruos.json, a sheet for PNJ…).

export const TIPOS_ELEMENTO = [
  ["objeto", "Objetos", "Objeto"], ["monstruo", "Monstruos", "Monstruo"], ["pnj", "PNJ", "PNJ"], ["tienda", "Tiendas", "Tienda"],
  ["especie", "Especies", "Especie"], ["trasfondo", "Trasfondos", "Trasfondo"], ["dote", "Dotes", "Dote"], ["subclase", "Subclases", "Subclase"],
];
export const nombreTipoElemento = (t, plural = false) => (TIPOS_ELEMENTO.find(([v]) => v === t) || [t, t, t])[plural ? 1 : 2];

// Campaign visibility per category (D2). Homebrew starts "revelado"; nothing is "consultable" unless the DM says so.
export const VISIBILIDADES = [["oculta", "Oculta"], ["revelado", "Solo lo revelado"], ["consultable", "Consultable"]];
export const VIS_DEFECTO = "revelado";
export const visDe = (activa, tipo) => activa?.ver?.[tipo] || VIS_DEFECTO;
// Kinds that go to players at all (PNJ sheets and shops have their own ways in: loans and the Comercio tab).
export const TIPOS_CON_VISIBILIDAD = ["objeto", "monstruo", "especie", "trasfondo", "dote", "subclase"];

export const VISIBILIDAD_LIB = [["privada", "Privada (solo tú)"], ["enlace", "Por enlace"], ["publica", "Pública (en el catálogo)"]];

// Counts per kind for a library doc's `cuentas`.
export function cuentasDe(elementos = []) {
  const c = {};
  for (const e of elementos) c[e.tipo] = (c[e.tipo] || 0) + 1;
  return c;
}
export const totalDe = (cuentas = {}) => Object.values(cuentas).reduce((a, b) => a + b, 0);
export const resumenCuentas = (cuentas = {}) => TIPOS_ELEMENTO.filter(([t]) => cuentas[t]).map(([t, p, s]) => `${cuentas[t]} ${cuentas[t] === 1 ? s.toLowerCase() : p.toLowerCase()}`).join(" · ");

// The id a library object has when it travels (inventory, convoy, catalogs): stable, so the same element is recognised.
export const idObjetoBiblioteca = (eid) => `propio_lib_${eid}`;
export const eidDeObjeto = (id) => String(id || "").startsWith("propio_lib_") ? id.slice(11) : null;

// A library object as a catalog element (the shape abrirCatalogoObjetos/objetoDeCesta expect).
export function objetoDeElemento(el) {
  const def = el.datos?.def || el.datos;
  if (!def) return null;
  const id = idObjetoBiblioteca(el.id);
  return { id, clave: id, nombre: el.nombre || def.nombre, def: { ...def, nombre: el.nombre || def.nombre },
    ...(def.resumen ? { descripcion: def.resumen } : {}), ...(def.consumible ? { consumible: true } : {}), peso: def.peso || 0,
    detalle: el.libro ? `Libro: ${el.libro.titulo}${el.libro.pagina ? `, p. ${el.libro.pagina}` : ""}` : "De tu biblioteca" };
}

// What players may see of an element (campaign copies, public catalogue): never the DM note, never the raw form.
export function publicoDe(el) {
  const base = { tipo: el.tipo, nombre: el.nombre };
  if (el.tipo === "objeto") return { ...base, datos: { def: el.datos?.def || el.datos } };
  if (el.tipo === "monstruo") {
    const m = el.datos || {};
    return { ...base, datos: { nombre: m.nombre || el.nombre, tamano: m.tamano || "", tipo: m.tipo || "", descripcion: m.descripcion || "" } };
  }
  if (["especie", "trasfondo", "dote", "subclase"].includes(el.tipo)) return { ...base, datos: el.datos || {} };
  return base;
}

// A copy for another library (import / proposal / duplicate). `importado` marks read-only copies that follow the original.
export function copiaElemento(el, { importado = false, basadoEn = null } = {}) {
  const c = { tipo: el.tipo, nombre: el.nombre, datos: structuredClone(el.datos ?? null) };
  if (el.entrada) c.entrada = structuredClone(el.entrada);
  if (el.libro) c.libro = { ...el.libro };
  if (importado) c.importado = el.id;
  if (basadoEn) c.basadoEn = basadoEn;
  return c;
}

// Differences between two versions' element maps {id: element}: added / changed / removed names.
export function diferencias(antes = {}, despues = {}) {
  const firma = (e) => JSON.stringify([e.tipo, e.nombre, e.datos ?? null]);
  const res = { anadidos: [], cambiados: [], quitados: [] };
  for (const [id, e] of Object.entries(despues)) {
    if (!antes[id]) res.anadidos.push(e.nombre);
    else if (firma(antes[id]) !== firma(e)) res.cambiados.push(e.nombre);
  }
  for (const [id, e] of Object.entries(antes)) if (!despues[id]) res.quitados.push(e.nombre);
  return res;
}
export const textoDiferencias = (d) => [
  d.anadidos.length ? `${d.anadidos.length} nuevo${d.anadidos.length === 1 ? "" : "s"}` : "",
  d.cambiados.length ? `${d.cambiados.length} cambiado${d.cambiados.length === 1 ? "" : "s"}` : "",
  d.quitados.length ? `${d.quitados.length} quitado${d.quitados.length === 1 ? "" : "s"}` : "",
].filter(Boolean).join(" · ") || "sin cambios";

// A library copy is out of date when its original published a newer version.
export const desactualizada = (copia, original) => !!(copia?.origen && original && (original.version || 0) > (copia.origen.version || 0));

// Versions kept per library.
export const VERSIONES_GUARDADAS = 5;
export const versionesABorrar = (numeros = []) => [...numeros].sort((a, b) => b - a).slice(VERSIONES_GUARDADAS);

// Kinds a sheet can take from a library (D6): a species or background becomes the sheet's own one (size, speed, vision,
// skills are calculated; the rest is text), a feat or subclass becomes a custom trait. Returns a new sheet.
export const TIPOS_PARA_HOJA = ["especie", "trasfondo", "dote", "subclase"];
const FUENTE = { especie: "Especie (biblioteca)", trasfondo: "Trasfondo (biblioteca)", dote: "Dote (biblioteca)", subclase: "Subclase (biblioteca)" };
const minus = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
export function aplicarElementoAHoja(hoja, el) {
  const h = structuredClone(hoja);
  const d = el.datos || {};
  h.rasgosPropios = h.rasgosPropios || [];
  if (el.tipo === "especie") {
    h.identidad.especie = "propia";
    h.identidad.especiePropia = { nombre: el.nombre, tamano: minus(d.tamano || "mediano"), velocidad: Number(d.velocidad) || 30, vision: Number(d.vision) || 0, resumen: d.descripcion || "" };
    h.identidad.tamano = minus(d.tamano || "mediano");
    h.identidad.eleccionesEspecie = {};
    h.rasgosPropios = h.rasgosPropios.filter(r => r.fuente !== FUENTE.especie);
  }
  if (el.tipo === "trasfondo") {
    h.identidad.trasfondo = "propio";
    h.identidad.trasfondoPropio = { nombre: el.nombre, habilidades: (d.habilidades || []).slice(0, 2), herramienta: d.herramienta || null, resumen: d.descripcion || "" };
    h.rasgosPropios = h.rasgosPropios.filter(r => r.fuente !== FUENTE.trasfondo);
  }
  if (el.tipo === "dote" || el.tipo === "subclase") h.rasgosPropios = h.rasgosPropios.filter(r => !(r.fuente === FUENTE[el.tipo] && r.nombre === el.nombre));
  // the trait carries the always-on numbers (efectos); the engine adds them to the sheet (js/efectos.js)
  const efectos = Array.isArray(d.efectos) ? d.efectos : [];
  if (d.descripcion || efectos.length || el.tipo === "dote" || el.tipo === "subclase")
    h.rasgosPropios.push({ nombre: el.nombre, texto: d.descripcion || "", fuente: FUENTE[el.tipo], usos: null, recarga: null, ...(efectos.length ? { efectos } : {}) });
  return h;
}
