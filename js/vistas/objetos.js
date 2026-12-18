// Object card (HTML) and the object catalog: name, type, key line, chips that explain themselves when tapped, "para ti" and a "Más" fold
// with the summary and the original SRD text. The data comes from fichaObjeto (js/objetos.js).
import { esc } from "../ui.js?v=202612172250";
import { lineaDe, fichaObjeto as ficha, filtrarObjetos, todosLosObjetos, GRUPOS, SUBFILTROS, ORDENES } from "../objetos.js?v=202612172250";
import { abrirCatalogo } from "./catalogo.js?v=202612172250";
import { TIPOS_PROPIO, DADOS, TIPOS_DANO, RAREZAS, RANURAS_ACCESORIO, PROPIEDADES_ARMA, EFECTOS_PROPIO, MUNICIONES, GRUPOS_HERRAMIENTA, FOCOS, construirDef } from "../objetosPropios.js?v=202612172250";
import { calcular, pesoObjeto } from "../reglas.js?v=202612172250";

// Options: `cantidad` (shown as ×n), `lado` (HTML at the right of the title: selection controls, a state),
// `cuerpo` (HTML always visible under the line: charges, container picker), `mas` (extra HTML inside the fold),
// `clave` (to remember which folds are open across redraws), `abierta`, `chipsExtra` ([{t, clase}]), `compacta`.
export function htmlFichaObjeto(f, { cantidad = null, lado = "", cuerpo = "", mas = "", clave = "", abierta = false, chipsExtra = [], compacta = false } = {}) {
  const avisos = f.paraTi.filter(l => l.aviso);
  const chips = [...f.chips, ...chipsExtra];
  const hayMas = f.detalles.length || f.paraTi.length || f.textoOriginal || mas;
  return `<article class="ficha-objeto grupo-${esc(f.grupo)}${f.rareza ? " es-magico" : ""}">
    <div class="ficha-cabeza">
      <div class="ficha-titulo"><span class="ficha-nombre"><strong>${esc(f.nombre)}</strong>${cantidad > 1 ? ` <span class="cantidad">×${cantidad}</span>` : ""}</span>
        <small class="ficha-tipo">${esc(f.tipo)}</small></div>
      ${lado ? `<div class="ficha-lado">${lado}</div>` : ""}
    </div>
    ${f.linea.length ? `<p class="ficha-linea">${esc(lineaDe(f))}</p>` : ""}
    ${f.resumen && !compacta ? `<p class="ficha-resumen">${esc(f.resumen)}</p>` : ""}
    ${chips.length ? `<div class="ficha-chips">${chips.map(c => c.explica
      ? `<button type="button" class="chip-ficha ${esc(c.clase || "")}" data-explica="${esc(c.explica)}" aria-expanded="false">${esc(c.t)}</button>`
      : `<span class="chip-ficha ${esc(c.clase || "")}">${esc(c.t)}</span>`).join("")}</div><p class="ficha-explica" hidden></p>` : ""}
    ${f.texto ? `<details class="leer-nota"><summary class="btn btn-chico">Leer</summary><blockquote>${esc(f.texto).replaceAll("\n", "<br>")}</blockquote></details>` : ""}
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

// Custom object creator (catalog's "+ Crear objeto propio"): a type, then the fields that type needs, a magic part
// (rarity, bonus, attunement, effects the sheet calculates, charges), price/weight/quantity, and a live preview card
// with the checks (errors stop it, warnings don't). The definition is built by construirDef (js/objetosPropios.js).
const opcionesDe = (lista, elegido = "") => lista.map(([v, t]) => `<option value="${esc(v)}" ${v === elegido ? "selected" : ""}>${esc(t)}</option>`).join("");
const MAX_EFECTOS = 4;
export const camposPropio = (srd, conConsumible = true, { dm = false } = {}) => `
  <label>Tipo <select name="tipo" data-propio-tipo>${opcionesDe(TIPOS_PROPIO.filter(([v]) => conConsumible || v !== "consumible"))}</select></label>
  <label>Nombre <input name="nombre" maxlength="60" required placeholder="Ej. Espada de la marea"></label>
  <label>Descripción pública <textarea name="descripcion" rows="2" maxlength="600" placeholder="Lo que ve quien lo lleva. Lo que la hoja no calcula (cambiar el clima, hablar con peces…) lo resuelve el DM en la mesa."></textarea></label>
  ${dm ? `<fieldset class="propio-seccion propio-dm"><legend>Solo para ti (DM)</legend>
    <label>Nota privada <textarea name="notaDm" rows="2" maxlength="600" placeholder="Qué hace en la historia, qué tienes que hacer con él…"></textarea></label>
    <label class="opcion"><input type="checkbox" name="clave"> Es un objeto clave de la historia</label>
    <label class="opcion"><input type="checkbox" name="oculto"> Que no se note: el jugador lo ve como un objeto normal</label>
    <small class="nota">La nota y la marca oculta se guardan aparte, donde solo tú las lees. Aparecen en ⚙ → Objetos clave.</small>
  </fieldset>` : ""}

  <fieldset class="propio-seccion" data-para="provisiones"><legend>Provisiones</legend>
    <label>Puntos de descanso <input name="puntos" type="number" min="1" max="100" value="5">
      <small>100 = descanso largo de todo el grupo; 25 = descanso corto. Una manzana vale 3; un pescado grande, 15.</small></label>
  </fieldset>
  <fieldset class="propio-seccion" data-para="municion"><legend>Munición</legend>
    <label>Para <select name="municionTipo">${opcionesDe(MUNICIONES)}</select></label>
  </fieldset>
  <fieldset class="propio-seccion" data-para="herramienta"><legend>Herramienta</legend>
    <label>Tipo <select name="grupoHerramienta">${opcionesDe(GRUPOS_HERRAMIENTA)}</select></label>
  </fieldset>
  <fieldset class="propio-seccion" data-para="foco"><legend>Foco</legend>
    <label>Tipo <select name="foco">${opcionesDe(FOCOS)}</select></label>
  </fieldset>
  <fieldset class="propio-seccion" data-para="pergamino"><legend>Pergamino</legend>
    <label>Conjuro <select name="conjuro"><option value="">Elige…</option>${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<optgroup label="${n === 0 ? "Trucos" : `Nivel ${n}`}">${Object.values(srd.conjuros).filter(c => c.nivel === n).sort((a, b) => a.nombre.localeCompare(b.nombre, "es")).map(c => `<option value="${c.id}">${esc(c.nombre)}</option>`).join("")}</optgroup>`).join("")}</select></label>
  </fieldset>
  <fieldset class="propio-seccion" data-para="nota"><legend>Nota</legend>
    <label>Lo que dice (se lee con el botón «Leer») <textarea name="texto" rows="4" maxlength="4000" placeholder="El tesoro de mi tripulación se encuentra enterrado junto a la mina…"></textarea></label>
    <small class="nota">La descripción es lo que se ve por fuera («una nota vieja hallada en un barco»).</small>
  </fieldset>
  <fieldset class="propio-seccion" data-para="contenedor"><legend>Contenedor mágico</legend>
    <label>Guarda sin pesar (lb) <input name="capacidad" type="number" min="1" value="100"></label>
  </fieldset>

  <fieldset class="propio-seccion" data-para="arma"><legend>Arma</legend>
    <div class="formulario en-linea">
      <label>Tipo <select name="categoriaArma">${opcionesDe([["sencilla", "Sencilla"], ["marcial", "Marcial"]])}</select></label>
      <label>Ataque <select name="alcanceArma">${opcionesDe([["cuerpo a cuerpo", "Cuerpo a cuerpo"], ["a distancia", "A distancia"]])}</select></label>
    </div>
    <div class="formulario en-linea">
      <label>Daño <select name="dano">${opcionesDe(DADOS.map(d => [d, d]), "1d6")}</select></label>
      <label>Tipo de daño <select name="tipoDano">${opcionesDe(TIPOS_DANO.map(d => [d, d]), "cortante")}</select></label>
    </div>
    <div class="casillas-propiedades" role="group" aria-label="Propiedades">${PROPIEDADES_ARMA.map(([v, t]) => `<label class="chip-casilla"><input type="checkbox" name="propiedades" value="${esc(v)}"> ${esc(t)}</label>`).join("")}</div>
    <div class="formulario en-linea" data-si-propiedad="versátil" hidden><label>Daño a dos manos <select name="danoVersatil">${opcionesDe(DADOS.map(d => [d, d]), "1d10")}</select></label></div>
    <div class="formulario en-linea" data-si-propiedad="rango" hidden>
      <label>Alcance normal (pies) <input name="rangoNormal" type="number" min="5" step="5" value="20"></label>
      <label>Alcance máximo (pies) <input name="rangoMax" type="number" min="5" step="5" value="60"></label>
    </div>
    <label data-si-propiedad="munición" hidden>Munición <select name="municion">${opcionesDe([["flecha", "Flechas"], ["virote", "Virotes"], ["bala", "Balas"], ["aguja", "Agujas"]])}</select></label>
    <label>Maestría (opcional) <select name="maestria"><option value="">Ninguna</option>${Object.keys(srd.equipo.maestrias || {}).map(m => `<option value="${esc(m)}">${esc(m)}</option>`).join("")}</select></label>
  </fieldset>

  <fieldset class="propio-seccion" data-para="armadura"><legend>Armadura</legend>
    <div class="formulario en-linea">
      <label>Tipo <select name="categoriaArmadura">${opcionesDe([["ligera", "Ligera (CA + DES)"], ["media", "Media (CA + DES, máx. 2)"], ["pesada", "Pesada (sin DES)"]])}</select></label>
      <label>CA base <input name="caBase" type="number" min="10" max="25" value="11"></label>
    </div>
    <div class="formulario en-linea">
      <label>Fuerza mínima <input name="fuerzaMinima" type="number" min="0" max="20" value="0"></label>
      <label class="opcion"><input type="checkbox" name="desventajaSigilo"> Desventaja en Sigilo</label>
    </div>
  </fieldset>

  <fieldset class="propio-seccion" data-para="escudo"><legend>Escudo</legend>
    <label>Bono a la CA <input name="bonoCa" type="number" min="1" max="5" value="2"></label>
  </fieldset>

  <fieldset class="propio-seccion" data-para="accesorio"><legend>Dónde se lleva</legend>
    <label>Ranura <select name="ranura">${opcionesDe(RANURAS_ACCESORIO)}</select></label>
  </fieldset>

  <details class="propio-seccion propio-magia" data-magia>
    <summary>Magia (rareza, bono, sintonización, efectos, cargas)</summary>
    <div class="formulario en-linea">
      <label>Rareza <select name="rareza">${opcionesDe(RAREZAS)}</select></label>
      <label data-solo="arma armadura escudo">Bono mágico <select name="bono">${opcionesDe([["0", "Ninguno"], ["1", "+1"], ["2", "+2"], ["3", "+3"]])}</select></label>
    </div>
    <div class="formulario en-linea">
      <label class="opcion"><input type="checkbox" name="sintonizacion"> Requiere sintonización</label>
      <label>¿Quién puede? (opcional) <input name="sintonizacionPor" maxlength="60" placeholder="Ej. un lanzador de conjuros"></label>
    </div>
    <p class="nota">Efectos que la hoja calcula sola mientras está equipado${""} (y sintonizado si lo pide):</p>
    ${Array.from({ length: MAX_EFECTOS }, (_, i) => `<div class="fila-efecto" data-efecto="${i}">
      <select name="efecto_tipo_${i}" aria-label="Efecto ${i + 1}"><option value="">—</option>${EFECTOS_PROPIO.map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join("")}</select>
      <input name="efecto_valor_${i}" type="number" class="cantidad-corta" aria-label="Valor" placeholder="N">
      <select name="efecto_car_${i}" aria-label="Característica" hidden>${["fue", "des", "con", "int", "sab", "car"].map(k => `<option value="${k}">${k.toUpperCase()}</option>`).join("")}</select>
      <select name="efecto_dano_${i}" aria-label="Tipo de daño" hidden>${TIPOS_DANO.map(d => `<option value="${d}">${d}</option>`).join("")}</select>
    </div>`).join("")}
    <div class="formulario en-linea">
      <label>Cargas (0 = sin cargas) <input name="cargas" type="number" min="0" max="50" value="0"></label>
      <label>Recupera al amanecer <input name="recupera" maxlength="12" placeholder="todas o 1d6+1"></label>
    </div>
    <label class="opcion"><input type="checkbox" name="agota"> Se gasta al usar la última carga</label>
  </details>

  <div class="formulario en-linea">
    <label>Peso (lb) <input name="peso" type="number" min="0" step="0.1" value="0"></label>
    <label>Precio (PO) <input name="precio" type="number" min="0" step="1" placeholder="Sugerido por rareza"></label>
    <label>Cantidad <input name="cantidad" type="number" min="1" max="99" value="1"></label>
  </div>
  ${conConsumible ? `<label class="opcion" data-solo="equipo"><input type="checkbox" name="consumible"> Se gasta al usarlo (consumible)</label>` : ""}
  <div class="propio-vista" aria-live="polite"></div>`;

// FormData → the plain object construirDef expects.
export function datosPropio(form) {
  const f = new FormData(form);
  const d = Object.fromEntries([...f.entries()].filter(([k]) => !k.startsWith("efecto_") && k !== "propiedades"));
  d.propiedades = f.getAll("propiedades");
  d.efectos = Array.from({ length: MAX_EFECTOS }, (_, i) => ({ tipo: f.get(`efecto_tipo_${i}`), valor: f.get(`efecto_valor_${i}`), car: f.get(`efecto_car_${i}`), dano: f.get(`efecto_dano_${i}`) })).filter(e => e.tipo);
  return d;
}
// Fills the custom object form with what was typed before (library elements keep it as `entrada`), so they can be edited.
export function rellenarPropio(form, d = {}) {
  for (const [k, v] of Object.entries(d)) {
    if (k === "propiedades") { form.querySelectorAll("input[name=propiedades]").forEach(x => { x.checked = (v || []).includes(x.value); }); continue; }
    if (k === "efectos") {
      (v || []).forEach((e, i) => {
        for (const [c, val] of [["tipo", e.tipo], ["valor", e.valor], ["car", e.car], ["dano", e.dano]]) {
          const campo = form.elements[`efecto_${c}_${i}`]; if (campo && val != null) campo.value = val;
        }
      });
      continue;
    }
    const campo = form.elements[k];
    if (!campo || campo instanceof RadioNodeList) continue;
    if (campo.type === "checkbox") campo.checked = !!v && v !== "false"; else campo.value = v ?? "";
  }
  if ((d.rareza || (d.efectos || []).length || Number(d.cargas) > 0) && form.querySelector("[data-magia]")) form.querySelector("[data-magia]").open = true;
  form.dispatchEvent(new Event("change"));
}
let vistaPrevia = 0;
// Shows the fields of the chosen type, the extra fields of some properties/effects, and the live preview + checks.
export function activarPropio(srd, form) {
  const actualizar = () => {
    const tipo = form.elements.tipo.value;
    form.querySelectorAll(".propio-seccion[data-para]").forEach(x => { x.hidden = x.dataset.para !== tipo; });
    form.querySelectorAll("[data-solo]").forEach(x => { x.hidden = !x.dataset.solo.split(" ").includes(tipo); });
    if (tipo === "accesorio") form.querySelector("[data-magia]").open = true;
    const props = new Set([...form.querySelectorAll("input[name=propiedades]:checked")].map(x => x.value));
    form.querySelector('[data-si-propiedad="versátil"]').hidden = !props.has("versátil");
    form.querySelector('[data-si-propiedad="rango"]').hidden = !(props.has("arrojadiza") || props.has("munición"));
    form.querySelector('[data-si-propiedad="munición"]').hidden = !props.has("munición");
    form.querySelectorAll("[data-efecto]").forEach(fila => {
      const t = fila.querySelector("select[name^=efecto_tipo]").value;
      const def = EFECTOS_PROPIO.find(x => x[0] === t);
      fila.querySelector("input").hidden = !t || def?.[2] === "dano";
      fila.querySelector("select[name^=efecto_car]").hidden = def?.[2] !== "car";
      fila.querySelector("select[name^=efecto_dano]").hidden = def?.[2] !== "dano";
    });
    // preview: the card exactly as the inventory will show it, plus errors and warnings
    const { def, errores, avisos } = construirDef(datosPropio(form));
    const caja = form.querySelector(".propio-vista");
    let tarjeta = "";
    if (def) {
      const id = `propio_vista${++vistaPrevia}`;
      tarjeta = htmlFichaObjeto(ficha(srd, { id, def }), { compacta: true });
      delete srd.objetos[id]; delete srd.objetos[`${id}__base`];
    }
    const nombreVacio = !form.elements.nombre.value.trim();
    caja.innerHTML = `${tarjeta ? `<p class="nota">Así se verá:</p>${tarjeta}` : ""}
      ${errores.length && !nombreVacio ? `<ul class="propio-errores">${errores.map(e => `<li>${esc(e)}</li>`).join("")}</ul>` : ""}
      ${avisos.length ? `<ul class="propio-avisos">${avisos.map(e => `<li>${esc(e)}</li>`).join("")}</ul>` : ""}`;
  };
  form.addEventListener("input", actualizar);
  form.addEventListener("change", actualizar);
  form.addEventListener("reset", () => setTimeout(actualizar));
  actualizar();
}
export function leerPropio(form) {
  const datos = datosPropio(form);
  const { def, errores } = construirDef(datos);
  if (!def) return errores[0];
  const id = idPropio();
  // DM-only part: the private note and a key object that doesn't show as one travel apart (never in the sheet)
  const privado = datos.notaDm || datos.oculto ? { nota: String(datos.notaDm || "").trim(), clave: !!(datos.clave || datos.tipo === "clave"), oculto: !!datos.oculto } : null;
  if (privado?.oculto) delete def.clave;
  return { clave: id, id, nombre: def.nombre, def, ...(privado ? { privado } : {}), ...(def.resumen ? { descripcion: def.resumen } : {}), peso: def.peso || 0,
    ...(def.consumible ? { consumible: true } : {}), cantidadInicial: Math.max(1, Math.min(99, Math.floor(Number(datos.cantidad)) || 1)), detalle: "Objeto propio" };
}

// An object as it goes out of the basket ({id, nombre, cantidad, descripcion?, consumible?, peso?}).
export const objetoDeCesta = (srd, { el, cantidad }) => ({
  id: el.id, nombre: srd.objetos[el.id]?.nombre || el.nombre || el.id, cantidad,
  ...(el.descripcion ? { descripcion: el.descripcion } : {}), ...(el.consumible !== undefined ? { consumible: el.consumible } : {}),
  ...(el.base ? { base: el.base } : {}), ...(el.def ? { def: el.def } : {}), peso: pesoObjeto(srd, el)
});

// Opens the object catalog. `fuente`: objects that exist somewhere (convoy, an inventory: [{id, cantidad, …}], the
// quantity is the most you can pick); without it, the whole SRD equipment. `para()` → {clave, hoja, reglas} | null:
// the character the cards measure "para ti" against (may change while open, e.g. the reward's "Para").
// Other options go to abrirCatalogo (titulo, uno, cabecera, revisar, alConfirmar, unidad).
// `extras`: custom objects that join the SRD list (the libraries active in the campaign, D2), each {id, nombre, def, …}.
export function abrirCatalogoObjetos(srd, { fuente = null, para = () => null, propio = false, propioConsumible = true, propioDm = false, extras = [], ...resto }) {
  const masObjetos = fuente ? [] : extras.map(o => ({ ...o, clave: o.id, detalle: o.detalle || "De tu biblioteca" }));
  const elementos = fuente
    ? fuente.filter(o => o.cantidad > 0).map(o => ({ ...o, clave: o.clave || o.id, nombre: srd.objetos[o.id]?.nombre || o.nombre || o.id, max: o.cantidad,
        detalle: srd.objetos[o.id] ? lineaDe(ficha(srd, o)) : "Objeto propio" }))
    : [...masObjetos, ...todosLosObjetos(srd).map(o => ({ ...o, clave: o.id, nombre: srd.objetos[o.id].nombre, detalle: lineaDe(ficha(srd, o)) }))];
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
    ...(propio ? { propio: { html: camposPropio(srd, propioConsumible, { dm: propioDm }), leer: leerPropio, activar: (form) => activarPropio(srd, form) } } : {}),
    ...resto
  });
}
