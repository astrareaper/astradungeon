// Checks for js/equipo.js and the engine's equipment rules (slots, hands, magic effects).
// Run: node pruebas/equipo.test.mjs
import { readFileSync } from "node:fs";
import { indexar } from "../js/srd.js";
import { construirAutomatico, calcular } from "../js/reglas.js";
import { equipar, desequipar, ocupacion } from "../js/equipo.js";

const leer = (n) => JSON.parse(readFileSync(new URL(`../datos/srd/${n}.json`, import.meta.url)));
const srd = indexar({ clases: leer("clases"), origenes: leer("origenes"), conjuros: leer("conjuros"), equipo: leer("equipo"), reglas: leer("reglas"), niveles: leer("niveles"), magicos: leer("magicos") });
let errores = 0;
const igual = (a, b, que) => { if (JSON.stringify(a) !== JSON.stringify(b)) { errores++; console.log(`✗ ${que}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); } };

// A fighter with only what we give them
const h = construirAutomatico(srd, { clase: "guerrero", especie: "humano", trasfondo: srd.listaTrasfondos[0].id });
h.caracteristicas = { fue: 16, des: 12, con: 14, int: 10, sab: 10, car: 8 };
h.identidad.bonosTrasfondo = {};
h.inventario.objetos = [
  { id: "espada_larga", cantidad: 1 }, { id: "escudo", cantidad: 1 }, { id: "cota_de_mallas", cantidad: 1 },
  { id: "placas", cantidad: 1 }, { id: "m_armor_1", cantidad: 1, base: "cota_de_mallas" }, { id: "m_cloak_of_protection", cantidad: 1 },
  { id: "m_gauntlets_of_ogre_power", cantidad: 1 }, { id: "daga", cantidad: 2 }, { id: "mandoble", cantidad: 1 }
];
const i = (id) => h.inventario.objetos.findIndex(o => o.id === id);

equipar(srd, h, i("cota_de_mallas"));
equipar(srd, h, i("escudo"));
equipar(srd, h, i("espada_larga"));
const defensa = calcular(srd, h).caDetalle.includes("+1") ? 1 : 0; // fighting style Defense
igual(calcular(srd, h).ca, 18 + defensa, "chain mail 16 + shield 2");
const quitados = equipar(srd, h, i("placas"));
igual(quitados.map(o => o.id), ["cota_de_mallas"], "plate replaces chain mail");
igual(h.inventario.objetos[i("cota_de_mallas")].equipado, false, "only one body armor");
igual(calcular(srd, h).ca, 20 + defensa, "plate 18 + shield 2");
igual(calcular(srd, h).velocidad, 30, "STR 16 is enough for plate");
h.caracteristicas.fue = 13;
igual(calcular(srd, h).velocidad, 20, "STR 13 < 15: −10 feet");
equipar(srd, h, i("m_gauntlets_of_ogre_power"));
igual(calcular(srd, h).caracteristicas.fue.valor, 13, "gauntlets need attunement");
h.inventario.objetos[i("m_gauntlets_of_ogre_power")].sintonizado = true;
igual(calcular(srd, h).caracteristicas.fue.valor, 19, "gauntlets set STR 19");
igual(calcular(srd, h).velocidad, 30, "with STR 19 the plate is fine");
equipar(srd, h, i("m_armor_1"));
igual(calcular(srd, h).ca, 16 + 1 + 2 + defensa, "Armor +1 (chain mail) + shield");
equipar(srd, h, i("m_cloak_of_protection"));
h.inventario.objetos[i("m_cloak_of_protection")].sintonizado = true;
const r = calcular(srd, h);
igual(r.ca, 20 + defensa, "cloak of protection +1");
igual(r.salvaciones.con.bono, 2 + 2 + 1, "cloak +1 to saves (CON 14, proficient)");
// hands: greatsword takes both hands and the shield and longsword leave
equipar(srd, h, i("mandoble"));
const oc = ocupacion(srd, h);
igual([oc.slots.mano_principal, oc.slots.mano_secundaria], [i("mandoble"), i("mandoble")], "greatsword in both hands");
igual(h.inventario.objetos[i("escudo")].equipado, false, "shield unequipped by a two-handed weapon");
// versatile: longsword two-handed switches the damage die
desequipar(h, i("mandoble"));
h.inventario.objetos[i("espada_larga")].dosManos = true;
equipar(srd, h, i("espada_larga"));
const ataque = calcular(srd, h).ataques.find(a => a.id === "espada_larga");
igual([ataque.dano.split(" ")[0], ataque.danoDos.split(" ")[0], ataque.aDosManos], ["1d8", "1d10", true], "versatile longsword");
// two light weapons: off-hand attack
desequipar(h, i("espada_larga"));
h.inventario.objetos[i("daga")].cantidad = 1;
h.inventario.objetos.push({ id: "hoz", cantidad: 1 });
equipar(srd, h, i("daga")); equipar(srd, h, i("hoz"));
igual(calcular(srd, h).ataques.some(a => a.otraMano), true, "off-hand attack with two light weapons");
// too many attuned items
for (const id of ["m_ring_of_protection", "m_amulet_of_health", "m_headband_of_intellect"]) { h.inventario.objetos.push({ id, cantidad: 1, sintonizado: true }); equipar(srd, h, h.inventario.objetos.length - 1); }
igual(calcular(srd, h).equipo.avisos.some(t => t.includes("sintonizados")), true, "more than 3 attuned objects is reported");
// carrying: STR 13 → 195 lb; detailed tiers at 65 and 130 lb
const c = construirAutomatico(srd, { clase: "guerrero", especie: "humano", trasfondo: srd.listaTrasfondos[0].id });
c.caracteristicas = { fue: 13, des: 10, con: 10, int: 10, sab: 10, car: 10 }; c.identidad.bonosTrasfondo = {};
c.inventario.objetos = [{ id: "placas", cantidad: 1 }]; c.inventario.oro = 0; // 65 lb, not equipped
igual(calcular(srd, c, { carga: "srd" }).carga.capacidad, 195, "capacity STR × 15");
igual(calcular(srd, c, { carga: "srd" }).velocidad, 30, "65 lb is fine under the SRD rule");
c.inventario.objetos.push({ id: "cadena", cantidad: 1 }); // +10 lb = 75 > 65
igual(calcular(srd, c, { carga: "detallada" }).velocidad, 20, "detailed: over STR×5 → −10");
c.inventario.objetos.push({ id: "barril", cantidad: 2 }); // +140 = 215 > 195
igual(calcular(srd, c, { carga: "srd" }).velocidad, 5, "over capacity → 5 feet");
igual(calcular(srd, c, { carga: "libre" }).velocidad, 30, "no weight in a casual campaign");
c.inventario.objetos.push({ id: "m_bag_of_holding", cantidad: 1 });
c.inventario.objetos[2].contenedor = "m_bag_of_holding";
igual(calcular(srd, c, { carga: "srd" }).carga.peso, 65 + 10 + 5, "objects in a Bag of Holding don't weigh (the bag does)");
console.log(`equipo: ${errores} errores`);
process.exit(errores ? 1 : 0);
