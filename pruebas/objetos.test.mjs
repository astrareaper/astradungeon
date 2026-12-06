// Checks for js/objetos.js: card info per object type, "para ti" lines, catalog filters and order.
// Run: node pruebas/objetos.test.mjs
import { readFileSync } from "node:fs";
import { indexar } from "../js/srd.js";
import { construirAutomatico, calcular } from "../js/reglas.js";
import { fichaObjeto, lineaDe, filtrarObjetos, todosLosObjetos, textoPropiedad, textoMaestria, PROPIEDADES, RESUMEN_OBJETO, grupoDe } from "../js/objetos.js";

const leer = (n) => JSON.parse(readFileSync(new URL(`../datos/srd/${n}.json`, import.meta.url)));
const srd = indexar({ clases: leer("clases"), origenes: leer("origenes"), conjuros: leer("conjuros"), equipo: leer("equipo"), reglas: leer("reglas"), niveles: leer("niveles"), magicos: leer("magicos") });
let errores = 0;
const igual = (a, b, que) => { if (JSON.stringify(a) !== JSON.stringify(b)) { errores++; console.log(`✗ ${que}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); } };
const si = (c, que) => { if (!c) { errores++; console.log(`✗ ${que}`); } };

// every property and mastery in the data has a text; every tool and focus has a summary
for (const a of srd.equipo.armas) {
  for (const p of a.propiedades) si(textoPropiedad(p), `property without text: ${p}`);
  if (a.maestria) si(textoMaestria(srd, a.maestria) && !/^[A-Z][a-z]+:/.test(textoMaestria(srd, a.maestria)), `mastery text: ${a.maestria}`);
}
for (const t of [...srd.equipo.herramientas, ...srd.equipo.objetos]) si(RESUMEN_OBJETO[t.id], `no summary for ${t.id}`);
si(Object.keys(PROPIEDADES).length === 9, "nine properties");

// every SRD object builds a card with a type and a key line
for (const { id } of todosLosObjetos(srd)) {
  const f = fichaObjeto(srd, { id });
  si(f.nombre && f.tipo, `card without name/type: ${id}`);
  si(f.grupo !== "propio", `SRD object in group propio: ${id}`);
}
const garrote = fichaObjeto(srd, { id: "garrote" });
igual(garrote.tipo, "Arma sencilla · cuerpo a cuerpo", "club type");
si(lineaDe(garrote).startsWith("1d4 contundente · 2 lb · 1 PP"), `club line: ${lineaDe(garrote)}`);
si(garrote.chips.some(c => c.t === "ligera" && c.explica) && garrote.chips.some(c => c.t.startsWith("maestría")), "club chips");
igual(lineaDe(fichaObjeto(srd, { id: "cuero_tachonado" })).split(" · ")[0], "CA 12 + DES", "studded leather");
igual(lineaDe(fichaObjeto(srd, { id: "camisote_de_mallas" })).split(" · ")[0], "CA 13 + DES (máx. 2)", "chain shirt");
igual(lineaDe(fichaObjeto(srd, { id: "placas" })).split(" · ")[0], "CA 18", "plate");
igual(lineaDe(fichaObjeto(srd, { id: "escudo" })).split(" · ")[0], "CA +2", "shield");
const amuleto = fichaObjeto(srd, { id: "m_amulet_of_health" });
si(amuleto.rareza === "rara" && amuleto.sintonizacion && amuleto.resumen, "magic item card");
const propio = fichaObjeto(srd, { id: "propio_x", nombre: "Amuleto de la luna", descripcion: "Brilla de noche.", peso: 1, consumible: true });
igual([propio.tipo, propio.resumen, propio.consumible, propio.grupo], ["Objeto propio", "Brilla de noche.", true, "propio"], "custom object card");

// "para ti": a wizard with a longsword (not proficient), a fighter with a longsword, armour CA comparison
const mago = construirAutomatico(srd, { clase: "mago", especie: "humano", trasfondo: srd.listaTrasfondos[0].id });
const fm = fichaObjeto(srd, { id: "espada_larga" }, { hoja: mago });
si(fm.paraTi.some(l => l.aviso && l.texto.includes("No eres competente")), "wizard: longsword not proficient");
const guerrero = construirAutomatico(srd, { clase: "guerrero", especie: "humano", trasfondo: srd.listaTrasfondos[0].id });
guerrero.inventario.objetos = [];
const fg = fichaObjeto(srd, { id: "espada_larga" }, { hoja: guerrero });
si(fg.paraTi[0].texto.startsWith("Ataque +") && fg.paraTi[0].texto.includes("a dos manos 1d10"), `fighter longsword: ${fg.paraTi[0]?.texto}`);
si(!fg.paraTi.some(l => l.aviso), "fighter: proficient with a longsword");
const r = calcular(srd, guerrero);
const placas = fichaObjeto(srd, { id: "placas" }, { hoja: guerrero, r });
si(/Con ella: CA 1[89] /.test(placas.paraTi[0].texto) && placas.paraTi[0].texto.includes(`ahora ${r.ca}`), `plate for the fighter: ${placas.paraTi[0].texto}`);
const placasMago = fichaObjeto(srd, { id: "placas" }, { hoja: mago });
si(placasMago.paraTi.some(l => l.aviso && l.texto.includes("No eres competente")), "wizard: plate not proficient");
// an object already in the sheet (indice): no "carga quedaría" line, weapon from the sheet's attacks
guerrero.inventario.objetos = [{ id: "daga", cantidad: 1, equipado: true, ranura: "mano_principal" }];
const daga = fichaObjeto(srd, guerrero.inventario.objetos[0], { hoja: guerrero, indice: 0 });
si(daga.paraTi[0].texto.startsWith("Ataque +") && !daga.paraTi.some(l => l.texto.includes("carga")), "dagger in the sheet");
// weight against carrying capacity (SRD rule)
const cuerda = fichaObjeto(srd, { id: "cuerda" }, { hoja: guerrero, reglas: { carga: "srd" } });
si(cuerda.paraTi.some(l => l.texto.startsWith("Tu carga quedaría")), "rope: carrying line");

// catalog filters, search (accents, English names) and order
const todo = todosLosObjetos(srd);
igual(filtrarObjetos(srd, todo, { grupo: "armaduras", sub: { categoria: "escudo" } }).map(o => o.id), ["escudo"], "filter: shields");
si(filtrarObjetos(srd, todo, { grupo: "armas", sub: { categoria: "marcial", alcance: "a distancia" } }).every(o => srd.objetos[o.id].categoria === "marcial" && srd.objetos[o.id].alcance === "a distancia"), "filter: martial ranged");
si(filtrarObjetos(srd, todo, { texto: "pocion curacion" }).some(o => o.id === "pocion_de_curacion"), "search without accents");
si(filtrarObjetos(srd, todo, { texto: "longsword" }).some(o => o.id === "espada_larga"), "search by English name");
si(filtrarObjetos(srd, todo, { grupo: "magicos", sub: { rareza: "legendaria", sintonizacion: "si" } }).every(o => srd.objetos[o.id].rareza === "legendaria" && srd.objetos[o.id].sintonizacion), "filter: legendary with attunement");
const caros = filtrarObjetos(srd, todo, { grupo: "armaduras", orden: "precio_desc" });
igual(caros[0].id, "placas", "most expensive armour first");
igual(grupoDe(srd, "m_bag_of_holding"), "magicos", "magic group");
// custom objects in a list (convoy) are kept by "Todo" and the text search
igual(filtrarObjetos(srd, [{ id: "propio_1", nombre: "Llave de hueso" }, { id: "daga" }], { texto: "hueso" }).map(o => o.id), ["propio_1"], "search custom objects");

console.log(errores ? `\n${errores} errores` : "objetos: todo bien");
process.exit(errores ? 1 : 0);
