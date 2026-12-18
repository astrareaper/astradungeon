// Checks for js/objetos.js: card info per object type, "para ti" lines, catalog filters and order.
// Run: node pruebas/objetos.test.mjs
import { readFileSync } from "node:fs";
import { indexar } from "../js/srd.js";
import { construirAutomatico, calcular } from "../js/reglas.js";
import { construirDef } from "../js/objetosPropios.js";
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

// ---------- custom objects with rules (js/objetosPropios.js) ----------
const pj = construirAutomatico(srd, { clase: "guerrero", especie: "humano", trasfondo: srd.listaTrasfondos[0].id });
pj.inventario.objetos = [];
// a +1 martial weapon, versatile, made by hand
const espada = construirDef({ tipo: "arma", nombre: "Espada de la marea", categoriaArma: "marcial", alcanceArma: "cuerpo a cuerpo", dano: "1d8", tipoDano: "cortante",
  propiedades: ["versátil"], danoVersatil: "1d10", rareza: "poco común", bono: "1", peso: "3", maestria: "Sap" });
si(espada.def && !espada.errores.length, `custom weapon: ${espada.errores}`);
igual(espada.def.tipo, "magico", "a +1 weapon is magic");
pj.inventario.objetos.push({ id: "propio_espada", nombre: "Espada de la marea", cantidad: 1, def: espada.def });
const rSin = calcular(srd, { ...pj, inventario: { oro: 0, objetos: [{ id: "espada_larga", cantidad: 1 }] } });
const rCon = calcular(srd, pj);
const aSin = rSin.ataques.find(a => a.indice === 0), aCon = rCon.ataques.find(a => a.indice === 0);
si(aCon && aSin && aCon.bono === aSin.bono + 1, `custom +1 weapon: attack ${aCon?.bono} vs longsword ${aSin?.bono}`);
si(aCon?.versatil && aCon.danoDos.startsWith("1d10"), "custom weapon versatile damage");
const fEsp = fichaObjeto(srd, pj.inventario.objetos[0], { hoja: pj, indice: 0 });
si(fEsp.tipo.endsWith("· propio") && fEsp.linea[0] === "1d8 cortante" && fEsp.chips.some(c => c.t === "+1 ataque y daño"), `custom weapon card: ${fEsp.tipo} ${fEsp.linea} ${fEsp.chips.map(c => c.t)}`);
// heavy armour with fixed AC 17, wearing it gives AC 17 (+ fighting style if any)
const arm = construirDef({ tipo: "armadura", nombre: "Coraza de hueso", categoriaArmadura: "pesada", caBase: "17", fuerzaMinima: "13", desventajaSigilo: "on", peso: "50" });
si(arm.def?.tipo === "armadura" && arm.def.maxDes === 0, "custom heavy armour");
const pjA = structuredClone(pj); pjA.inventario.objetos = [{ id: "propio_coraza", cantidad: 1, equipado: true, ranura: "cuerpo", def: arm.def }];
const caA = calcular(srd, pjA).ca;
si(caA === 17 || caA === 18, `custom armour AC: ${caA}`);
// accessory: ring +1 AC and saves with attunement; works only attuned
const anillo = construirDef({ tipo: "accesorio", nombre: "Anillo del faro", ranura: "anillo", rareza: "rara", sintonizacion: "on",
  efectos: [{ tipo: "ca", valor: "1" }, { tipo: "salvaciones", valor: "1" }] });
