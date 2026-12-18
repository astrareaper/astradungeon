// Checks for accent colours (js/colores.js). Run: node pruebas/colores.test.mjs
import { coloresDeCampana, colorLibre, colorParaHoja, ocupados, rangoDe, PALETA_PJ, claseRareza, claseEscuela, claseDeClase } from "../js/colores.js";
let errores = 0;
const igual = (a, b, que) => { if (JSON.stringify(a) !== JSON.stringify(b)) { errores++; console.log(`✗ ${que}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); } };
const hojas = [{ id: "a", name: "Ana", color: 2, createdAt: { seconds: 3 } }, { id: "b", name: "Bea", createdAt: { seconds: 1 } }, { id: "c", name: "Ceo", createdAt: { seconds: 2 } }];
igual(coloresDeCampana(hojas), { a: 2, b: 0, c: 1 }, "explicit colour kept, the rest take the first free ones in join order");
igual(colorLibre(hojas), 3, "next free colour");
igual(ocupados(hojas, "b"), { 2: "Ana", 1: "Ceo" }, "taken colours with names, without me");
igual(coloresDeCampana(Array.from({ length: 12 }, (_, i) => ({ id: `h${i}` }))).h11 < PALETA_PJ.length, true, "more players than colours wrap around");
igual([rangoDe({}, { legendarias: [{}] }), rangoDe({}, {}), rangoDe({ rango: "jefe" }, { legendarias: [{}] })], ["legendario", "normal", "jefe"], "monster ranks");
igual([claseRareza("Poco común"), claseRareza("muy rara"), claseRareza("Artefacto"), claseRareza("variable")], ["rareza-poco-comun", "rareza-muy-rara", "rareza-artefacto", ""], "rarity classes");
igual([claseEscuela("Evocación"), claseEscuela("Nigromancia"), claseEscuela("x")], ["escuela-evocacion", "escuela-nigromancia", ""], "school classes");
igual([claseDeClase("paladin"), claseDeClase("Pícaro"), claseDeClase("")], ["clase-paladin", "clase-picaro", ""], "class classes");
// profile colour on approval: used when free; otherwise the first free one and the player is asked to pick
igual(colorParaHoja(hojas, 5), { color: 5, pendiente: false }, "free profile colour is used");
igual(colorParaHoja(hojas, 2), { color: 3, pendiente: true }, "taken profile colour: first free one, player picks");
igual(colorParaHoja(hojas, undefined), { color: 3, pendiente: false }, "no profile colour: first free one, no question");
console.log(errores ? `\n${errores} errores` : "colores: todo bien");
process.exit(errores ? 1 : 0);
