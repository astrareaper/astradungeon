// Import / export of characters as JSON (js/importar.js) and custom species/backgrounds in the engine.
import { readFileSync } from "node:fs";
import { indexar } from "../js/srd.js";
import { calcular } from "../js/reglas.js";
import { generarPregenerado } from "../js/pregenerado.js";
import { leerImportacion, exportarPersonaje, nombreArchivo } from "../js/importar.js";

const leer = (n) => JSON.parse(readFileSync(new URL(`../datos/srd/${n}.json`, import.meta.url)));
const srd = indexar({ clases: leer("clases"), origenes: leer("origenes"), conjuros: leer("conjuros"), equipo: leer("equipo"), reglas: leer("reglas"), niveles: leer("niveles"), magicos: leer("magicos") });
let errores = 0;
const igual = (a, b, que) => { if (JSON.stringify(a) !== JSON.stringify(b)) { errores++; console.log("✗", que, JSON.stringify(a), "≠", JSON.stringify(b)); } };

// Round trip: every class at a few levels exports and imports to the same numbers
for (const clase of srd.listaClases.map(c => c.id)) for (const nivel of [1, 5, 12]) {
  const h = generarPregenerado(srd, { clase, nivel });
  const res = leerImportacion(srd, JSON.stringify(exportarPersonaje(h)));
  igual(res.errores, [], `${clase} ${nivel}: no errors`);
  if (!res.hoja) continue;
  const a = calcular(srd, h), b = calcular(srd, res.hoja);
  igual([b.pgMax, b.ca, b.nivel, b.subclase?.id], [a.pgMax, a.ca, a.nivel, a.subclase?.id], `${clase} ${nivel}: same numbers after the round trip`);
}

// Bad input
igual(leerImportacion(srd, "{ no es json").hoja, null, "invalid JSON is refused");
igual(leerImportacion(srd, JSON.stringify({ hoja: {} })).hoja, null, "missing format is refused");

// Unknown things are dropped or turned into custom objects, with a warning
const h = generarPregenerado(srd, { clase: "mago", nivel: 3 });
h.elecciones.trucos = [...h.elecciones.trucos, "infestation"];
h.inventario.objetos.push({ id: "espada_rara", nombre: "Espada rara", cantidad: 1 });
const res = leerImportacion(srd, JSON.stringify(exportarPersonaje(h)));
igual(res.hoja.elecciones.trucos.includes("infestation"), false, "unknown cantrip dropped");
igual(res.hoja.inventario.objetos.some(o => o.nombre === "Espada rara" && o.id.startsWith("propio_")), true, "unknown object becomes a custom one");
igual(res.avisos.length >= 2, true, "warnings for both");

// Custom species and background (imported characters, homebrew)
const g = generarPregenerado(srd, { clase: "picaro", nivel: 2 });
Object.assign(g.identidad, { especie: "propia", especiePropia: { nombre: "Goblin", tamano: "pequeño", velocidad: 30, vision: 60 },
  trasfondo: "propio", trasfondoPropio: { nombre: "Importado" }, bonosTrasfondo: {} });
const rg = leerImportacion(srd, JSON.stringify(exportarPersonaje(g)));
igual(rg.errores, [], "custom species/background import");
const r = calcular(srd, rg.hoja);
igual([r.vision, r.velocidad, rg.resumen.especie], [60, 30, "Goblin"], "custom species: vision, speed, name");

// The pilot file (Alberich from Notion), if present next to the repo
try {
  const alb = leerImportacion(srd, readFileSync("/home/claude/notion/Alberich.json", "utf8"));
  igual([alb.errores, alb.resumen?.pg, alb.resumen?.ca], [[], 33, 14], "Alberich imports");
} catch { /* not in this checkout */ }

igual(nombreArchivo("Ñandú: el Grande!"), "Nandu el Grande.json", "file name");
console.log(`importar: ${errores} errores`);
process.exit(errores ? 1 : 0);
