// "Hoja | Gestión" switch: the sheet with its tabs on one side, the tools that act on the whole character (DM controls,
// campaigns, copy/export/delete) on the other, so they don't sit under every tab of the sheet.
import { esc } from "../ui.js?v=202612092028";

// key (sheet or character id) → { seg, ruta }: the choice survives redraws of the same screen (a save, a live update),
// but coming back to the character from elsewhere opens the sheet again
const elegidos = new Map();

let ultimaRuta = "";
// forget the last route as soon as the user goes somewhere else
if (typeof window !== "undefined") window.addEventListener("hashchange", () => { ultimaRuta = ""; });

export const htmlSegmentos = (opciones) => `<div class="segmentos" role="tablist" aria-label="Vista">
  ${opciones.map(([k, t]) => `<button type="button" role="tab" class="segmento" data-segmento-boton="${esc(k)}">${t}</button>`).join("")}</div>`;

export function activarSegmentos(vista, clave, porDefecto) {
  const poner = (seg) => {
    elegidos.set(clave, { seg, ruta: location.hash.split("#").slice(0, 2).join("#") });
    vista.querySelectorAll("[data-segmento]").forEach(x => { x.hidden = x.dataset.segmento !== seg; });
    vista.querySelectorAll("[data-segmento-boton]").forEach(b => { const on = b.dataset.segmentoBoton === seg; b.classList.toggle("activo", on); b.setAttribute("aria-selected", on); });
  };
  vista.querySelectorAll("[data-segmento-boton]").forEach(b => { b.onclick = () => poner(b.dataset.segmentoBoton); });
  const antes = elegidos.get(clave);
  const misma = antes && antes.ruta === location.hash.split("#").slice(0, 2).join("#") && ultimaRuta === antes.ruta;
  const existe = (seg) => seg && vista.querySelector(`[data-segmento-boton="${seg}"]`);
  const primero = vista.querySelector("[data-segmento-boton]")?.dataset.segmentoBoton;
  const elegido = porDefecto || (misma ? antes.seg : null);
  poner(existe(elegido) ? elegido : existe("hoja") ? "hoja" : primero);
  ultimaRuta = location.hash.split("#").slice(0, 2).join("#");
  return poner;
}
