// Checks for js/lanzar.js (slots, higher-level casting, cantrip upgrades) against the real spell data.
// Run: node pruebas/lanzar.test.mjs
import { readFileSync } from "node:fs";
import { nivelParaLanzar, nivelesPotenciar, efectoPotenciado, valorTruco, componenteConsumido, cdConcentracion, multiplicarDados } from "../js/lanzar.js";

const conjuros = Object.fromEntries(JSON.parse(readFileSync(new URL("../datos/srd/conjuros.json", import.meta.url))).conjuros.map(c => [c.id, c]));
let errores = 0;
const igual = (a, b, que) => { if (JSON.stringify(a) !== JSON.stringify(b)) { errores++; console.log(`✗ ${que}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); } };

igual(nivelParaLanzar(1, [2, 3], [0, 0]), 1, "uses its own level");
igual(nivelParaLanzar(1, [2, 3], [2, 0]), 2, "falls back to a higher slot");
igual(nivelParaLanzar(2, [2, 3], [0, 3]), null, "no slot of its level or higher");
igual(nivelParaLanzar(1, [, , 2], [], true), 3, "pact magic casts at pact level");
igual(nivelesPotenciar(1, [2, 3, 1], [0, 1, 1]), [2], "higher levels with free slots");
igual(nivelesPotenciar(1, [, , 2], [], true), [], "pact can't choose");
igual(efectoPotenciado(conjuros["fireball"], 5), "+2d6 de daño", "fireball at 5");
igual(efectoPotenciado(conjuros["cure-wounds"], 3), "+4d8 de curación", "cure wounds at 3");
igual(efectoPotenciado(conjuros["magic-missile"], 3), "+2 dardos", "magic missile at 3");
igual(efectoPotenciado(conjuros["bless"], 2), "+1 objetivo", "bless at 2");
igual(efectoPotenciado(conjuros["heal"], 8), "+20 de curación", "heal at 8");
igual(valorTruco(conjuros["fire-bolt"], 1), "1d10", "fire bolt level 1");
igual(valorTruco(conjuros["fire-bolt"], 5), "2d10", "fire bolt level 5");
igual(valorTruco(conjuros["fire-bolt"], 17), "4d10", "fire bolt level 17");
igual(valorTruco(conjuros["eldritch-blast"], 11), "3 rayos", "eldritch blast level 11");
igual(componenteConsumido(conjuros["arcane-lock"]), "polvo de oro de 25+ po", "consumed component");
igual(componenteConsumido(conjuros["fireball"]), "", "no consumed component");
igual(cdConcentracion(7), 10, "concentration DC min 10");
igual(cdConcentracion(44), 22, "concentration DC half damage");
igual(cdConcentracion(100), 30, "concentration DC max 30");
igual(multiplicarDados("2d8", 3), "6d8", "dice multiply");
const conMejora = Object.values(conjuros).filter(c => /Using a Higher-Level Spell Slot|Cantrip Upgrade/.test(c.textoOriginal));
igual(conMejora.filter(c => !c.mejora).map(c => c.id), [], "every spell with an upgrade has `mejora`");
console.log(`lanzar: ${errores} errores`);
process.exit(errores ? 1 : 0);
