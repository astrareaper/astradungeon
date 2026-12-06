// Catalog with a basket: a full-screen panel (a sheet over the page on wide screens) to browse cards with a search,
// group chips, subfilters and order, pick several things with quantities (− n +), add custom ones, then review and
// confirm. The same panel serves rewards, adding objects to a sheet, trade offers, the convoy and encounter monsters;
// each caller gives the cards, the filtering and what "confirm" does.
import { esc, toast, conCarga } from "../ui.js?v=202612060441";

const POR_PAGINA = 40;

// cfg:
//  titulo, elementos [{clave, …}], tarjeta(el, lado) → HTML of one card (`lado` = the selection controls to place in it),
//  filtrar(elementos, {texto, grupo, sub, orden}) → list, grupos [[id, texto]], subfiltros(grupo) → [[id, etiqueta, [[valor, texto]]]],
//  filtrosFijos [[id, etiqueta, opciones]] (always shown), ordenes [[id, texto]], buscar (placeholder), max(el) (how many there are, default 99), valor(el) (PO, for the basket bar),
//  unidad ["objeto", "objetos"], uno (single pick: "Elegir" goes straight to the review),
//  cabecera {html(), activar(caja, redibujar)} (e.g. "Para:" picker that changes the cards),
//  propio {html, leer(form) → el | "error"} (custom entries), revisar {html(cesta), boton, activar?(caja)},
//  alConfirmar(cesta [{el, cantidad}], datos FormData, form) → Promise (closes unless it returns false), alAbrir(caja), inicial [{el, cantidad}].
export function abrirCatalogo(cfg) {
  const unidad = cfg.unidad || ["objeto", "objetos"];
  const cesta = new Map((cfg.inicial || []).map(x => [x.el.clave, { ...x }]));
  const filtro = { texto: "", grupo: "", sub: {}, orden: cfg.ordenes?.[0]?.[0] || "" };
  let pagina = 1;
  let viendo = "lista"; // or "revisar"
  const max = (el) => cfg.max ? cfg.max(el) : 99;
  const extras = []; // custom entries, so they show in the list too

  const capa = document.createElement("div");
  capa.className = "catalogo-capa";
  capa.innerHTML = `<section class="catalogo" role="dialog" aria-modal="true" aria-label="${esc(cfg.titulo)}">
    <header class="catalogo-cabeza">
      <button type="button" class="btn btn-chico" data-cat="atras" hidden aria-label="Volver al catálogo">‹ Catálogo</button>
      <h2>${esc(cfg.titulo)}</h2>
      <button type="button" class="btn-cerrar" data-cat="cerrar" aria-label="Cerrar">×</button>
    </header>
    <div class="catalogo-cuerpo"></div>
    <footer class="catalogo-cesta"></footer>
  </section>`;
  document.body.appendChild(capa);
  document.body.classList.add("con-catalogo");
  const cuerpo = capa.querySelector(".catalogo-cuerpo");
  const pie = capa.querySelector(".catalogo-cesta");

  const cerrar = () => {
    capa.remove();
    document.body.classList.remove("con-catalogo");
    window.removeEventListener("hashchange", cerrar);
    document.removeEventListener("keydown", tecla);
  };
  const tecla = (ev) => { if (ev.key === "Escape") cerrar(); };
  window.addEventListener("hashchange", cerrar);
  document.addEventListener("keydown", tecla);
  capa.querySelector('[data-cat="cerrar"]').onclick = cerrar;
  capa.querySelector('[data-cat="atras"]').onclick = () => { viendo = "lista"; dibujar(); };
  capa.addEventListener("click", (ev) => { if (ev.target === capa) cerrar(); });

  const total = () => [...cesta.values()].reduce((t, x) => t + x.cantidad, 0);
  const valorTotal = () => cfg.valor ? Math.round([...cesta.values()].reduce((t, x) => t + (cfg.valor(x.el) || 0) * x.cantidad, 0) * 100) / 100 : null;
  const texto = (n) => `${n} ${n === 1 ? unidad[0] : unidad[1]}`;

  const lado = (el) => {
    const x = cesta.get(el.clave);
    const m = max(el);
    const hay = cfg.mostrarHay !== false && m < 99;
    if (cfg.uno) return `<button type="button" class="btn btn-chico btn-primario" data-elegir="${esc(el.clave)}">Elegir</button>`;
    if (!x) return `<button type="button" class="btn btn-chico" data-sumar="${esc(el.clave)}" ${m < 1 ? "disabled" : ""}>Añadir</button>${hay ? `<small class="hay">Hay ${m}</small>` : ""}`;
    return `<span class="contador" role="group" aria-label="Cantidad">
      <button type="button" class="btn-mini" data-restar="${esc(el.clave)}" aria-label="Uno menos">−</button>
      <input type="number" min="0" max="${m}" value="${x.cantidad}" data-poner="${esc(el.clave)}" inputmode="numeric" aria-label="Cantidad">
      <button type="button" class="btn-mini" data-sumar="${esc(el.clave)}" ${x.cantidad >= m ? "disabled" : ""} aria-label="Uno más">+</button></span>${hay ? `<small class="hay">de ${m}</small>` : ""}`;
  };
  const poner = (el, n) => {
    n = Math.max(0, Math.min(max(el), Math.floor(Number(n) || 0)));
    if (!n) cesta.delete(el.clave); else cesta.set(el.clave, { el, cantidad: n });
  };
  const todos = () => [...extras, ...cfg.elementos];
  const porClave = (k) => todos().find(e => e.clave === k) || cesta.get(k)?.el;

  function htmlControles() {
    const subs = [...(cfg.filtrosFijos || []), ...(filtro.grupo && cfg.subfiltros ? cfg.subfiltros(filtro.grupo) : [])];
    return `${cfg.cabecera ? `<div class="catalogo-para">${cfg.cabecera.html()}</div>` : ""}
      <input type="search" class="catalogo-buscar" data-cat="buscar" value="${esc(filtro.texto)}" placeholder="${esc(cfg.buscar || "Buscar…")}" autocomplete="off" aria-label="Buscar">
      ${cfg.grupos?.length ? `<div class="filtros catalogo-grupos" role="group" aria-label="Categoría">
        <button type="button" class="filtro ${filtro.grupo ? "" : "activo"}" data-grupo="" aria-pressed="${!filtro.grupo}">Todo</button>
        ${cfg.grupos.map(([g, t]) => `<button type="button" class="filtro ${filtro.grupo === g ? "activo" : ""}" data-grupo="${esc(g)}" aria-pressed="${filtro.grupo === g}">${esc(t)}</button>`).join("")}
      </div>` : ""}
      ${subs.length || cfg.ordenes?.length ? `<div class="catalogo-subfiltros">
        ${subs.map(([id, etiqueta, opciones]) => `<label>${esc(etiqueta)} <select data-sub="${esc(id)}"><option value="">Todos</option>
          ${opciones.map(([v, t]) => `<option value="${esc(v)}" ${filtro.sub[id] === v ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`).join("")}
        ${cfg.ordenes?.length ? `<label>Orden <select data-cat="orden">${cfg.ordenes.map(([v, t]) => `<option value="${esc(v)}" ${filtro.orden === v ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>` : ""}
      </div>` : ""}
      ${cfg.propio ? `<details class="catalogo-propio"><summary>+ Añadir uno propio</summary><form class="formulario" data-cat="propio">${cfg.propio.html}
        <button class="btn btn-chico btn-primario" type="submit">Añadir a la cesta</button></form></details>` : ""}`;
  }

  function htmlLista() {
    const lista = cfg.filtrar(todos(), filtro);
    const vistos = lista.slice(0, pagina * POR_PAGINA);
    return `<p class="nota catalogo-cuenta">${lista.length} resultado${lista.length === 1 ? "" : "s"}</p>
      <ul class="catalogo-lista">${vistos.map(el => `<li class="${cesta.has(el.clave) ? "en-cesta" : ""}" data-clave="${esc(el.clave)}">${cfg.tarjeta(el, lado(el))}</li>`).join("")}</ul>
      ${lista.length > vistos.length ? `<div class="acciones centro"><button type="button" class="btn" data-cat="mas">Mostrar más (${lista.length - vistos.length})</button></div>` : ""}
      ${!lista.length ? `<p class="nota centro">Nada coincide. Prueba con otra palabra o quita filtros.</p>` : ""}`;
  }

  function htmlRevisar() {
    const items = [...cesta.values()];
    return `<form class="formulario catalogo-revisar" data-cat="confirmar">
      ${items.length ? `<ul class="lista">${items.map(x => `<li data-clave="${esc(x.el.clave)}"><div><strong>${esc(x.el.nombre || x.el.clave)}</strong>${x.el.detalle ? `<small>${esc(x.el.detalle)}</small>` : ""}</div>
        <div class="acciones">${lado(x.el)}<button type="button" class="btn btn-chico btn-peligro" data-quitar="${esc(x.el.clave)}" aria-label="Quitar">Quitar</button></div></li>`).join("")}</ul>`
        : cfg.vacioPermitido ? "" : `<p class="nota">La cesta está vacía.</p>`}
      ${cfg.revisar?.html ? cfg.revisar.html(items) : ""}
      <div class="acciones"><button type="button" class="btn" data-cat="seguir">Seguir eligiendo</button>
        <button type="submit" class="btn btn-primario">${esc(cfg.revisar?.boton || "Confirmar")}</button></div>
    </form>`;
  }

  function htmlPie() {
    if (viendo === "revisar") { pie.hidden = true; return ""; }
    pie.hidden = !!cfg.uno && !cesta.size;
    const v = valorTotal();
    return `<span class="cesta-resumen"><strong>${cesta.size ? texto(total()) : `Ningún ${unidad[0]}`}</strong>${v ? ` · ${String(v).replace(".", ",")} PO` : ""}</span>
      <button type="button" class="btn btn-primario" data-cat="revisar" ${cesta.size || cfg.vacioPermitido ? "" : "disabled"}>${esc(cfg.revisar?.ir || "Revisar y enviar")}</button>`;
  }

  // Only the list and the basket bar redraw while browsing, so the search keeps its focus.
  function dibujarLista() {
    const caja = cuerpo.querySelector(".catalogo-resultados");
    if (caja) { caja.innerHTML = htmlLista(); activarLista(caja); }
    pie.innerHTML = htmlPie();
    activarPie();
  }
  function dibujar() {
    capa.querySelector('[data-cat="atras"]').hidden = viendo !== "revisar";
    if (viendo === "revisar") {
      cuerpo.innerHTML = htmlRevisar();
      activarRevisar();
    } else {
      cuerpo.innerHTML = `<div class="catalogo-controles">${htmlControles()}</div><div class="catalogo-resultados"></div>`;
      activarControles();
    }
    cuerpo.scrollTop = 0;
    dibujarLista();
  }

  function activarControles() {
    const buscar = cuerpo.querySelector('[data-cat="buscar"]');
    buscar.oninput = () => { filtro.texto = buscar.value; pagina = 1; dibujarLista(); };
    cuerpo.querySelectorAll("[data-grupo]").forEach(b => {
      b.onclick = () => {
        filtro.grupo = b.dataset.grupo; pagina = 1;
        const fijos = new Set((cfg.filtrosFijos || []).map(x => x[0]));
        filtro.sub = Object.fromEntries(Object.entries(filtro.sub).filter(([k]) => fijos.has(k)));
        dibujar();
      };
    });
    cuerpo.querySelectorAll("[data-sub]").forEach(s => { s.onchange = () => { filtro.sub[s.dataset.sub] = s.value; pagina = 1; dibujarLista(); }; });
    const orden = cuerpo.querySelector('[data-cat="orden"]');
    if (orden) orden.onchange = () => { filtro.orden = orden.value; dibujarLista(); };
    cfg.cabecera?.activar?.(cuerpo.querySelector(".catalogo-para"), dibujarLista);
    const formPropio = cuerpo.querySelector('[data-cat="propio"]');
    if (formPropio) formPropio.onsubmit = (ev) => {
      ev.preventDefault();
      const el = cfg.propio.leer(formPropio);
      if (typeof el === "string") return toast(el, "error");
      extras.unshift(el);
      cesta.set(el.clave, { el, cantidad: el.cantidadInicial || 1 });
      formPropio.reset();
      formPropio.closest("details").open = false;
      toast(`${el.nombre} está en la cesta`);
      dibujarLista();
    };
  }

  // selection controls, shared by the list and the review
  function activarSeleccion(caja, redibujar) {
    caja.querySelectorAll("[data-sumar]").forEach(b => { b.onclick = () => { const el = porClave(b.dataset.sumar); poner(el, (cesta.get(el.clave)?.cantidad || 0) + 1); redibujar(); }; });
    caja.querySelectorAll("[data-restar]").forEach(b => { b.onclick = () => { const el = porClave(b.dataset.restar); poner(el, (cesta.get(el.clave)?.cantidad || 0) - 1); redibujar(); }; });
    caja.querySelectorAll("[data-poner]").forEach(i => { i.onchange = () => { poner(porClave(i.dataset.poner), i.value); redibujar(); }; });
    caja.querySelectorAll("[data-quitar]").forEach(b => { b.onclick = () => { cesta.delete(b.dataset.quitar); redibujar(); }; });
    caja.querySelectorAll("[data-elegir]").forEach(b => { b.onclick = () => { cesta.clear(); poner(porClave(b.dataset.elegir), 1); viendo = "revisar"; dibujar(); }; });
  }
  function activarLista(caja) {
    activarSeleccion(caja, dibujarLista);
    caja.querySelector('[data-cat="mas"]')?.addEventListener("click", () => { pagina++; dibujarLista(); });
    cfg.alDibujar?.(caja);
  }
  function activarPie() {
    pie.querySelector('[data-cat="revisar"]')?.addEventListener("click", () => { viendo = "revisar"; dibujar(); });
  }
  function activarRevisar() {
    const form = cuerpo.querySelector('[data-cat="confirmar"]');
    // keep what was typed in the review fields when a quantity changes
    const redibujar = () => {
      const datos = new FormData(form);
      dibujar();
      const nuevo = cuerpo.querySelector('[data-cat="confirmar"]');
      for (const [k, v] of datos) { const c = nuevo.elements[k]; if (c && c.type !== "checkbox" && c.type !== "radio") c.value = v; else if (c?.type === "checkbox") c.checked = true; }
    };
    activarSeleccion(form, redibujar);
    form.querySelector('[data-cat="seguir"]').onclick = () => { viendo = "lista"; dibujar(); };
    cfg.revisar?.activar?.(form);
    form.onsubmit = async (ev) => {
      ev.preventDefault();
      if (!cesta.size && !cfg.vacioPermitido) return toast("La cesta está vacía", "error");
      const ok = await conCarga(form.querySelector("button[type=submit]"), async () => {
        // alConfirmar returns false when it refused (it shows its own message): the catalog stays open
        return (await cfg.alConfirmar([...cesta.values()], new FormData(form), form)) !== false;
      });
      if (ok) cerrar();
    };
  }

  dibujar();
  cfg.alAbrir?.(capa);
  return { cerrar };
}
