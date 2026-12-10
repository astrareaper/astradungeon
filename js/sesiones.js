// Sessions and attendance (phase B), pure logic. A session lives in campaigns/{cid}/sesiones/{id}:
// { numero, fecha: "YYYY-MM-DDTHH:MM" (local time as typed by the DM), lugar, nota, estado: programada | jugada | cancelada,
//   asistencia: { uid: { r: si | no | cubranme, nombre, en, cubrir?: [sheetId], previa?: {sheetId: disponibilidad}, limpio? } },
//   resumen?, motivo? (why it was cancelled) }.
// Players answer for themselves (one answer per person, not per character). "Que me cubran" also marks their characters as
// available for a loan ("cubranme") until the session is closed; then their own app puts the previous value back.
// Rules suggest, never block: a missing minimum only suggests cancelling, the DM decides.

export const RESPUESTAS = [["si", "Asisto"], ["no", "No asisto"], ["cubranme", "Que me cubran"]];
export const ESTADOS = { programada: "Programada", jugada: "Jugada", cancelada: "Cancelada" };

// The next session: the programmed one with the earliest date (there is normally only one).
export function proxima(sesiones = []) {
  return sesiones.filter(s => s.estado === "programada").sort((a, b) => (a.fecha || "").localeCompare(b.fecha || ""))[0] || null;
}

// Newest first, for the list.
export const ordenadas = (sesiones = []) => [...sesiones].sort((a, b) => (b.fecha || "").localeCompare(a.fecha || "") || (b.numero || 0) - (a.numero || 0));

// The number for a new session: one after the last played session (or the last summary the DM wrote by hand).
// Cancelled sessions don't use up a number.
export function siguienteNumero(sesiones = [], ultimaVez = null) {
  const jugadas = sesiones.filter(s => s.estado !== "cancelada").map(s => Number(s.numero) || 0);
  return Math.max(0, Number(ultimaVez?.sesion) || 0, ...jugadas) + 1;
}

// Who answered what. `jugadores` = [{uid, nombre}] (the campaign members; the DM doesn't answer).
export function conteo(s, jugadores = []) {
  const res = { si: [], no: [], cubranme: [], sinResponder: [] };
  const a = s?.asistencia || {};
  for (const j of jugadores) {
    const r = a[j.uid]?.r;
    (res[r] || res.sinResponder).push({ uid: j.uid, nombre: j.nombre || a[j.uid]?.nombre || "Jugador" });
  }
  return res;
}

// Against the table's minimum: "llega" (enough said yes), "puede" (still possible with those who haven't answered),
// "no_llega" (not even if everyone left answers yes) or null when no minimum is set.
export function minimo(s, jugadores, min) {
  const n = Number(min) || 0;
  const k = conteo(s, jugadores);
  const van = k.si.length, posibles = van + k.sinResponder.length;
  return { estado: !n ? null : van >= n ? "llega" : posibles >= n ? "puede" : "no_llega", van, posibles, minimo: n };
}

// Sessions already closed where I asked to be covered and my characters still carry that mark.
export function coberturasPendientes(sesiones = [], uid) {
  return sesiones.filter(s => s.estado !== "programada" && s.asistencia?.[uid]?.r === "cubranme"
    && (s.asistencia[uid].cubrir || []).length && !s.asistencia[uid].limpio);
}

// "sábado 12 dic · 18:00" from the stored local date-time.
export function fechaSesion(iso) {
  if (!iso) return "";
  const [d, h] = iso.split("T");
  const [y, m, dd] = d.split("-").map(Number);
  const f = new Date(y, m - 1, dd);
  if (isNaN(f)) return iso;
  const dia = f.toLocaleDateString("es-MX", { weekday: "long", day: "numeric", month: "short" }).replace(",", "").replace(" de ", " ");
  const texto = dia.charAt(0).toUpperCase() + dia.slice(1);
  return h ? `${texto} · ${h.slice(0, 5)}` : texto;
}

// Days from today (local) to the session: 0 = today, 1 = tomorrow, negative = past.
export function diasHasta(iso, hoy = new Date()) {
  if (!iso) return null;
  const [y, m, d] = iso.split("T")[0].split("-").map(Number);
  const a = Date.UTC(y, m - 1, d), b = Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  return Math.round((a - b) / 86400000);
}

export function cuando(iso, hoy = new Date()) {
  const n = diasHasta(iso, hoy);
  if (n === null) return "";
  if (n === 0) return "Hoy";
  if (n === 1) return "Mañana";
  if (n > 1 && n < 7) return `En ${n} días`;
  if (n < 0) return n === -1 ? "Ayer" : `Hace ${-n} días`;
  return "";
}
