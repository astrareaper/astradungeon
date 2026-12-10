// Character import / export as JSON (pure: no DOM, no Firebase).
// File format: { formato: "astradungeon", version: 1, nombre, hoja, notas?: [string], origen?: string }.
// `hoja` is the app's own sheet (choices + state). Older versions are migrated in `migrar` when the format changes.
import { calcular, CARS } from "./reglas.js?v=202612092329";
import { nivelesPendientes } from "./subida.js?v=202612092329";

export const FORMATO = "astradungeon";
export const VERSION = 1;

export function exportarPersonaje(hoja, extra = {}) {
  return { formato: FORMATO, version: VERSION, exportado: new Date().toISOString(), nombre: hoja.historia?.nombre || "Sin nombre", ...extra, hoja };
}

// A file name with only letters, digits, spaces, "-" and "_".
export function nombreArchivo(nombre) {
  return `${(nombre || "personaje").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w\- ]+/g, "").trim() || "personaje"}.json`;
}

// Future format changes: bring an older file up to VERSION here.
function migrar(datos) {
  return datos;
}

const esObjeto = (x) => x && typeof x === "object" && !Array.isArray(x);

// Reads and checks an import. Returns { hoja, nombre, notas, avisos, errores, resumen }; with errors, hoja is null.
// Unknown spells, skills and objects don't stop the import: they're dropped or turned into custom objects, with a warning.
export function leerImportacion(srd, texto) {
  const avisos = [], errores = [];
  let datos;
  try { datos = typeof texto === "string" ? JSON.parse(texto) : texto; } catch (e) {
    return { hoja: null, errores: ["El texto no es un JSON válido. Revisa que esté completo."], avisos, notas: [] };
  }
  if (!esObjeto(datos)) return { hoja: null, errores: ["El JSON no tiene la forma de un personaje."], avisos, notas: [] };
  if (datos.formato !== FORMATO) errores.push(`No es un personaje de Astra Dungeon (falta "formato": "${FORMATO}").`);
  if (Number(datos.version) > VERSION) errores.push("Este archivo es de una versión más nueva de la app. Recarga la página e inténtalo de nuevo.");
  datos = migrar(datos);
  const h = structuredClone(datos.hoja);
  if (!esObjeto(h) || !esObjeto(h.identidad)) errores.push("Falta la hoja del personaje (hoja.identidad).");
  if (errores.length) return { hoja: null, errores, avisos, notas: datos.notas || [] };

  const id = h.identidad;
  if (!srd.clases[id.clase]) errores.push(`La clase "${id.clase}" no existe en la app.`);
  id.nivel = Math.round(Number(id.nivel) || 1);
  if (id.nivel < 1 || id.nivel > 20) errores.push("El nivel debe estar entre 1 y 20.");
  if (!srd.especies[id.especie]) {
    if (id.especie === "propia" && id.especiePropia?.nombre) avisos.push(`Especie propia: ${id.especiePropia.nombre} (sus rasgos van en Rasgos del DM).`);
    else errores.push(`La especie "${id.especie}" no existe. Usa una del SRD o "propia" con especiePropia.nombre.`);
  }
  if (!srd.trasfondos[id.trasfondo]) {
    if (id.trasfondo === "propio" && id.trasfondoPropio?.nombre) avisos.push(`Trasfondo propio: ${id.trasfondoPropio.nombre}.`);
    else errores.push(`El trasfondo "${id.trasfondo}" no existe. Usa uno del SRD o "propio" con trasfondoPropio.nombre.`);
  }
  id.tamano = id.tamano || id.especiePropia?.tamano || srd.especies[id.especie]?.tamano?.[0] || "mediano";
  id.eleccionesEspecie = esObjeto(id.eleccionesEspecie) ? id.eleccionesEspecie : {};
  id.bonosTrasfondo = esObjeto(id.bonosTrasfondo) ? id.bonosTrasfondo : {};
  if (id.subclase && !(srd.clases[id.clase]?.subclases || []).some(s => s.id === id.subclase) && !(srd.subclasesExtra?.[id.clase] || []).some(s => s.id === id.subclase)) {
    avisos.push(`La subclase "${id.subclase}" no está en la app: se deja sin subclase.`);
    id.subclase = null;
  }

  h.caracteristicas = esObjeto(h.caracteristicas) ? h.caracteristicas : {};
  for (const c of CARS) {
    const v = Number(h.caracteristicas[c]);
    if (!(v >= 1 && v <= 30)) errores.push(`La característica ${c} debe ser un número entre 1 y 30.`);
    else h.caracteristicas[c] = v;
  }

  // Choices: known ids only
  const e = h.elecciones = esObjeto(h.elecciones) ? h.elecciones : {};
  const habilidades = new Set(srd.listaHabilidades.map(x => x.id));
  const filtrar = (lista, existe, que) => {
    if (!Array.isArray(lista)) return [];
    const fuera = lista.filter(x => !existe(x));
    if (fuera.length) avisos.push(`${que} que no están en la app (se quitan): ${fuera.join(", ")}.`);
    return lista.filter(existe);
  };
  e.habilidadesClase = filtrar(e.habilidadesClase, x => habilidades.has(x), "Habilidades");
  for (const k of ["trucos", "conjuros", "libro"]) e[k] = filtrar(e[k], x => !!srd.conjuros[x], "Conjuros");
  for (const k of ["dotes", "idiomas", "herramientas", "maestrias"]) if (!Array.isArray(e[k])) e[k] = [];
  e.dotes = filtrar(e.dotes, d => !!srd.dotes[d?.id], "Dotes");
  if (!esObjeto(e.clase)) e.clase = {};
  if (!esObjeto(e.porNivel)) e.porNivel = {};

  h.ajustes = esObjeto(h.ajustes) ? h.ajustes : {};
  h.estado = { pgTemp: 0, espaciosUsados: [], usos: {}, condiciones: [], inspiracion: false, ...(esObjeto(h.estado) ? h.estado : {}) };
  h.inventario = esObjeto(h.inventario) ? h.inventario : {};
  h.inventario.oro = Math.max(0, Number(h.inventario.oro) || 0);
  h.inventario.objetos = (Array.isArray(h.inventario.objetos) ? h.inventario.objetos : []).filter(esObjeto).map(o => {
    const cantidad = Math.max(1, Math.round(Number(o.cantidad) || 1));
    if (srd.objetos[o.id] || String(o.id || "").startsWith("propio_")) return { ...o, cantidad };
    const nombre = o.nombre || String(o.id || "Objeto");
    avisos.push(`"${nombre}" no está en el SRD: entra como objeto personalizado.`);
    return { id: `propio_${Math.random().toString(36).slice(2, 10)}`, nombre, descripcion: o.descripcion || "", cantidad, equipado: false };
  });
  h.rasgosPropios = (Array.isArray(h.rasgosPropios) ? h.rasgosPropios : []).filter(r => esObjeto(r) && r.nombre);
  h.historia = { nombre: "", trasfondo: "", personalidad: "", apariencia: "", notas: "", ...(esObjeto(h.historia) ? h.historia : {}) };
  if (!h.historia.nombre) h.historia.nombre = datos.nombre || "Sin nombre";
  h.version = h.version || 1;

  if (errores.length) return { hoja: null, errores, avisos, notas: datos.notas || [] };
  let r;
  try { r = calcular(srd, h); } catch (err) {
    return { hoja: null, errores: [`La hoja no se puede calcular: ${err.message}`], avisos, notas: datos.notas || [] };
  }
  if (h.estado.pg == null || h.estado.pg > r.pgMax) h.estado.pg = r.pgMax;
  const pendientes = nivelesPendientes(srd, h);
  if (pendientes.length) avisos.push(`Mejoras de nivel pendientes en ${pendientes.length === 1 ? "el nivel" : "los niveles"} ${pendientes.join(", ")}: se eligen con el asistente de la hoja.`);
  return {
    hoja: h, nombre: h.historia.nombre, notas: Array.isArray(datos.notas) ? datos.notas : [], avisos, errores,
    resumen: { clase: srd.clases[id.clase].nombre, nivel: r.nivel, subclase: r.subclase?.nombre || "", especie: srd.especies[id.especie]?.nombre || id.especiePropia?.nombre,
      pg: r.pgMax, ca: r.ca, car: Object.fromEntries(CARS.map(c => [c, r.caracteristicas[c].valor])) }
  };
}
