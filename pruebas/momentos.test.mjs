// Memorial (phase C): order, secrets, the highlighted moment, counts per kind, level-up moments, fallen characters.
import { ordenarMomentos, visibles, destacado, porTipo, momentoDeNivel, lista, caidosPorMarcar, nombreTipo } from "../js/momentos.js";

let errores = 0;
const igual = (a, b, msg) => { if (JSON.stringify(a) !== JSON.stringify(b)) { errores++; console.log(`✗ ${msg}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); } };

const m = [
  { id: "a", tipo: "hazana", sesion: 1, creado: 10 },
  { id: "b", tipo: "traicion", sesion: 3, creado: 30, secreto: true },
  { id: "c", tipo: "hallazgo", sesion: 2, creado: 20, destacado: true },
  { id: "d", tipo: "hazana", sesion: 2, creado: 25 },
];
igual(ordenarMomentos(m).map(x => x.id), ["b", "d", "c", "a"], "newest session first, then newest created");
igual(visibles(m).map(x => x.id), ["a", "c", "d"], "players don't see secrets");
igual(visibles(m, true).length, 4, "the DM sees everything");
igual(destacado(m).id, "c", "highlighted moment on the front page");
igual(destacado(m.map(x => ({ ...x, destacado: false }))).id, "d", "otherwise the newest public one");
igual(destacado([{ id: "x", secreto: true }]), null, "a secret never shows on the front page");
igual(porTipo(m), [["hazana", "Hazaña", 2], ["hallazgo", "Hallazgo", 1], ["traicion", "Traición", 1]], "counts per kind");
igual(nombreTipo("raro"), "Momento", "unknown kind");

const mn = momentoDeNivel([{ id: "s1", name: "Thalia" }, { id: "s2", name: "Brom" }], 5, 4);
igual([mn.titulo, mn.texto, mn.personajes, mn.sesion], ["El grupo llega a nivel 5", "Thalia y Brom suben a nivel 5.", ["s1", "s2"], 4], "level-up moment");
igual(lista(["A", "B", "C"]), "A, B y C", "Spanish list");

const hojas = [{ id: "s1" }, { id: "s2", caido: { en: 1 } }, { id: "s3" }];
igual(caidosPorMarcar({ tipo: "caido", personajes: ["s1", "s2"] }, hojas).map(h => h.id), ["s1"], "fallen: mark the ones not marked yet");
igual(caidosPorMarcar({ tipo: "caido", personajes: ["s1"], secreto: true }, hojas), [], "a secret fall marks nobody until revealed");
igual(caidosPorMarcar({ tipo: "hazana", personajes: ["s1"] }, hojas), [], "only fallen moments mark");

console.log(errores ? `\n${errores} errores` : "momentos: todo bien");
process.exit(errores ? 1 : 0);
