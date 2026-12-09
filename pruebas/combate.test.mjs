// Checks for the initiative order rules (js/combate.js): scale, table reorder, timeline drop, initials.
// Run: node pruebas/combate.test.mjs
import { ordenar, escalaIniciativa, moverEnTabla, moverEnLinea, iniciales, estadoVida } from "../js/iniciativa.js";
let errores = 0;
const igual = (a, b, que) => { if (JSON.stringify(a) !== JSON.stringify(b)) { errores++; console.log(`✗ ${que}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); } };
const grupo = () => [
  { id: "a", nombre: "Ana", iniciativa: 18 }, { id: "b", nombre: "Bea", iniciativa: 15 }, { id: "c", nombre: "Lobo 1", iniciativa: 15 },
  { id: "d", nombre: "Lobo 2", iniciativa: 10 }, { id: "e", nombre: "Eli", iniciativa: 4 }];
const ini = (ps, id) => ps.find(p => p.id === id).iniciativa;

igual(escalaIniciativa(grupo()), 20, "scale 20");
igual(escalaIniciativa([{ iniciativa: 22 }]), 25, "22 → 25");
igual(escalaIniciativa([{ iniciativa: 27 }]), 30, "27 → 30");
igual(escalaIniciativa([{ iniciativa: 25 }]), 25, "25 → 25");
igual(escalaIniciativa([{ iniciativa: null }]), 20, "no initiative → 20");

// two 15s: swapping them keeps 15 and the new order
let g = grupo();
igual(moverEnTabla(g, "c", 1), ["a", "c", "b", "d", "e"], "swap the two 15s");
igual([ini(g, "c"), ini(g, "b")], [15, 15], "both stay 15");
// moving a 15 below the 10: takes 10 - 1 = 9
g = grupo();
igual(moverEnTabla(g, "b", 3), ["a", "c", "d", "b", "e"], "15 below the 10");
igual(ini(g, "b"), 9, "takes one less than the one above");
// to the top: one more than the one below
g = grupo();
igual(moverEnTabla(g, "e", 0), ["e", "a", "b", "c", "d"], "to the top");
igual(ini(g, "e"), 19, "one more than the one below");
// between two equal ones: takes their value
g = grupo();
igual(moverEnTabla(g, "d", 2), ["a", "b", "d", "c", "e"], "between two 15s");
igual(ini(g, "d"), 15, "takes the value of the two equal neighbours");
// above a 15 and below the 18 when the one below is 17: 18 - 1 = 17 ties with... no tie here
g = [{ id: "x", nombre: "X", iniciativa: 18 }, { id: "y", nombre: "Y", iniciativa: 17 }, { id: "z", nombre: "Z", iniciativa: 3 }];
igual(moverEnTabla(g, "z", 1), ["x", "z", "y"], "lands before a 17 with 17 (tie-break keeps it first)");
igual(ini(g, "z"), 17, "18 - 1 = 17");
// the order survives a new sort (stored tie-breaks)
igual(ordenar(g).map(p => p.id), ["x", "z", "y"], "sorting again keeps the DM's order");
// timeline: dropped at 12 goes after anyone already at 12
g = grupo(); g.push({ id: "f", nombre: "F", iniciativa: 12 });
igual(moverEnLinea(g, "a", 12), ["b", "c", "f", "a", "d", "e"], "timeline drop at 12");
igual(ini(g, "a"), 12, "timeline sets the value");
// the table then can reorder the tie
igual(moverEnTabla(g, "a", 2), ["b", "c", "a", "f", "d", "e"], "reorder the tie at 12");
igual(ini(g, "a"), 12, "still 12");

igual([iniciales("Lobo 1"), iniciales("Lobo terrible 2"), iniciales("Goblin"), iniciales("Dragón rojo adulto")], ["L1", "LT2", "G", "DR"], "initials");
igual([estadoVida(10, 10), estadoVida(6, 10), estadoVida(5, 10), estadoVida(2, 10), estadoVida(0, 10)], ["sano", "tocado", "debilitado", "moribundo", "derrotado"], "health states");

console.log(errores ? `\n${errores} errores` : "combate: todo bien");
process.exit(errores ? 1 : 0);
