// The one bell of the top bar (block A4): listens to the notices of every campaign of the active profile and keeps the
// badge up to date — a yellow number for "Para ti" (plus unseen app news), a blue dot for unread campaign news.
// Listeners live outside the screens (they survive soltarEscuchas) and restart when the profile changes.
import { db, collection, onSnapshot } from "./firebase.js?v=202612100132";
import { estado } from "./estado.js?v=202612100132";
import { misCampanasDM, misCampanasJugador } from "./datos.js?v=202612100132";
import { paraMi } from "./avisos.js?v=202612100132";
import { recientes, cuentas, novedadesSinVer } from "./clasificarAvisos.js?v=202612100132";

const CLAVE_NOVEDAD = "astra:novedadVista";
let subs = [], perfilActual = null, porCampana = {}, novedades = null;

export async function leerNovedades() {
  if (novedades) return novedades;
  try { novedades = await (await fetch("datos/novedades.json", { cache: "no-cache" })).json(); } catch { novedades = []; }
  return novedades;
}
export function novedadVista() { try { return localStorage.getItem(CLAVE_NOVEDAD); } catch { return null; } }
export function marcarNovedadesVistas(lista) { try { if (lista[0]) localStorage.setItem(CLAVE_NOVEDAD, lista[0].id); } catch { /* private mode */ } pintarCampana(); }

export function totales() {
  const uid = estado.user?.uid;
  const t = { para_ti: 0, campana: 0 };
  if (!uid) return t;
  for (const lista of Object.values(porCampana)) {
    const c = cuentas(recientes(lista).filter(a => paraMi(a, perfilActual === "dm")), uid);
    t.para_ti += c.para_ti; t.campana += c.campana;
  }
  t.para_ti += novedadesSinVer(novedades || [], novedadVista()).length;
  return t;
}

// Updates the bell in the top bar (if it is drawn).
export function pintarCampana() {
  const b = document.querySelector("[data-campana-global]");
  if (!b) return;
  const t = totales();
  const n = b.querySelector(".cuenta-campana"), p = b.querySelector(".punto-campana");
  n.textContent = t.para_ti || ""; n.hidden = !t.para_ti;
  p.hidden = !t.campana || !!t.para_ti;
  b.classList.toggle("con-para-ti", !!t.para_ti);
  b.setAttribute("aria-label", `Notificaciones${t.para_ti ? `: ${t.para_ti} para ti` : ""}${t.campana ? `, ${t.campana} de tus campañas` : ""}`);
}

export function pararCampana() { subs.forEach(u => { try { u(); } catch { /* already stopped */ } }); subs = []; porCampana = {}; perfilActual = null; }

// Starts (or restarts, on a profile change) the listeners. `forzar` reloads the campaign list (joined or left one).
export async function iniciarCampana(perfil, forzar = false) {
  if (perfilActual === perfil && !forzar) { pintarCampana(); return; }
  pararCampana();
  perfilActual = perfil;
  await leerNovedades();
  let lista = [];
  try { lista = perfil === "dm" ? await misCampanasDM() : await misCampanasJugador(); } catch (e) { console.warn(e); }
  if (perfilActual !== perfil) return; // changed meanwhile
  for (const c of lista) {
    subs.push(onSnapshot(collection(db, "campaigns", c.id, "avisos"), (snap) => {
      porCampana[c.id] = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      pintarCampana();
    }, (e) => console.warn(e)));
  }
  pintarCampana();
}
