// Object card (HTML) and the object catalog: name, type, key line, chips that explain themselves when tapped, "para ti" and a "Más" fold
// with the summary and the original SRD text. The data comes from fichaObjeto (js/objetos.js).
import { esc } from "../ui.js?v=202612060441";
import { lineaDe, fichaObjeto as ficha, filtrarObjetos, todosLosObjetos, GRUPOS, SUBFILTROS, ORDENES } from "../objetos.js?v=202612060441";
import { abrirCatalogo } from "./catalogo.js?v=202612060441";
import { calcular, pesoObjeto } from "../reglas.js?v=202612060441";

// Options: `cantidad` (shown as ×n), `lado` (HTML at the right of the title: selection controls, a state),
// `cuerpo` (HTML always visible under the line: charges, container picker), `mas` (extra HTML inside the fold),
// `clave` (to remember which folds are open across redraws), `abierta`, `chipsExtra` ([{t, clase}]), `compacta`.
export function htmlFichaObjeto(f, { cantidad = null, lado = "", cuerpo = "", mas = "", clave = "", abierta = false, chipsExtra = [], compacta = false } = {}) {
  const avisos = f.paraTi.filter(l => l.aviso);
  const chips = [...f.chips, ...chipsExtra];
  const hayMas = f.detalles.length || f.paraTi.length || f.textoOriginal || mas;
  return `<article class="ficha-objeto grupo-${esc(f.grupo)}${f.rareza ? " es-magico" : ""}">
    <div class="ficha-cabeza">
      <div class="ficha-titulo"><strong>${esc(f.nombre)}</strong>${cantidad > 1 ? ` <span class="cantidad">×${cantidad}</span>` : ""}
        <small class="ficha-tipo">${esc(f.tipo)}</small></div>
      ${lado ? `<div class="ficha-lado">${lado}</div>` : ""}
    </div>
    ${f.linea.length ? `<p class="ficha-linea">${esc(lineaDe(f))}</p>` : ""}
    ${f.resumen && !compacta ? `<p class="ficha-resumen">${esc(f.resumen)}</p>` : ""}
    ${chips.length ? `<div class="ficha-chips">${chips.map(c => c.explica
      ? `<button type="button" class="chip-ficha ${esc(c.clase || "")}" data-explica="${esc(c.explica)}" aria-expanded="false">${esc(c.t)}</button>`
      : `<span class="chip-ficha ${esc(c.clase || "")}">${esc(c.t)}</span>`).join("")}</div><p class="ficha-explica" hidden></p>` : ""}
    ${avisos.length ? `<p class="ficha-aviso">${avisos.map(l => `⚠ ${esc(l.texto)}`).join("<br>")}</p>` : ""}
    ${cuerpo}
    ${hayMas && !compacta ? `<details class="ficha-mas" ${clave ? `data-mas="${esc(clave)}"` : ""} ${abierta ? "open" : ""}>
      <summary>${f.paraTi.length ? "Para ti y más" : "Más detalles"}</summary>
      ${f.detalles.map(x => `<p><strong>${esc(x.t)}:</strong> ${esc(x.texto)}</p>`).join("")}
      ${f.paraTi.length ? `<div class="para-ti"><strong>Para ti</strong><ul>${f.paraTi.map(l => `<li class="${l.aviso ? "aviso-texto" : ""}">${esc(l.texto)}</li>`).join("")}</ul></div>` : ""}
      ${mas}
      ${f.textoOriginal ? `<details class="original"><summary>Texto original (SRD, inglés)</summary><p>${esc(f.textoOriginal).replaceAll("\n", "<br>")}</p></details>` : ""}
    </details>` : ""}
  </article>`;
}

// Wires the explaining chips inside `raiz` (tap: show its text under the chips; tap again: hide it), and keeps
// the open folds in `abiertos` (a Set of keys) so a redraw doesn't close them.
export function activarFichas(raiz, abiertos = null) {
  raiz.querySelectorAll(".ficha-objeto [data-explica]").forEach(b => {
    b.onclick = () => {
      const ficha = b.closest(".ficha-objeto");
      const caja = ficha.querySelector(".ficha-explica");
      const activo = b.getAttribute("aria-expanded") === "true";
      ficha.querySelectorAll("[data-explica]").forEach(x => x.setAttribute("aria-expanded", "false"));
      if (activo) { caja.hidden = true; return; }
      b.setAttribute("aria-expanded", "true");
      caja.innerHTML = `<strong>${esc(b.textContent)}:</strong> ${esc(b.dataset.explica)}`;
      caja.hidden = false;
    };
  });
  if (abiertos) raiz.querySelectorAll("details.ficha-mas[data-mas]").forEach(d => {
    if (abiertos.has(d.dataset.mas)) d.open = true;
    d.addEventListener("toggle", () => { if (d.open) abiertos.add(d.dataset.mas); else abiertos.delete(d.dataset.mas); });
  });
}

