// Navigation shell (block A2, design session 1): every screen below a home shows a header row with
// ‹ (one level up, a real 44 px button), a tappable breadcrumb and, where it makes sense, ⇄ to jump sideways
// (another campaign or character) keeping the current tab. The browser's back button keeps working (hash routing).
import { esc } from "../ui.js?v=202612092040";
import { misCampanasDM, misCampanasJugador } from "../datos.js?v=202612092040";
import { misPersonajes } from "../personajes.js?v=202612092040";
import { htmlBarra } from "./campana.js?v=202612092040";

export const NOMBRE_SECCION = {
  hoja: "Hoja", cronica: "Crónica", grupo: "Grupo", convoy: "Convoy", comercio: "Comercio", combate: "Combate", avisos: "Avisos", ajustes: "Ajustes"
};

const FLECHA = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 L8 12 L15 19"/></svg>`;

// `atras`: { href, texto } (texto names where it goes: "Volver a Campañas"); `ruta`: [{ texto, href? }] — the last one is
// where you are; `extra`: html for the right side (⚙, later the bell).
export function htmlNav({ atras, ruta = [], extra = "" }) {
  const tramos = ruta.map((t, i) => i < ruta.length - 1 && t.href
    ? `<a href="${esc(t.href)}">${esc(t.texto)}</a><span class="ruta-sep" aria-hidden="true">›</span>`
    : i < ruta.length - 1 ? `<span>${esc(t.texto)}</span><span class="ruta-sep" aria-hidden="true">›</span>`
      : `<span aria-current="page">${esc(t.texto)}</span>`).join("");
  return `<div class="nav-cabecera">
    ${atras ? `<a class="boton-atras" href="${esc(atras.href)}" aria-label="Volver a ${esc(atras.texto)}" title="Volver a ${esc(atras.texto)}">${FLECHA}</a>` : ""}
    <nav class="ruta" aria-label="Estás en">${tramos}</nav>
    ${extra}
  </div>`;
}

// ⇄ menu: `opciones` [{ texto, detalle?, href, actual? }]. Nothing when there is nowhere else to go.
export function htmlCambiar(opciones, titulo = "Cambiar") {
  if (!opciones || opciones.length < 2) return "";
  return `<details class="cambiar-lista">
    <summary aria-label="${esc(titulo)}"><span aria-hidden="true">⇄</span> Cambiar</summary>
    <div class="cambiar-menu" role="list">${opciones.map(o => `
      <a role="listitem" href="${esc(o.href)}" class="${o.actual ? "actual" : ""}" ${o.actual ? 'aria-current="true"' : ""}>
        <span>${esc(o.texto)}</span>${o.detalle ? `<small>${esc(o.detalle)}</small>` : ""}</a>`).join("")}</div>
  </details>`;
}

// Close an open ⇄ menu when tapping anywhere else.
document.addEventListener("click", (ev) => {
  document.querySelectorAll("details.cambiar-lista[open]").forEach(d => { if (!d.contains(ev.target)) d.open = false; });
});

// Lists for ⇄, kept for two minutes: live updates redraw screens often and these lists rarely change.
const cache = new Map();
async function guardado(clave, leer) {
  const x = cache.get(clave);
  if (x && Date.now() - x.t < 120000) return x.v;
  const v = await leer();
  cache.set(clave, { v, t: Date.now() });
  return v;
}
export const olvidarListas = () => cache.clear();

// The DM's campaigns, each link keeping the tab (`seccion`: grupo, convoy…).
export async function cambiarCampanaDM(actual, seccion = "grupo") {
  try {
    const lista = await guardado("dm", misCampanasDM);
    const sufijo = !seccion || seccion === "cronica" ? "" : `/${seccion}`;
    return htmlCambiar(lista.map(c => ({ texto: c.name, href: `#/dm/c/${c.id}${sufijo}`, actual: c.id === actual })), "Cambiar de campaña");
  } catch (e) { console.warn(e); return ""; }
}

// The player's campaigns: `#/jugador/c/{cid}/ir/{seccion}` opens the character last played there (see irACampanaJugador).
export async function cambiarCampanaJugador(actual, seccion = "hoja") {
  try {
    const lista = await guardado("jugador", misCampanasJugador);
    return htmlCambiar(lista.map(c => ({ texto: c.name, href: `#/jugador/c/${c.id}/ir/${seccion || "hoja"}`, actual: c.id === actual })), "Cambiar de campaña");
  } catch (e) { console.warn(e); return ""; }
}

// My own characters (personal pages), for the player or the DM.
export async function cambiarPersonaje(actual, perfil = "player") {
  try {
    const lista = await guardado(`pj-${perfil}`, () => misPersonajes(perfil));
    const base = perfil === "dm" ? "#/dm/p/" : "#/jugador/p/";
    return htmlCambiar(lista.map(p => ({
      texto: p.name || p.sheet?.historia?.nombre || "Sin nombre",
      detalle: `Nv ${p.sheet?.identidad?.nivel || 1}`,
      href: base + p.id, actual: p.id === actual
    })), "Cambiar de personaje");
  } catch (e) { console.warn(e); return ""; }
}

// ---------- Sections (A3): Inicio · Personajes · Campañas · Biblioteca, for the player and the DM ----------
export const baseDe = (perfil) => perfil === "dm" ? "#/dm" : "#/jugador";
export function rutasSecciones(perfil) {
  const b = baseDe(perfil);
  return { inicio: b, personajes: `${b}/personajes`, campanas: `${b}/campanas`, biblioteca: `${b}/biblioteca` };
}
// The bottom bar of the homes and section pages (inside a campaign the bar holds the play tabs instead).
export function htmlBarraSecciones(perfil, activa, cuentas = {}) {
  const r = rutasSecciones(perfil);
  return htmlBarra([
    { id: "inicio", texto: "Inicio", icono: "campana", href: r.inicio },
    { id: "personajes", texto: "Personajes", icono: "personajes", href: r.personajes, cuenta: cuentas.personajes },
    { id: "campanas", texto: "Campañas", icono: "bandera", href: r.campanas, cuenta: cuentas.campanas },
    { id: "biblioteca", texto: "Biblioteca", icono: "biblioteca", href: r.biblioteca }
  ], activa, "Secciones");
}

// "Continuar donde lo dejaste": the last inner screen visited, per profile (this device only).
const CLAVE_VISITA = "astra:ultimaVisita";
export function recordarVisita(perfil, href, texto, detalle = "") {
  try {
    const todo = JSON.parse(localStorage.getItem(CLAVE_VISITA) || "{}");
    todo[perfil] = { href, texto, detalle, t: Date.now() };
    localStorage.setItem(CLAVE_VISITA, JSON.stringify(todo));
  } catch { /* private mode */ }
}
export function ultimaVisita(perfil) {
  try { return JSON.parse(localStorage.getItem(CLAVE_VISITA) || "{}")[perfil] || null; } catch { return null; }
}
