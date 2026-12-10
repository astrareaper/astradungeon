// XP levelling rules (js/experiencia.js). Run: node pruebas/experiencia.test.mjs
import { umbral, nivelPorXp, progreso, listaParaSubir, progresionDe, xpDe, repartir, subenConElGrupo, companerosQueSiguen, porExperiencia, opcionesProgresion, limiteNivel, xpConTope, nivelesDetras, difNivel, nivelesSobreLimite } from "../js/experiencia.js";
let errores = 0;
const igual = (a, b, que) => { if (JSON.stringify(a) !== JSON.stringify(b)) { errores++; console.log(`✗ ${que}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); } };
const hoja = (id, nivel, extra = {}, h = {}) => ({ id, ...h, sheet: { identidad: { nivel, ...extra } } });
igual([umbral(1), umbral(2), umbral(5), umbral(20)], [0, 300, 6500, 355000], "thresholds");
igual([nivelPorXp(0), nivelPorXp(299), nivelPorXp(300), nivelPorXp(6500), nivelPorXp(999999)], [1, 1, 2, 5, 20], "level from XP");
igual(progreso(9200, 5), { xp: 9200, desde: 6500, hasta: 14000, pct: 36 }, "bar between levels");
igual(progreso(400000, 20).pct, 100, "level 20 bar full");
const c = { reglas: { nivelacion: "experiencia" }, xpGrupo: 900 };
const thalia = hoja("t", 3), kael = hoja("k", 2), fijo = hoja("f", 2, { progresion: "fijo" }), indiv = hoja("i", 2, { progresion: "individual", xp: 250 });
const lobo = hoja("l", 1, { progresion: "dueno" }, { acompanaA: "k" }), suelto = hoja("s", 1, { progresion: "dueno" });
igual([porExperiencia(c), porExperiencia({}), porExperiencia({ levelingType: "xp" })], [true, false, true], "campaign mode");
igual([progresionDe(thalia), progresionDe(fijo), progresionDe(lobo), progresionDe(suelto)], ["grupo", "fijo", "dueno", "grupo"], "progression (companion rule needs a partner)");
igual([xpDe(c, thalia), xpDe(c, indiv), xpDe(c, fijo)], [900, 250, null], "XP each sheet counts with");
const todas = [thalia, kael, fijo, indiv, lobo];
igual(todas.map(h => listaParaSubir(c, h, todas)), [false, true, false, false, true], "ready to level (group 900 → 3; individual 250 → 1; companion behind its partner)");
igual(listaParaSubir({ reglas: { nivelacion: "hitos" } }, kael, todas), false, "milestone campaigns never mark by XP");
igual(subenConElGrupo(todas).map(h => h.id), ["t", "k"], "party level-up skips individual, fixed and companions");
igual(companerosQueSiguen(todas, [kael]).map(h => h.id), ["l"], "companion follows its partner");
igual([repartir(450, 4), repartir(100, 0)], [112, 100], "split per character present");
// gap safeguard (default 3 levels above the party; customisable; 0 = no limit)
const g = [hoja("a", 5), hoja("b", 5), hoja("x", 8, { progresion: "individual", xp: 120000 }), hoja("n", 1)];
const cg = { reglas: { nivelacion: "experiencia" }, xpGrupo: 6500 };
igual([difNivel(cg), difNivel({ reglas: { difNivel: 2 } }), difNivel({ reglas: { difNivel: 0 } })], [3, 2, null], "gap setting");
igual(limiteNivel(cg, g), 8, "limit = party level 5 + 3");
igual(listaParaSubir(cg, g[2], g), false, "own XP can't take a sheet past the limit");
igual(xpConTope(cg, g, 999999), 48000 - 1, "own XP kept under the level above the limit");
igual(xpConTope(cg, g, 250000, 12), 100000, "a sheet already past the limit keeps its level's XP");
igual(nivelesSobreLimite(cg, hoja("y", 11, { progresion: "individual" }), g), 3, "levels above the limit");
igual([nivelesDetras(cg, g[3], g), nivelesDetras(cg, g[0], g)], [4, 0], "a sheet far behind the party is flagged");
igual([opcionesProgresion(hoja("p", 1)).map(([v]) => v), opcionesProgresion(hoja("q", 1, {}, { mode: "pnj" })).map(([v]) => v),
  opcionesProgresion(hoja("r", 1, {}, { mode: "pnj", asignacion: "acompanante", acompanaA: "p" })).map(([v]) => v)],
  [["grupo", "individual"], ["grupo", "individual", "fijo"], ["grupo", "individual", "fijo", "dueno"]], "who can use which rule");
console.log(errores ? `\n${errores} errores` : "experiencia: todo bien");
process.exit(errores ? 1 : 0);
