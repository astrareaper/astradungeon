// Pills (and an optional search box) that filter a long list in place, without redrawing it: the inventory by kind,
// the spells by level. Items carry `data-filtrable="<grupo>"`, `data-cats="a b c"` and `data-texto` (normalised);
// sections that become empty hide (`data-seccion-filtrable="<grupo>"`). The choice survives redraws through `estado`.
import { esc } from "../ui.js?v=202612100132";

export const normalizar = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// opciones: [[valor, texto, cuantos]] (the first is usually ["", "Todo", n]); buscar: placeholder or "" for none.
// `escuelas`: [[cat, nombre, n]] adds a second filter (a select) that must also match — the spell school (A7).
export function htmlFiltros(grupo, opciones, { buscar = "", etiqueta = "Filtrar", escuelas = null } = {}) {
  if (opciones.length < 3 && !buscar) return "";
  return `<div class="filtros-lista" data-filtros="${esc(grupo)}">
    ${opciones.length > 2 ? `<div class="filtros pastillas" role="group" aria-label="${esc(etiqueta)}">${opciones.map(([v, t, n], i) => `<button type="button" class="filtro ${i === 0 ? "activo" : ""}"
      data-filtro="${esc(v)}" aria-pressed="${i === 0}">${esc(t)}${n != null ? ` <small>${n}</small>` : ""}</button>`).join("")}</div>` : ""}
    ${escuelas && escuelas.length > 1 ? `<label class="filtro-escuela">Escuela <select data-filtro2><option value="">Todas</option>${escuelas.map(([v, t, n]) =>
      `<option value="${esc(v)}" class="${esc(v)}">${esc(t)} (${n})</option>`).join("")}</select></label>` : ""}
    ${buscar ? `<input type="search" class="buscar-opciones" data-buscar placeholder="${esc(buscar)}" aria-label="Buscar">` : ""}
  </div>`;
}

export const atributosFiltro = (grupo, cats, texto) => `data-filtrable="${esc(grupo)}" data-cats="${esc(cats.join(" "))}" data-texto="${esc(normalizar(texto))}"`;

// estado: an object kept by the caller across redraws ({ [grupo]: { v, q } }).
export function activarFiltros(raiz, estado = {}) {
  raiz.querySelectorAll("[data-filtros]").forEach(caja => {
    const grupo = caja.dataset.filtros;
    const e = estado[grupo] || (estado[grupo] = { v: "", q: "", v2: "" });
    const aplicar = () => {
      caja.querySelectorAll("[data-filtro]").forEach(b => { const on = b.dataset.filtro === e.v; b.classList.toggle("activo", on); b.setAttribute("aria-pressed", on); });
      const palabras = normalizar(e.q).trim().split(/\s+/).filter(Boolean);
      raiz.querySelectorAll(`[data-filtrable="${grupo}"]`).forEach(x => {
        const cats = x.dataset.cats.split(" ");
        x.hidden = (e.v && !cats.includes(e.v)) || (e.v2 && !cats.includes(e.v2)) || !palabras.every(p => x.dataset.texto.includes(p));
      });
      raiz.querySelectorAll(`[data-seccion-filtrable="${grupo}"]`).forEach(s => {
        s.hidden = !s.querySelector(`[data-filtrable="${grupo}"]:not([hidden])`);
      });
    };
    // a pill that no longer exists (its last item went away) falls back to "Todo"
    if (e.v && !caja.querySelector(`[data-filtro="${CSS.escape(e.v)}"]`)) e.v = "";
    caja.querySelectorAll("[data-filtro]").forEach(b => { b.onclick = () => { e.v = b.dataset.filtro; aplicar(); }; });
    const sel = caja.querySelector("[data-filtro2]");
    if (sel) { if (e.v2 && !sel.querySelector(`option[value="${CSS.escape(e.v2)}"]`)) e.v2 = ""; sel.value = e.v2 || ""; sel.onchange = () => { e.v2 = sel.value; aplicar(); }; }
    const campo = caja.querySelector("[data-buscar]");
    if (campo) { campo.value = e.q; campo.oninput = () => { e.q = campo.value; aplicar(); }; }
    aplicar();
  });
}
