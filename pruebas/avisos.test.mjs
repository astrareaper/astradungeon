// Checks for notification levels and news (js/clasificarAvisos.js). Run: node pruebas/avisos.test.mjs
import { nivelAviso, nivelDePara, recientes, cuentas, novedadesSinVer } from "../js/clasificarAvisos.js";
let errores = 0;
const igual = (a, b, que) => { if (JSON.stringify(a) !== JSON.stringify(b)) { errores++; console.log(`✗ ${que}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); } };
igual([nivelAviso({ para: ["todos"] }), nivelAviso({ para: ["dm"] }), nivelAviso({ para: ["u1"] }), nivelAviso({}), nivelAviso({ para: ["todos"], nivel: "para_ti" })],
  ["campana", "para_ti", "para_ti", "campana", "para_ti"], "levels from 'para' or stored");
igual([nivelDePara("todos"), nivelDePara("dm"), nivelDePara(["u1", "dm"])], ["campana", "para_ti", "para_ti"], "level when sending");
const ahora = 1000 * 86400000, ts = (dias) => ({ toMillis: () => ahora - dias * 86400000 });
igual(recientes([{ id: "a", creado: ts(10) }, { id: "b", creado: ts(120) }, { id: "c" }], ahora).map(a => a.id), ["a", "c"], "older than 90 days hidden, pending kept");
igual(cuentas([{ para: ["todos"], leidoPor: [] }, { para: ["u1"], leidoPor: [] }, { para: ["u1"], leidoPor: ["u1"] }], "u1"), { para_ti: 1, campana: 1 }, "unread counts by level");
const lista = [{ id: "3" }, { id: "2" }, { id: "1" }];
igual([novedadesSinVer(lista, null).map(n => n.id), novedadesSinVer(lista, "2").map(n => n.id), novedadesSinVer(lista, "3").length, novedadesSinVer([], null).length],
  [["3"], ["3"], 0, 0], "unseen news");
console.log(errores ? `\n${errores} errores` : "avisos: todo bien");
process.exit(errores ? 1 : 0);