// ---------- Object catalog ----------

const idPropio = () => `propio_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// Custom object fields (name, description, weight, consumable, quantity) for the catalog's "+ Añadir uno propio".
export const camposPropio = (conConsumible = true) => `
  <label>Nombre <input name="nombre" maxlength="60" required placeholder="Ej. Amuleto de la luna"></label>
  <label>Descripción (opcional) <input name="descripcion" maxlength="300" placeholder="Qué es o qué hace"></label>
  <div class="formulario en-linea">
    <label>Peso (lb) <input name="peso" type="number" min="0" step="0.1" value="0" class="cantidad-corta"></label>
    <label>Cantidad <input name="cantidad" type="number" min="1" value="1" class="cantidad-corta"></label>
  </div>
  ${conConsumible ? `<label class="opcion"><input type="checkbox" name="consumible"> Consumible (se gasta al usarlo)</label>` : ""}`;
export function leerPropio(form) {
  const d = new FormData(form);
  const nombre = String(d.get("nombre") || "").trim();
  if (!nombre) return "Escribe el nombre del objeto";
  const id = idPropio();
  const descripcion = String(d.get("descripcion") || "").trim();
  const peso = Math.max(0, Number(d.get("peso")) || 0);
  return { clave: id, id, nombre, ...(descripcion ? { descripcion } : {}), peso, ...(d.get("consumible") ? { consumible: true } : {}),
    cantidadInicial: Math.max(1, Math.floor(Number(d.get("cantidad")) || 1)), detalle: "Objeto propio" };
}

// An object as it goes out of the basket ({id, nombre, cantidad, descripcion?, consumible?, peso?}).
export const objetoDeCesta = (srd, { el, cantidad }) => ({
  id: el.id, nombre: srd.objetos[el.id]?.nombre || el.nombre || el.id, cantidad,
  ...(el.descripcion ? { descripcion: el.descripcion } : {}), ...(el.consumible !== undefined ? { consumible: el.consumible } : {}),
  ...(el.base ? { base: el.base } : {}), peso: pesoObjeto(srd, el)
});

// Opens the object catalog. `fuente`: objects that exist somewhere (convoy, an inventory: [{id, cantidad, …}], the
// quantity is the most you can pick); without it, the whole SRD equipment. `para()` → {clave, hoja, reglas} | null:
// the character the cards measure "para ti" against (may change while open, e.g. the reward's "Para").
// Other options go to abrirCatalogo (titulo, uno, cabecera, revisar, alConfirmar, unidad).
export function abrirCatalogoObjetos(srd, { fuente = null, para = () => null, propio = false, propioConsumible = true, ...resto }) {
  const elementos = fuente
    ? fuente.filter(o => o.cantidad > 0).map(o => ({ ...o, clave: o.clave || o.id, nombre: srd.objetos[o.id]?.nombre || o.nombre || o.id, max: o.cantidad,
        detalle: srd.objetos[o.id] ? lineaDe(ficha(srd, o)) : "Objeto propio" }))
    : todosLosObjetos(srd).map(o => ({ ...o, clave: o.id, nombre: srd.objetos[o.id].nombre, detalle: lineaDe(ficha(srd, o)) }));
  const cache = new Map();
  const r = new Map();
  const fichaDe = (el) => {
    const p = para();
    const k = `${p?.clave || ""}|${el.clave}`;
    if (!cache.has(k)) {
      if (p && !r.has(p.clave)) r.set(p.clave, calcular(srd, p.hoja, p.reglas || { carga: "srd" }));
      cache.set(k, ficha(srd, el, p ? { hoja: p.hoja, r: r.get(p.clave), reglas: p.reglas } : {}));
    }
    return cache.get(k);
  };
  const grupos = fuente ? GRUPOS.filter(([g]) => elementos.some(e => srd.objetos[e.id] && (srd.equipo[g] || []).some(x => x.id === e.id))) : GRUPOS;
  return abrirCatalogo({
    elementos, unidad: ["objeto", "objetos"], buscar: "Buscar: espada, cuerda, poción…",
    grupos: grupos.length > 1 ? grupos : [], subfiltros: (g) => SUBFILTROS[g] || [], ordenes: ORDENES,
    filtrar: (lista, f) => filtrarObjetos(srd, lista, f),
    max: (el) => el.max ?? 99,
    valor: (el) => srd.objetos[el.id]?.precio ?? 0,
    tarjeta: (el, lado) => htmlFichaObjeto(fichaDe(el), { lado, clave: `cat:${el.clave}` }),
    alDibujar: (caja) => activarFichas(caja),
    ...(propio ? { propio: { html: camposPropio(propioConsumible), leer: leerPropio } } : {}),
    ...resto
  });
}
