// Collapsible blocks for long logs (convoy history, a sheet's change history): closed by default, the open/closed
// choice is remembered for the browser session so redraws and live updates don't fold it again.
import { esc } from "../ui.js?v=202612172123";

const CLAVE = "astra:plegable:";
const abierto = (clave) => { try { return sessionStorage.getItem(CLAVE + clave) === "1"; } catch { return false; } };

// `titulo` is plain text; `extra` is HTML shown next to it (a count, an alert badge).
export function htmlPlegable(clave, titulo, cuerpo, { extra = "" } = {}) {
  return `<details class="plegable" data-plegable="${esc(clave)}" ${abierto(clave) ? "open" : ""}>
    <summary><span class="plegable-titulo">${esc(titulo)}</span>${extra}</summary>
    <div class="plegable-cuerpo">${cuerpo}</div></details>`;
}
export function activarPlegables(raiz) {
  raiz.querySelectorAll("details[data-plegable]").forEach(d => {
    d.addEventListener("toggle", () => { try { sessionStorage.setItem(CLAVE + d.dataset.plegable, d.open ? "1" : "0"); } catch {} });
  });
}