si(anillo.def?.ranura === "anillo" && anillo.def.efectos.length === 2 && anillo.def.precio === 4000, "custom ring def + suggested price");
const pjR = structuredClone(pj); pjR.inventario.objetos = [{ id: "propio_anillo", cantidad: 1, equipado: true, ranura: "anillo1", def: anillo.def }];
const caSin = calcular(srd, pjR).ca;
pjR.inventario.objetos[0].sintonizado = true;
si(calcular(srd, pjR).ca === caSin + 1, "custom ring adds AC only when attuned");
// checks: errors stop, warnings don't
si(construirDef({ tipo: "arma", nombre: "X", dano: "1d6", tipoDano: "cortante", propiedades: ["arrojadiza"], rangoNormal: "60", rangoMax: "20" }).errores.length, "range max < normal is an error");
si(construirDef({ tipo: "arma", nombre: "X", dano: "1d6", tipoDano: "cortante", propiedades: ["ligera", "a dos manos"] }).avisos.length, "light + two-handed warns");
si(construirDef({ tipo: "arma", nombre: "X", dano: "1d6", tipoDano: "cortante", bono: "3", rareza: "poco común" }).avisos.some(a => a.includes("muy rara")), "bonus/rarity mismatch warns");
si(construirDef({ tipo: "equipo", nombre: "" }).errores.length, "no name is an error");
igual(construirDef({ tipo: "consumible", nombre: "Tónico", rareza: "común" }).def.precio, 50, "magic consumable: half price");

// more kinds: provisions, scroll, magic container, key object, treasure, custom ammunition counted by its weapon
const prov = construirDef({ tipo: "provisiones", nombre: "Pastel de carne", puntos: "12" });
si(prov.def?.provision === 12 && prov.def.consumible, "custom provisions");
si(construirDef({ tipo: "provisiones", nombre: "X", puntos: "0" }).errores.length, "provisions need points");
const perg = construirDef({ tipo: "pergamino", nombre: "Pergamino de bola de fuego", conjuro: "fireball" });
si(perg.def?.tipo === "magico" && perg.def.categoria === "pergamino" && perg.def.conjuro === "fireball" && perg.def.consumible, "scroll");
const fPerg = fichaObjeto(srd, { id: "propio_perg", def: perg.def });
si(fPerg.linea[0].startsWith(srd.conjuros.fireball.nombre), `scroll card line: ${fPerg.linea}`);
const bolsa = construirDef({ tipo: "contenedor", nombre: "Saco sin fondo", rareza: "poco común", capacidad: "300" });
si(bolsa.def?.efectos.some(e => e.tipo === "contenedor" && e.capacidad === 300), "magic container");
const llave = construirDef({ tipo: "clave", nombre: "Llave de hueso" });
si(llave.def?.clave && fichaObjeto(srd, { id: "propio_llave", def: llave.def }).chips.some(c => c.t === "objeto clave"), "key object chip");
si(fichaObjeto(srd, { id: "propio_gema", def: construirDef({ tipo: "tesoro", nombre: "Rubí", precio: "500" }).def }).tipo.startsWith("Tesoro"), "treasure");
const flechas = construirDef({ tipo: "municion", nombre: "Flechas de plata", municionTipo: "flecha" });
const arquero = construirAutomatico(srd, { clase: "explorador", especie: "humano", trasfondo: srd.listaTrasfondos[0].id });
arquero.inventario.objetos = [{ id: "arco_largo", cantidad: 1, equipado: true, ranura: "mano_principal" }, { id: "flechas", cantidad: 20 }, { id: "propio_flechas", cantidad: 5, def: flechas.def }];
const arco = calcular(srd, arquero).ataques.find(a => a.id === "arco_largo");
igual(arco?.municionQueda, 25, "custom arrows count for the longbow");
igual(fichaObjeto(srd, { id: "pan_x", ...{} }).tipo, "Objeto propio", "unknown object");

// note objects: the text stays behind "Leer"; without text it's an error
const nota = construirDef({ tipo: "nota", nombre: "Nota del capitán", descripcion: "Una nota vieja hallada en un barco", texto: "El tesoro de mi tripulación se encuentra enterrado junto a la mina." });
igual(nota.errores.length, 0, "note: no errors");
igual(nota.def?.texto?.startsWith("El tesoro"), true, "note keeps its text");
const fNota = fichaObjeto(srd, { id: "propio_nota1", nombre: "Nota del capitán", def: nota.def, cantidad: 1 });
igual(fNota.texto?.includes("junto a la mina"), true, "note card carries the text for Leer");
igual(fNota.resumen, "Una nota vieja hallada en un barco", "note card shows the outside description");
igual(construirDef({ tipo: "nota", nombre: "Vacía" }).errores.length > 0, true, "note without text is an error");

console.log(errores ? `\n${errores} errores` : "objetos: todo bien");
process.exit(errores ? 1 : 0);
