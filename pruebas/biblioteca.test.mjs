// Biblioteca (phase D): element kinds and counts, library objects in catalogs, what players may see, copies with credit,
// version differences, campaign visibility, and the custom monster builder (mini-syntax for actions).
import { cuentasDe, resumenCuentas, objetoDeElemento, idObjetoBiblioteca, eidDeObjeto, publicoDe, copiaElemento, diferencias, textoDiferencias,
  desactualizada, versionesABorrar, visDe, aplicarElementoAHoja } from "../js/homebrew.js";
import { leerArchivo, plantillaCsv, exportarCsv, exportarJson, parsearEfectos, parsearCsv } from "../js/kit.js";
import { readFileSync } from "node:fs";
import { indexar } from "../js/srd.js";
import { construirAutomatico, calcular } from "../js/reglas.js";
import { validarEfectos, efectosDeRasgos } from "../js/efectos.js";
import { construirMonstruo, parsearEntrada, mediaDados, pxDeVd, competenciaDeVd } from "../js/monstruosPropios.js";

let errores = 0;
const igual = (a, b, msg) => { if (JSON.stringify(a) !== JSON.stringify(b)) { errores++; console.log(`✗ ${msg}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); } };

const els = [{ id: "a", tipo: "objeto", nombre: "Espada", datos: { def: { nombre: "Espada", tipo: "arma", peso: 3, resumen: "Brilla" } }, notaDm: "Es de la reina", entrada: { nombre: "Espada" } },
  { id: "b", tipo: "objeto", nombre: "Poción", datos: { def: { nombre: "Poción", consumible: true } } },
  { id: "c", tipo: "monstruo", nombre: "Lobo sombra", datos: { nombre: "Lobo sombra", tamano: "Grande", tipo: "Bestia", descripcion: "Ojos rojos", ca: 14, pg: 30, acciones: [] }, notaDm: "Jefe" }];
igual(cuentasDe(els), { objeto: 2, monstruo: 1 }, "counts per kind");
igual(resumenCuentas({ objeto: 2, monstruo: 1 }), "2 objetos · 1 monstruo", "count summary");
const o = objetoDeElemento(els[0]);
igual([o.id, o.nombre, o.descripcion, o.peso, eidDeObjeto(o.id)], ["propio_lib_a", "Espada", "Brilla", 3, "a"], "library object in catalogs");
igual(objetoDeElemento(els[1]).consumible, true, "consumable flag travels");
igual(eidDeObjeto("propio_x"), null, "not a library object");
igual(idObjetoBiblioteca("z"), "propio_lib_z", "stable id");

const pub = publicoDe(els[2]);
igual(pub, { tipo: "monstruo", nombre: "Lobo sombra", datos: { nombre: "Lobo sombra", tamano: "Grande", tipo: "Bestia", descripcion: "Ojos rojos" } }, "players never see a monster's numbers");
igual("notaDm" in publicoDe(els[0]) || "entrada" in publicoDe(els[0]), false, "no DM note or raw form in public copies");
const copia = copiaElemento(els[0], { importado: "a" });
igual([copia.importado, "notaDm" in copia, copia.entrada?.nombre], ["a", false, "Espada"], "copy keeps the form, never the DM note");

const v1 = { a: { tipo: "objeto", nombre: "Espada", datos: 1 }, b: { tipo: "objeto", nombre: "Poción", datos: 1 } };
const v2 = { a: { tipo: "objeto", nombre: "Espada", datos: 2 }, c: { tipo: "objeto", nombre: "Anillo", datos: 1 } };
const d = diferencias(v1, v2);
igual([d.anadidos, d.cambiados, d.quitados], [["Anillo"], ["Espada"], ["Poción"]], "version differences");
igual(textoDiferencias(d), "1 nuevo · 1 cambiado · 1 quitado", "differences text");
igual([desactualizada({ origen: { version: 3 } }, { version: 5 }), desactualizada({ origen: { version: 5 } }, { version: 5 }), desactualizada({}, { version: 5 })], [true, false, false], "out of date");
igual(versionesABorrar([7, 6, 5, 4, 3, 2, 1]), [2, 1], "keep the last 5 versions");
igual([visDe(null, "objeto"), visDe({ ver: { monstruo: "consultable" } }, "monstruo")], ["revelado", "consultable"], "campaign visibility default");

igual(mediaDados("2d6+3"), 10, "average of dice");
igual([pxDeVd("1/4"), pxDeVd("5"), competenciaDeVd("1/2"), competenciaDeVd("9")], [50, 1800, 2, 4], "XP and proficiency by CR");
const a = parsearEntrada("Mordisco: +5, 1d8+3 perforante, alcance 5");
igual(a.ataque, { tipo: "cuerpo a cuerpo", bono: 5, alcance: 5, dano: [{ media: 7, dados: "1d8+3", tipo: "perforante" }] }, "melee attack line");
igual(parsearEntrada("Aliento helado: salvación de CON CD 13, 6d6 frio").ataque, { salvacion: "con", cd: 13, dano: [{ media: 21, dados: "6d6", tipo: "frío" }] }, "save action line");
igual(parsearEntrada("Arco: +4, 1d6+2 perforante, rango 80/320").ataque.rango, [80, 320], "ranged attack");
igual(parsearEntrada("Olfato agudo: ventaja en Percepción").ataque, undefined, "plain trait");
const { monstruo, errores: e1 } = construirMonstruo({ nombre: "Lobo sombra", ca: "14", pgDados: "5d10+5", vd: "2", fue: "16", des: "14", sab: "12",
  acciones: "Mordisco: +5, 2d6+3 perforante\nAullido: los aliados tienen ventaja", sentidos: "Visión en la oscuridad 60" });
igual([e1, monstruo.pg, monstruo.px, monstruo.iniciativa, monstruo.percepcionPasiva, monstruo.acciones.length, monstruo.sentidos], [[], 32, 450, 2, 11, 2, [{ tipo: "Visión en la oscuridad", pies: 60 }]], "monster built");
igual(construirMonstruo({ nombre: "" }).errores.length, 3, "name, HP and AC are required");

// import kit (D4): templates read back without errors, CSV and JSON round trips, mini-syntax for effects, bad files
for (const t of ["objeto", "monstruo"]) {
  const r = leerArchivo(plantillaCsv(t));
  igual([r.errores, r.elementos.every(e => e.tipo === t)], [[], true], `${t} template reads cleanly`);
  const otra = leerArchivo(exportarCsv(t, r.elementos));
  igual([otra.errores, otra.elementos.map(e => e.nombre)], [[], r.elementos.map(e => e.nombre)], `${t} CSV round trip`);
  const j = leerArchivo(exportarJson({ nombre: "X" }, r.elementos.map((e, i) => ({ ...e, id: `e${i}` }))));
  igual([j.errores, j.elementos.length, j.nombre], [[], r.elementos.length, "X"], `${t} JSON round trip`);
}
igual(parsearEfectos("ca+1; resistencia fuego; car_fija fue 19").efectos, [{ tipo: "ca", valor: "1" }, { tipo: "resistencia", dano: "fuego" }, { tipo: "car_fija", car: "fue", valor: "19" }], "effects mini-syntax");
igual(parsearEfectos("volar 3").errores.length, 1, "unknown effect reported");
igual(parsearCsv('a;b\n"x;y";2\n'), [["a", "b"], ["x;y", "2"]], "CSV with ; and quotes (Excel in Spanish)");
const malo = leerArchivo("nombre,ca,pg\nSin vida,12,\n");
igual([malo.elementos.length, malo.errores.length], [0, 1], "a row with errors is left out and reported");
igual(leerArchivo("{no json").errores, ["No es un JSON válido."], "bad JSON");
// D6: species/background/feat from a library onto a sheet
const hoja0 = { identidad: { especie: "humano", trasfondo: "acolito", eleccionesEspecie: { x: 1 } }, rasgosPropios: [] };
const h1 = aplicarElementoAHoja(hoja0, { tipo: "especie", nombre: "Tritón", datos: { tamano: "Mediano", velocidad: 30, vision: 60, descripcion: "Respira bajo el agua." } });
igual([h1.identidad.especie, h1.identidad.especiePropia.vision, h1.identidad.tamano, h1.rasgosPropios.length, hoja0.identidad.especie], ["propia", 60, "mediano", 1, "humano"], "library species on a sheet (original untouched)");
const h2 = aplicarElementoAHoja(h1, { tipo: "especie", nombre: "Elfo marino", datos: { tamano: "Mediano", descripcion: "Otro." } });
igual(h2.rasgosPropios.map(r => r.nombre), ["Elfo marino"], "changing species replaces its trait");
const h3 = aplicarElementoAHoja(h2, { tipo: "trasfondo", nombre: "Pescador", datos: { habilidades: ["atletismo", "supervivencia", "sigilo"] } });
igual([h3.identidad.trasfondo, h3.identidad.trasfondoPropio.habilidades], ["propio", ["atletismo", "supervivencia"]], "library background (2 skills)");
const h4 = aplicarElementoAHoja(aplicarElementoAHoja(h3, { tipo: "dote", nombre: "Puño", datos: {} }), { tipo: "dote", nombre: "Puño", datos: { descripcion: "v2" } });
igual(h4.rasgosPropios.filter(r => r.nombre === "Puño").map(r => r.texto), ["v2"], "the same feat twice is replaced, not doubled");
// always-on numbers of homebrew traits: the engine adds them (CA, initiative, skill and save proficiency, ability, speed)
const leer = (n) => JSON.parse(readFileSync(new URL(`../datos/srd/${n}.json`, import.meta.url)));
const srd = indexar({ clases: leer("clases"), origenes: leer("origenes"), conjuros: leer("conjuros"), equipo: leer("equipo"), reglas: leer("reglas"), niveles: leer("niveles"), magicos: leer("magicos") });
const habs = srd.listaHabilidades.map(h => h.id);
const val = validarEfectos([{ tipo: "ca", valor: "1" }, { tipo: "iniciativa", valor: "2" }, { tipo: "habilidad", hab: "sigilo" }, { tipo: "velocidad", valor: "10" }], habs);
igual(val.efectos.length, 3, "at most 3 numbers per trait");
igual(validarEfectos([{ tipo: "ca", valor: "" }], habs).errores.length, 1, "a number without value is an error");
igual(validarEfectos([{ tipo: "habilidad", hab: "nada" }], habs).errores.length, 1, "unknown skill is an error");
igual(validarEfectos([{ tipo: "ca", valor: "5" }], habs).avisos.length, 1, "+5 AC only warns");
const base = construirAutomatico(srd, { clase: "guerrero", especie: "humano", trasfondo: srd.listaTrasfondos[0].id });
const r0 = calcular(srd, base, { carga: "srd" });
const conDote = aplicarElementoAHoja(base, { tipo: "dote", nombre: "Centinela del bosque", datos: { descripcion: "Ventaja en… (en la mesa)",
  efectos: [...val.efectos.slice(0, 2), { tipo: "salvacion_comp", car: "sab" }] } });
const conEsp = aplicarElementoAHoja(conDote, { tipo: "especie", nombre: "Ciervo", datos: { velocidad: 35, efectos: [{ tipo: "habilidad", hab: "sigilo" }, { tipo: "car_suma", car: "des", valor: 2, max: 20 }] } });
const r1 = calcular(srd, conEsp, { carga: "srd" });
const rDote = calcular(srd, conDote, { carga: "srd" });
igual([rDote.ca - r0.ca, rDote.iniciativa - r0.iniciativa], [1, 2], "feat: +1 AC and +2 initiative");
igual(r1.caracteristicas.des.valor, Math.min(20, r0.caracteristicas.des.valor + 2), "species +2 DEX (max 20)");
igual(r1.salvaciones.sab.competente, true, "feat gives WIS save proficiency");
igual(r1.habilidades.find(h => h.id === "sigilo").competente, true, "species gives Stealth proficiency");
igual(r1.velocidad, 35, "species speed");
igual(efectosDeRasgos(conEsp).map(e => e.fuente), ["Centinela del bosque", "Centinela del bosque", "Centinela del bosque", "Ciervo", "Ciervo"], "effects tagged with their trait");

console.log(errores ? `\n${errores} errores` : "biblioteca: todo bien");
process.exit(errores ? 1 : 0);
