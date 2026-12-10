// Sessions and attendance (phase B): next session, numbering, counts, the table's minimum, cover marks to undo.
import { proxima, ordenadas, siguienteNumero, conteo, minimo, coberturasPendientes, fechaSesion, diasHasta, cuando } from "../js/sesiones.js";

let errores = 0;
const igual = (a, b, msg) => { if (JSON.stringify(a) !== JSON.stringify(b)) { errores++; console.log(`✗ ${msg}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); } };

const ses = [
  { id: "a", numero: 1, fecha: "2026-11-01T18:00", estado: "jugada" },
  { id: "b", numero: 2, fecha: "2026-11-08T18:00", estado: "cancelada" },
  { id: "c", numero: 2, fecha: "2026-11-15T18:00", estado: "jugada" },
  { id: "d", numero: 3, fecha: "2026-12-12T18:00", estado: "programada",
    asistencia: { u1: { r: "si" }, u2: { r: "no" }, u3: { r: "cubranme", cubrir: ["s3"] } } },
];
igual(proxima(ses)?.id, "d", "next session = the programmed one");
igual(proxima(ses.slice(0, 3)), null, "no programmed session");
igual(ordenadas(ses).map(s => s.id), ["d", "c", "b", "a"], "list newest first");
igual(siguienteNumero(ses.slice(0, 3)), 3, "cancelled sessions don't use up a number");
igual(siguienteNumero([], { sesion: 7 }), 8, "continues from the summary the DM wrote by hand");
igual(siguienteNumero([]), 1, "first session");

const jug = [{ uid: "u1", nombre: "Ana" }, { uid: "u2", nombre: "Bea" }, { uid: "u3", nombre: "Ciro" }, { uid: "u4", nombre: "Dani" }];
const k = conteo(ses[3], jug);
igual([k.si.length, k.no.length, k.cubranme.length, k.sinResponder.map(x => x.nombre)], [1, 1, 1, ["Dani"]], "counts by answer");
igual(minimo(ses[3], jug, 0).estado, null, "no minimum set");
igual(minimo(ses[3], jug, 1).estado, "llega", "minimum reached");
igual(minimo(ses[3], jug, 2).estado, "puede", "still possible with those who haven't answered");
igual(minimo(ses[3], jug, 3).estado, "no_llega", "can't be reached any more → suggest cancelling");

const cerradas = [{ ...ses[3], estado: "jugada" }, { estado: "cancelada", asistencia: { u3: { r: "cubranme", cubrir: ["s3"], limpio: true } } }];
igual(coberturasPendientes(cerradas, "u3").length, 1, "closed session leaves a cover mark to undo");
igual(coberturasPendientes(ses, "u3").length, 0, "nothing to undo while the session is programmed");

igual(fechaSesion("2026-12-12T18:00"), "Sábado 12 dic · 18:00", "long date");
const hoy = new Date(2026, 11, 10);
igual([diasHasta("2026-12-10T20:00", hoy), cuando("2026-12-11T20:00", hoy), cuando("2026-12-13T20:00", hoy), cuando("2026-12-09T20:00", hoy)],
  [0, "Mañana", "En 3 días", "Ayer"], "relative day");

console.log(errores ? `\n${errores} errores` : "sesiones: todo bien");
process.exit(errores ? 1 : 0);
