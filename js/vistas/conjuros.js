// Spell card (a fold with level, school, casting time, range, components, duration, summary, upgrade and the original
// SRD text). Used by the sheet, the builder and the level-up assistant.
import { componenteConsumido } from "../lanzar.js?v=202612092346";
import { esc } from "../ui.js?v=202612092346";
import { claseEscuela } from "../colores.js?v=202612092346";

export function tarjetaConjuro(srd, id, extra = "") {
  const c = srd.conjuros[id];
  if (!c) return "";
  const consume = componenteConsumido(c);
  const esc2 = claseEscuela(c.escuela);
  return `<details class="conjuro ${esc2}">
    <summary><span class="tile-escuela" aria-hidden="true">${esc(String(c.escuela || "?").slice(0, 2))}</span><strong>${esc(c.nombre)}</strong> <small>${c.nivel === 0 ? "Truco" : `Nivel ${c.nivel}`} · <span class="texto-sig">${esc(c.escuela)}</span>${c.concentracion ? " · C" : ""}${c.ritual ? " · R" : ""}</small>${extra}</summary>
    <p class="meta-conjuro">${esc(c.tiempo)} · ${esc(c.alcance)} · ${esc(c.componentes)} · ${esc(c.duracion)}</p>
    ${c.resumen ? `<p>${esc(c.resumen)}</p>` : ""}
    ${c.mejora ? `<p class="mejora-conjuro"><strong>${c.nivel === 0 ? "Mejora de truco" : "A nivel superior"}:</strong> ${esc(c.mejora.texto)}</p>` : ""}
    ${consume ? `<p class="aviso-texto">Consume: ${esc(consume)}.</p>` : ""}
    <details class="original"><summary>Ver texto original (SRD, inglés)</summary><p>${esc(c.textoOriginal).replaceAll("\n", "<br>")}</p></details>
  </details>`;
}

