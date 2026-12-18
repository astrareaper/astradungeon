// Biblioteca › Mis bibliotecas (phase D): the profile's libraries, each library's page (elements, sharing, versions,
// import/export), the element editors (objects, monsters, PNJ, shops, species, backgrounds, feats, subclasses), the public
// catalogue with imports, the import kit, and what the player can consult from their campaigns.
import { esc, toast, conCarga, cargando, mensajeError, fecha } from "../ui.js?v=202612172239";
import { estado } from "../estado.js?v=202612172239";
import { cargarSrd } from "../srd.js?v=202612172239";
import { fichaObjeto } from "../objetos.js?v=202612172239";
import { construirDef } from "../objetosPropios.js?v=202612172239";
import { htmlFichaObjeto, activarFichas, camposPropio, activarPropio, datosPropio, rellenarPropio, abrirCatalogoObjetos } from "./objetos.js?v=202612172239";
import { htmlFiltros, atributosFiltro, activarFiltros } from "./filtros.js?v=202612172239";
import { htmlEfectosRasgo, leerEfectosRasgo, activarEfectosRasgo, textoEfectos } from "./efectos.js?v=202612172239";
import { htmlNav, htmlBarraSecciones, baseDe } from "./navegacion.js?v=202612172239";
import { htmlFichaMonstruo } from "./bestiario.js?v=202612172239";
import { icono } from "./campana.js?v=202612172239";
import { misCampanasJugador } from "../datos.js?v=202612172239";
import { misPersonajes, crearPersonaje } from "../personajes.js?v=202612172239";
import { enviarAviso } from "../avisos.js?v=202612172239";
import { TIPOS_ELEMENTO, nombreTipoElemento, resumenCuentas, totalDe, objetoDeElemento, VISIBILIDAD_LIB, desactualizada, textoDiferencias, copiaElemento } from "../homebrew.js?v=202612172239";
import { construirMonstruo, TAMANOS, TIPOS_CRIATURA, VDS } from "../monstruosPropios.js?v=202612172239";
import { leerArchivo, plantillaCsv, exportarJson, exportarCsv, COLUMNAS } from "../kit.js?v=202612172239";
import {
  LIBRO, misBibliotecas, asegurarPrincipal, crearBiblioteca, leerBiblioteca, editarBiblioteca, borrarBiblioteca, elementosDe, guardarElemento,
  borrarElemento, versionesDe, publicarVersion, bibliotecasPublicas, publicadosDe, importarBiblioteca, actualizarCopia, reportar, soyAdmin,
  ocultarBiblioteca, proponer, copiasDeCampana, bibliotecaLibro
} from "../bibliotecas.js?v=202612172239";

const filtros = {};
const perfilDe = (perfil) => perfil === "dm" ? "dm" : "jugador";
const baseBib = (perfil) => `${baseDe(perfil)}/biblioteca`;
const parrafos = (t) => esc(t || "").split(/\n{2,}/).map(p => `<p>${p.replace(/\n/g, "<br>")}</p>`).join("");
const VIS_TEXTO = Object.fromEntries(VISIBILIDAD_LIB);

export function descargar(nombre, texto, tipo = "text/plain") {
  const url = URL.createObjectURL(new Blob([texto], { type: `${tipo};charset=utf-8` }));
  const a = Object.assign(document.createElement("a"), { href: url, download: nombre });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
const nombreArchivo = (s) => String(s || "biblioteca").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w -]+/g, "").trim().replace(/\s+/g, "_") || "biblioteca";

// ---------- On the Biblioteca home ----------
export async function htmlMisBibliotecas(perfil) {
  let libs;
  try { libs = await asegurarPrincipal(await misBibliotecas(), perfilDe(perfil)); }
  catch (e) { return `<section class="tarjeta"><p class="error">${esc(mensajeError(e))}</p></section>`; }
  const base = baseBib(perfil);
  const mias = libs.filter(b => b.perfil === perfilDe(perfil) || !b.perfil).sort((a, b) => (b.principal ? 1 : 0) - (a.principal ? 1 : 0) || a.nombre.localeCompare(b.nombre));
  const otras = libs.filter(b => b.perfil && b.perfil !== perfilDe(perfil));
  const fila = (b) => `<a class="fila-biblioteca" href="${base}/b/${esc(b.id)}">
    <span class="fila-biblioteca-icono">${icono("biblioteca")}</span>
    <span><strong>${esc(b.nombre)}</strong><small>${esc(resumenCuentas(b.cuentas) || "Vacía")}${b.origen ? ` · de ${esc(b.origen.autorNombre || "otro autor")}` : ""}</small></span>
    <span class="etiqueta">${esc(b.libro ? "Solo tú" : b.visibilidad === "privada" ? "Privada" : b.visibilidad === "enlace" ? "Por enlace" : "Pública")}</span></a>`;
  return `<section class="tarjeta mis-bibliotecas">
    <header class="encabezado"><h2 class="titulo-seccion">Mis bibliotecas</h2><a class="btn btn-chico" href="${base}/explorar">Explorar públicas</a></header>
    <div class="lista-bibliotecas">${mias.map(fila).join("")}${fila({ ...bibliotecaLibro(), cuentas: {} })}</div>
    ${otras.length ? `<details class="otras-bibliotecas"><summary>De tu otro perfil (${otras.length})</summary><div class="lista-bibliotecas">${otras.map(fila).join("")}</div></details>` : ""}
    <details class="editar-cronica"><summary>+ Nueva biblioteca</summary>
      <form id="form-nueva-biblioteca" class="formulario">
        <label>Nombre <input name="nombre" required maxlength="60" placeholder="Ej. Costa de los Naufragios"></label>
        <label>Descripción (opcional) <input name="descripcion" maxlength="300"></label>
        <button class="btn btn-primario" type="submit">Crear</button>
      </form></details>
    <p class="nota"><a href="${base}/kit">Kit de importación</a>: plantillas para llenar en una hoja de cálculo y subir tu contenido.
      ${perfil === "dm" ? "" : ` · <a href="${base}/campanas">Lo que puedes consultar de tus campañas</a>`}</p>
  </section>`;
}
export function activarMisBibliotecas(vista, perfil) {
  const f = vista.querySelector("#form-nueva-biblioteca");
  if (f) f.onsubmit = (ev) => {
    ev.preventDefault();
    const d = new FormData(f);
    conCarga(f.querySelector("button"), async () => {
      const b = await crearBiblioteca({ nombre: d.get("nombre").trim(), descripcion: d.get("descripcion").trim(), perfil: perfilDe(perfil) });
      location.hash = `${baseBib(perfil)}/b/${b.id}`;
    });
  };
}

// ---------- Elements ----------
function resumenElemento(srd, el) {
  const d = el.datos || {};
  if (el.tipo === "monstruo") return `${esc(d.tamano || "")} · ${esc(d.tipo || "")} · VD ${esc(d.vd || "?")} · CA ${d.ca ?? "?"} · PG ${d.pg ?? "?"}`;
  if (el.tipo === "pnj") { const i = d.sheet?.identidad || {}; return `${esc(srd.clases[i.clase]?.nombre || i.clase || "")} ${i.nivel || ""}`; }
  if (el.tipo === "tienda") return `${(d.objetos || []).length} objetos a la venta`;
  if (el.tipo === "especie") return `${esc(d.tamano || "Mediano")} · ${d.velocidad || 30} pies${d.vision ? ` · visión ${d.vision} pies` : ""}`;
  if (el.tipo === "trasfondo") return (d.habilidades || []).map(h => srd.habilidades[h]?.nombre || h).join(", ");
  if (el.tipo === "subclase") return `Subclase de ${esc(srd.clases[d.clase]?.nombre || d.clase || "—")}`;
  if (el.tipo === "dote") return [d.requisito ? `Requisito: ${esc(d.requisito)}` : "Dote", esc(textoEfectos(d.efectos))].filter(Boolean).join(" · ");
  return "";
}
export function htmlElemento(srd, el, { acciones = "" } = {}) {
  const marca = `${el.importado ? `<span class="etiqueta">Importado</span>` : ""}${el.basadoEn ? `<span class="etiqueta">Basado en otro</span>` : ""}${el.libro ? `<span class="etiqueta">Libro p. ${esc(el.libro.pagina || "?")}</span>` : ""}`;
  if (el.tipo === "objeto") {
    const o = objetoDeElemento(el);
    // the library shows the latest definition (srd.objetos keeps the first one it saw for a given id)
    if (o) { delete srd.objetos[o.id]; delete srd.objetos[`${o.id}__base`]; }
    return `<div class="elemento-biblioteca" ${atributosFiltro("bib", ["objeto"], `${el.nombre} ${o?.descripcion || ""}`)}>
      ${marca ? `<p class="etiquetas">${marca}</p>` : ""}${o ? htmlFichaObjeto(fichaObjeto(srd, o), { clave: `bib:${el.id}` }) : `<p>${esc(el.nombre)}</p>`}
      ${el.notaDm ? `<p class="nota nota-dm">Solo tú: ${esc(el.notaDm)}</p>` : ""}${acciones}</div>`;
  }
  const d = el.datos || {};
  const cuerpo = el.tipo === "monstruo" && d.ca ? `<details><summary>Ver ficha</summary>${htmlFichaMonstruo(d)}</details>`
    : d.descripcion ? `<div class="texto-cronica">${parrafos(d.descripcion)}</div>` : "";
  return `<article class="elemento-biblioteca tarjeta-elemento" ${atributosFiltro("bib", [el.tipo], `${el.nombre} ${d.descripcion || ""}`)}>
    <header><span class="momento-tipo">${esc(nombreTipoElemento(el.tipo))}</span>${marca}</header>
    <h3>${esc(el.nombre)}</h3><p class="nota">${resumenElemento(srd, el)}</p>${cuerpo}
    ${el.notaDm ? `<p class="nota nota-dm">Solo tú: ${esc(el.notaDm)}</p>` : ""}${acciones}</article>`;
}

// ---------- A library ----------
export async function vistaLibreria(vista, perfil, bid) {
  cargando(vista, "Abriendo la biblioteca…");
  const base = baseBib(perfil);
  let srd, b, els, original = null, vers = [], campanas = [];
  try {
    [srd, b] = await Promise.all([cargarSrd(), leerBiblioteca(bid)]);
    if (!b) throw new Error("Esta biblioteca no existe o no es tuya.");
    if (b.autorUid !== estado.user.uid) { location.replace(`${base}/p/${bid}`); return; }
    els = await elementosDe(bid);
    if (b.origen) original = await leerBiblioteca(b.origen.bibliotecaId).catch(() => null);
    if (!b.libro) vers = await versionesDe(bid).catch(() => []);
    if (perfil !== "dm") campanas = (await misCampanasJugador().catch(() => [])).filter(c => c.dmUid !== estado.user.uid);
  } catch (e) { vista.innerHTML = `${htmlNav({ atras: { href: base, texto: "Biblioteca" } })}<p class="error">${esc(mensajeError(e))}</p>`; return; }
  const tipos = TIPOS_ELEMENTO.filter(([t]) => els.some(e => e.tipo === t));
  const vieja = desactualizada(b, original);
  const acciones = (el) => `<div class="acciones">
    ${el.importado ? `<button type="button" class="btn btn-chico" data-duplicar="${esc(el.id)}">Duplicar como propio</button>`
      : `<a class="btn btn-chico" href="${base}/b/${esc(bid)}/e/${esc(el.id)}">Editar</a><button type="button" class="btn btn-chico" data-duplicar="${esc(el.id)}">Duplicar</button>`}
    ${el.tipo === "pnj" && perfil === "dm" ? `<button type="button" class="btn btn-chico" data-crear-pj="${esc(el.id)}">Crear personaje</button>` : ""}
    ${campanas.length && !b.libro ? `<button type="button" class="btn btn-chico" data-proponer="${esc(el.id)}">Proponer a mi DM</button>` : ""}
    <button type="button" class="btn btn-chico btn-peligro" data-borrar-el="${esc(el.id)}">Borrar</button></div>`;
  const nuevos = TIPOS_ELEMENTO.filter(([t]) => !(b.libro && ["pnj", "tienda"].includes(t)));
  vista.innerHTML = `${htmlNav({ atras: { href: base, texto: "Biblioteca" }, ruta: [{ texto: "Biblioteca", href: base }, { texto: b.nombre }] })}
  <div class="pagina-biblioteca">
    <header class="tarjeta cabecera-biblioteca">
      <h1 class="titulo-pagina">${esc(b.nombre)}</h1>
      ${b.descripcion ? `<p>${esc(b.descripcion)}</p>` : ""}
      <p class="etiquetas">${b.libro ? `<span class="etiqueta">Solo tú · nunca se comparte</span>` : `<span class="etiqueta">${esc(VIS_TEXTO[b.visibilidad] || b.visibilidad)}</span>`}
        ${b.version ? `<span class="etiqueta">Versión ${b.version}</span>` : ""}
        ${b.origen ? `<span class="etiqueta">Importada de ${esc(b.origen.autorNombre || "otro autor")} · v${b.origen.version}</span>` : ""}</p>
      ${b.origen && !original ? `<p class="nota">El original ya no está disponible: esta copia se queda como está.</p>` : ""}
      ${vieja ? `<div class="aviso-minimo"><strong>Desactualizada:</strong> el autor publicó la versión ${original.version} (tienes la ${b.origen.version}).
        <button type="button" class="btn btn-chico btn-primario" id="actualizar-copia">Actualizar</button>
        <small>Los elementos importados se reemplazan; lo que añadiste tú se queda.</small></div>` : ""}
      ${b.libro ? `<p class="nota">Guarda aquí solo mecánicas y la página del libro, nunca su texto. Puedes usarlo en tus campañas; no se exporta ni se publica.</p>` : ""}
    </header>
    <section class="tarjeta">
      <h2 class="titulo-seccion">Añadir</h2>
      <div class="botones-anadir">${nuevos.map(([t, , s]) => `<a class="btn btn-chico" href="${base}/b/${esc(bid)}/nuevo/${t}">+ ${esc(s)}</a>`).join("")}</div>
    </section>
    <section class="lista-elementos">
      ${els.length ? `${htmlFiltros("bib", [["", "Todo", els.length], ...tipos.map(([t, p]) => [t, p, els.filter(e => e.tipo === t).length])], { buscar: els.length > 8 ? "Buscar en la biblioteca" : "", etiqueta: "Tipo" })}
        ${els.map(el => htmlElemento(srd, el, { acciones: acciones(el) })).join("")}`
        : `<p class="nota">Vacía. Añade lo que vayas creando, o impórtalo desde un archivo.</p>`}
    </section>
    <details class="tarjeta editar-cronica" id="importar"><summary>Importar desde un archivo</summary>
      <p class="nota">CSV (de la <a href="${base}/kit">plantilla</a>) o JSON exportado de Astra Dungeon.</p>
      <form id="form-importar" class="formulario">
        <label>Archivo <input type="file" name="archivo" accept=".csv,.json,.txt,text/csv,application/json"></label>
        <label>…o pégalo aquí <textarea name="texto" rows="4" placeholder="nombre,ca,pg,…"></textarea></label>
        <button class="btn" type="submit">Revisar</button>
      </form>
      <div id="vista-importar" aria-live="polite"></div>
    </details>
    ${b.libro ? "" : `<details class="tarjeta editar-cronica"><summary>Exportar</summary>
      <div class="acciones"><button type="button" class="btn btn-chico" data-exportar="json">JSON (todo)</button>
        <button type="button" class="btn btn-chico" data-exportar="objeto">CSV de objetos</button>
        <button type="button" class="btn btn-chico" data-exportar="monstruo">CSV de monstruos</button></div></details>
    <details class="tarjeta editar-cronica" id="compartir"><summary>Compartir y versiones</summary>
      ${b.origen ? `<p class="nota">Es una copia con crédito a ${esc(b.origen.autorNombre || "su autor")}. Para compartirla como tuya, duplica sus elementos en una biblioteca nueva.</p>` : `
      <form id="form-compartir" class="formulario">
        <label>Quién la ve <select name="visibilidad">${VISIBILIDAD_LIB.map(([v, t]) => `<option value="${v}" ${b.visibilidad === v ? "selected" : ""}>${t}</option>`).join("")}</select></label>
        <label class="casilla"><input type="checkbox" name="declaracion" ${b.declaracion ? "checked" : ""}> Es contenido mío o de licencia abierta (nada copiado de libros)</label>
        <p class="nota">Compartir publica una <strong>versión</strong>: quien la importe recibe una copia con tu crédito y verá «Desactualizada» cuando publiques otra.</p>
        <button class="btn btn-primario" type="submit">Publicar versión ${(b.version || 0) + 1}</button>
      </form>
      ${b.visibilidad !== "privada" ? `<p class="nota">Enlace: <code>${esc(location.href.split("#")[0])}#${base.slice(1)}/p/${esc(bid)}</code></p>` : ""}`}
      ${vers.length ? `<ul class="lista-simple">${vers.map(v => `<li>Versión ${v.n} · ${esc(fecha({ toDate: () => new Date(v.creada) }))} · ${esc(textoDiferencias(v.cambios || { anadidos: [], cambiados: [], quitados: [] }))}</li>`).join("")}</ul>` : ""}
    </details>
    <details class="tarjeta editar-cronica"><summary>Nombre y descripción</summary>
      <form id="form-datos-biblioteca" class="formulario">
        <label>Nombre <input name="nombre" required maxlength="60" value="${esc(b.nombre)}"></label>
        <label>Descripción <input name="descripcion" maxlength="300" value="${esc(b.descripcion || "")}"></label>
        <button class="btn btn-primario" type="submit">Guardar</button>
      </form>
      ${b.principal ? "" : `<button type="button" class="btn btn-peligro" id="borrar-biblioteca">Borrar biblioteca</button>`}
    </details>`}
  </div>${htmlBarraSecciones(perfil, "biblioteca")}`;

  activarFiltros(vista, filtros);
  activarFichas(vista);
  const recargar = () => vistaLibreria(vista, perfil, bid);
  const porId = (id) => els.find(e => e.id === id);
  vista.querySelectorAll("[data-borrar-el]").forEach(x => {
    x.onclick = () => { if (confirm(`¿Borrar «${porId(x.dataset.borrarEl).nombre}»?`)) conCarga(x, async () => { await borrarElemento(bid, x.dataset.borrarEl, els); toast("Borrado"); recargar(); }); };
  });
  vista.querySelectorAll("[data-duplicar]").forEach(x => {
    x.onclick = () => conCarga(x, async () => {
      const el = porId(x.dataset.duplicar);
      const c = { ...copiaElemento(el, { basadoEn: el.importado ? { bibliotecaId: b.origen?.bibliotecaId, autor: b.origen?.autorNombre } : null }), nombre: el.importado ? el.nombre : `${el.nombre} (copia)` };
      delete c.importado;
      await guardarElemento(bid, c, els); toast("Duplicado"); recargar();
    });
  });
  vista.querySelectorAll("[data-crear-pj]").forEach(x => {
    x.onclick = () => conCarga(x, async () => {
      const el = porId(x.dataset.crearPj);
      const id = await crearPersonaje(structuredClone(el.datos.sheet), { biblioteca: bid }, "dm");
      toast(`${el.nombre} está en tus personajes`); location.hash = `#/dm/p/${id}`;
    });
  });
  vista.querySelectorAll("[data-proponer]").forEach(x => {
    x.onclick = () => {
      const el = porId(x.dataset.proponer);
      const caja = x.closest(".acciones");
      if (caja.querySelector(".proponer")) return;
      caja.insertAdjacentHTML("afterend", `<form class="formulario proponer"><label>¿A qué campaña? <select name="cid">${campanas.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("")}</select></label>
        <button class="btn btn-chico btn-primario" type="submit">Enviar al DM</button></form>`);
      const f = caja.nextElementSibling;
      f.onsubmit = (ev) => {
        ev.preventDefault();
        const cid = f.elements.cid.value;
        conCarga(f.querySelector("button"), async () => {
          await proponer(cid, el);
          await enviarAviso(cid, { tipo: "biblioteca", titulo: `Propuesta: ${el.nombre}`, texto: `${nombreTipoElemento(el.tipo)} para la campaña`, para: "dm", enlace: `#/dm/c/${cid}/ajustes/bibliotecas` }).catch(e => console.warn(e));
          toast("Propuesta enviada al DM"); f.remove();
        });
      };
    };
  });
  vista.querySelector("#actualizar-copia")?.addEventListener("click", (ev) => conCarga(ev.currentTarget, async () => { await actualizarCopia(b, original); toast(`Actualizada a la versión ${original.version}`); recargar(); }));
  vista.querySelectorAll("[data-exportar]").forEach(x => {
    x.onclick = () => {
      const t = x.dataset.exportar;
      if (t === "json") descargar(`${nombreArchivo(b.nombre)}.json`, exportarJson(b, els), "application/json");
      else descargar(`${nombreArchivo(b.nombre)}_${t}s.csv`, exportarCsv(t, els), "text/csv");
    };
  });
  const fd = vista.querySelector("#form-datos-biblioteca");
  if (fd) fd.onsubmit = (ev) => { ev.preventDefault(); const d = new FormData(fd); conCarga(fd.querySelector("button"), async () => { await editarBiblioteca(bid, { nombre: d.get("nombre").trim(), descripcion: d.get("descripcion").trim() }); toast("Guardado"); recargar(); }); };
  vista.querySelector("#borrar-biblioteca")?.addEventListener("click", (ev) => {
    if (!confirm(`¿Borrar «${b.nombre}» y sus ${els.length} elementos? No se puede deshacer. Lo que ya está en tus campañas se queda.`)) return;
    conCarga(ev.currentTarget, async () => { await borrarBiblioteca(bid); toast("Biblioteca borrada"); location.hash = base; });
  });
  const fc = vista.querySelector("#form-compartir");
  if (fc) fc.onsubmit = (ev) => {
    ev.preventDefault();
    const d = new FormData(fc);
    const visibilidad = d.get("visibilidad"), declaracion = !!d.get("declaracion");
    if (visibilidad !== "privada" && !declaracion) return toast("Para compartirla, confirma que el contenido es tuyo o de licencia abierta.", "error");
    if (!els.length) return toast("La biblioteca está vacía.", "error");
    conCarga(fc.querySelector("button"), async () => {
      const { n, cambios } = await publicarVersion(b, els, { visibilidad, declaracion });
      toast(`Versión ${n} publicada (${textoDiferencias(cambios)})`); recargar();
    });
  };
  // import: review first (errors leave rows out, warnings don't), then add
  const fi = vista.querySelector("#form-importar");
  fi.onsubmit = async (ev) => {
    ev.preventDefault();
    const archivo = fi.elements.archivo.files[0];
    const texto = archivo ? await archivo.text() : fi.elements.texto.value;
    const r = leerArchivo(texto);
    const caja = vista.querySelector("#vista-importar");
    caja.innerHTML = `${r.errores.length ? `<ul class="propio-errores">${r.errores.map(e => `<li>${esc(e)}</li>`).join("")}</ul>` : ""}
      ${r.avisos.length ? `<ul class="propio-avisos">${r.avisos.map(e => `<li>${esc(e)}</li>`).join("")}</ul>` : ""}
      ${r.elementos.length ? `<p>Se añadirán <strong>${r.elementos.length}</strong>: ${esc(r.elementos.map(e => e.nombre).slice(0, 12).join(", "))}${r.elementos.length > 12 ? "…" : ""}</p>
        <button type="button" class="btn btn-primario" id="confirmar-importar">Añadir ${r.elementos.length} a «${esc(b.nombre)}»</button>` : `<p class="nota">Nada que añadir.</p>`}`;
    caja.querySelector("#confirmar-importar")?.addEventListener("click", (e2) => conCarga(e2.currentTarget, async () => {
      let todos = [...els];
      for (const el of r.elementos) { const id = await guardarElemento(bid, el, todos); todos = [...todos, { ...el, id }]; }
      toast(`${r.elementos.length} añadidos`); recargar();
    }));
  };
}

// ---------- Element editors ----------
const campo = (k, t, v = "", extra = "") => `<label>${t} <input name="${k}" value="${esc(v ?? "")}" ${extra}></label>`;
const area = (k, t, v = "", extra = "") => `<label>${t} <textarea name="${k}" rows="3" ${extra}>${esc(v ?? "")}</textarea></label>`;
const opciones = (lista, v) => lista.map(x => { const [val, txt] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(val)}" ${String(v) === String(val) ? "selected" : ""}>${esc(txt)}</option>`; }).join("");

function camposMonstruo(e = {}) {
  return `${campo("nombre", "Nombre", e.nombre, 'required maxlength="60"')}
    ${area("descripcion", "Descripción (la verán los jugadores si lo revelas)", e.descripcion, 'maxlength="600"')}
    <div class="formulario en-linea"><label>Tamaño <select name="tamano">${opciones(TAMANOS, e.tamano || "Mediano")}</select></label>
      <label>Tipo <select name="tipo">${opciones(TIPOS_CRIATURA, e.tipo || "Monstruosidad")}</select></label></div>
    ${campo("alineamiento", "Alineamiento", e.alineamiento || "", 'maxlength="40" placeholder="Neutral malvado"')}
    <div class="formulario en-linea">${campo("ca", "CA", e.ca, 'type="number" min="1" max="30" required')}${campo("pg", "PG", e.pg, 'type="number" min="1"')}${campo("pgDados", "o dados de golpe", e.pgDados, 'placeholder="5d10+5"')}</div>
    <div class="formulario en-linea">${campo("caminar", "Velocidad", e.caminar ?? 30, 'type="number" min="0" step="5"')}${campo("volar", "Volar", e.volar, 'type="number" min="0" step="5"')}${campo("nadar", "Nadar", e.nadar, 'type="number" min="0" step="5"')}</div>
    <div class="formulario en-linea seis">${["fue", "des", "con", "int", "sab", "car"].map(k => campo(k, k.toUpperCase(), e[k] ?? 10, 'type="number" min="1" max="30"')).join("")}</div>
    <div class="formulario en-linea"><label>VD <select name="vd">${opciones(VDS, e.vd ?? "1")}</select></label>${campo("idiomas", "Idiomas", e.idiomas, 'maxlength="120"')}</div>
    ${campo("sentidos", "Sentidos", e.sentidos, 'placeholder="Visión en la oscuridad 60, Vista ciega 10"')}
    <div class="formulario en-linea">${campo("resistencias", "Resistencias", e.resistencias, 'placeholder="fuego, frío"')}${campo("inmunidades", "Inmunidades", e.inmunidades)}</div>
    ${area("rasgos", "Rasgos (uno por línea: «Nombre: qué hace»)", e.rasgos)}
    ${area("acciones", "Acciones (uno por línea)", e.acciones, 'placeholder="Mordisco: +5, 2d6+3 perforante, alcance 5\nAliento: salvación de DES CD 13, 6d6 fuego"')}
    ${area("reacciones", "Reacciones (opcional)", e.reacciones)}
    <p class="nota">Los ataques se leen solos: bono («+5»), dados y tipo de daño («2d6+3 perforante»), «alcance 5» o «rango 80/320»; o «salvación de DES CD 13».</p>
    <div class="propio-vista" aria-live="polite"></div>`;
}
function camposSimples(tipo, srd, d = {}) {
  const desc = area("descripcion", tipo === "subclase" ? "Rasgos por nivel (texto)" : "Descripción y reglas", d.descripcion, 'rows="5" maxlength="3000"')
    + htmlEfectosRasgo(srd, d.efectos || []);
  if (tipo === "especie") return `${campo("nombre", "Nombre", d.nombre, 'required maxlength="60"')}
    <div class="formulario en-linea"><label>Tamaño <select name="tamano">${opciones(["Pequeño", "Mediano", "Grande"], d.tamano || "Mediano")}</select></label>
      ${campo("velocidad", "Velocidad (pies)", d.velocidad ?? 30, 'type="number" min="0" step="5"')}${campo("vision", "Visión en la oscuridad (0 = no)", d.vision ?? 0, 'type="number" min="0" step="30"')}</div>${desc}
    <p class="nota">En el personaje pasa a ser su especie propia: tamaño, velocidad, visión y los números de arriba se calculan; lo demás queda como texto.</p>`;
  if (tipo === "trasfondo") return `${campo("nombre", "Nombre", d.nombre, 'required maxlength="60"')}
    <fieldset class="elegir-pjs"><legend>Habilidades (elige 2)</legend>${srd.listaHabilidades.map(h => `<label class="casilla"><input type="checkbox" name="habilidades" value="${h.id}" ${(d.habilidades || []).includes(h.id) ? "checked" : ""}> ${esc(h.nombre)}</label>`).join("")}</fieldset>
    ${campo("herramienta", "Herramienta (opcional)", d.herramienta, 'maxlength="60"')}${desc}`;
  if (tipo === "dote") return `${campo("nombre", "Nombre", d.nombre, 'required maxlength="60"')}${campo("requisito", "Requisito (opcional)", d.requisito, 'maxlength="80" placeholder="Nivel 4, FUE 13"')}${desc}
    <p class="nota">Se da a un personaje desde Biblioteca › Usar en un personaje: queda como rasgo, y los números de arriba se calculan solos.</p>`;
  if (tipo === "subclase") return `${campo("nombre", "Nombre", d.nombre, 'required maxlength="60"')}
    <label>Clase <select name="clase">${opciones(Object.entries(srd.clases).map(([id, c]) => [id, c.nombre]), d.clase)}</select></label>${desc}`;
  return "";
}
function leerSimples(tipo, form, srd) {
  const f = new FormData(form);
  const d = { nombre: String(f.get("nombre") || "").trim(), descripcion: String(f.get("descripcion") || "").trim() };
  const { efectos, error } = leerEfectosRasgo(srd, form);
  if (error) d.error = error;
  if (efectos.length) d.efectos = efectos;
  if (tipo === "especie") Object.assign(d, { tamano: f.get("tamano"), velocidad: Number(f.get("velocidad")) || 30, vision: Number(f.get("vision")) || 0 });
  if (tipo === "trasfondo") Object.assign(d, { habilidades: f.getAll("habilidades").slice(0, 2), herramienta: String(f.get("herramienta") || "").trim() });
  if (tipo === "dote") d.requisito = String(f.get("requisito") || "").trim();
  if (tipo === "subclase") d.clase = f.get("clase");
  return d;
}

export async function vistaElemento(vista, perfil, bid, eid, tipoNuevo) {
  cargando(vista);
  const base = baseBib(perfil);
  let srd, b, els, personajes = [];
  try {
    [srd, b, els] = await Promise.all([cargarSrd(), leerBiblioteca(bid), elementosDe(bid)]);
    if (!b || b.autorUid !== estado.user.uid) throw new Error("Esta biblioteca no es tuya.");
  } catch (e) { vista.innerHTML = `<p class="error">${esc(mensajeError(e))}</p>`; return; }
  const el = eid ? els.find(x => x.id === eid) : null;
  if (eid && !el) { vista.innerHTML = `<p class="error">Ese elemento ya no existe.</p>`; return; }
  const tipo = el?.tipo || tipoNuevo;
  if (!TIPOS_ELEMENTO.some(([t]) => t === tipo)) { vista.innerHTML = `<p class="error">Tipo desconocido.</p>`; return; }
  if (el?.importado) { location.replace(`${base}/b/${bid}`); return; }
  if (tipo === "pnj") personajes = await misPersonajes(perfil === "dm" ? "dm" : "player").catch(() => []);
  const volver = `${base}/b/${bid}`;
  const libro = bid === LIBRO ? `<fieldset class="propio-seccion"><legend>Del libro</legend><div class="formulario en-linea">
      ${campo("libroTitulo", "Libro", el?.libro?.titulo, 'required maxlength="80"')}${campo("libroPagina", "Página", el?.libro?.pagina, 'maxlength="10"')}</div>
      <p class="nota">Solo mecánicas: no copies el texto del libro.</p></fieldset>` : "";
  const notaDm = `<label>Nota privada (solo tú) <textarea name="notaDmEl" rows="2" maxlength="600">${esc(el?.notaDm || "")}</textarea></label>`;
  let cuerpo;
  if (tipo === "objeto") cuerpo = camposPropio(srd, true, { dm: false });
  else if (tipo === "monstruo") cuerpo = camposMonstruo(el?.entrada || {});
  else if (tipo === "pnj") cuerpo = personajes.length ? `<label>Personaje <select name="personaje">${personajes.map(p => `<option value="${esc(p.id)}">${esc(p.name)} · ${esc(srd.clases[p.sheet?.identidad?.clase]?.nombre || "")} ${p.sheet?.identidad?.nivel || ""}</option>`).join("")}</select></label>
      <p class="nota">Se guarda una copia de cómo está ahora. Desde la biblioteca podrás crear personajes nuevos a partir de ella.</p>`
    : `<p class="nota">Primero crea un personaje en ${perfil === "dm" ? "Personajes" : "Mis personajes"}; luego guárdalo aquí.</p>`;
  else if (tipo === "tienda") cuerpo = camposTienda(el?.datos);
  else cuerpo = camposSimples(tipo, srd, el?.datos);
  vista.innerHTML = `${htmlNav({ atras: { href: volver, texto: b.nombre }, ruta: [{ texto: "Biblioteca", href: base }, { texto: b.nombre, href: volver }, { texto: el ? el.nombre : `Nuevo: ${nombreTipoElemento(tipo)}` }] })}
    <section class="tarjeta editor-elemento">
      <h1 class="titulo-pagina">${el ? `Editar ${esc(nombreTipoElemento(tipo).toLowerCase())}` : `Nuevo ${esc(nombreTipoElemento(tipo).toLowerCase())}`}</h1>
      <form id="form-elemento" class="formulario">${libro}${cuerpo}${tipo !== "pnj" || personajes.length ? notaDm : ""}
        ${tipo !== "pnj" || personajes.length ? `<button class="btn btn-primario" type="submit">Guardar en «${esc(b.nombre)}»</button>` : ""}</form>
    </section>`;
  const form = vista.querySelector("#form-elemento");
  if (tipo === "objeto") { activarPropio(srd, form); if (el?.entrada) rellenarPropio(form, el.entrada); }
  if (["especie", "trasfondo", "dote", "subclase"].includes(tipo)) activarEfectosRasgo(form);
  if (tipo === "monstruo") {
    const vistaM = () => {
      const { monstruo, errores, avisos } = construirMonstruo(Object.fromEntries(new FormData(form)));
      form.querySelector(".propio-vista").innerHTML = `${monstruo ? `<p class="nota">Así se verá:</p>${htmlFichaMonstruo(monstruo)}` : ""}
        ${errores.length && form.elements.nombre.value ? `<ul class="propio-errores">${errores.map(e => `<li>${esc(e)}</li>`).join("")}</ul>` : ""}
        ${avisos.length ? `<ul class="propio-avisos">${avisos.map(e => `<li>${esc(e)}</li>`).join("")}</ul>` : ""}`;
    };
    form.addEventListener("input", vistaM); vistaM();
  }
  if (tipo === "tienda") activarTienda(vista, form, srd, els, el?.datos);
  form.onsubmit = (ev) => {
    ev.preventDefault();
    const f = new FormData(form);
    let nuevo;
    if (tipo === "objeto") {
      const entrada = datosPropio(form);
      for (const k of ["notaDm", "clave", "oculto", "notaDmEl", "libroTitulo", "libroPagina"]) delete entrada[k];
      const { def, errores } = construirDef(entrada);
      if (!def) return toast(errores[0], "error");
      nuevo = { tipo, nombre: def.nombre, datos: { def }, entrada };
    } else if (tipo === "monstruo") {
      const entrada = Object.fromEntries(f); delete entrada.notaDmEl; delete entrada.libroTitulo; delete entrada.libroPagina;
      const { monstruo, errores } = construirMonstruo(entrada);
      if (!monstruo) return toast(errores[0], "error");
      nuevo = { tipo, nombre: monstruo.nombre, datos: monstruo, entrada };
    } else if (tipo === "pnj") {
      const p = personajes.find(x => x.id === f.get("personaje"));
      nuevo = { tipo, nombre: p.name, datos: { sheet: structuredClone(p.sheet), origenPersonaje: p.id } };
    } else if (tipo === "tienda") {
      const datos = leerTienda(form);
      if (!datos.nombre) return toast("Ponle un nombre a la tienda.", "error");
      nuevo = { tipo, nombre: datos.nombre, datos };
    } else {
      const datos = leerSimples(tipo, form, srd);
      if (!datos.nombre) return toast("Ponle un nombre.", "error");
      if (datos.error) return toast(datos.error, "error");
      if (tipo === "trasfondo" && datos.habilidades.length !== 2) return toast("Elige 2 habilidades.", "error");
      nuevo = { tipo, nombre: datos.nombre, datos };
    }
    const nota = String(f.get("notaDmEl") || "").trim();
    if (nota) nuevo.notaDm = nota;
    if (bid === LIBRO) nuevo.libro = { titulo: String(f.get("libroTitulo") || "").trim(), pagina: String(f.get("libroPagina") || "").trim() };
    if (el) { nuevo.id = el.id; nuevo.creado = el.creado; if (el.basadoEn) nuevo.basadoEn = el.basadoEn; }
    conCarga(form.querySelector("button[type=submit]"), async () => { await guardarElemento(bid, nuevo, els); toast("Guardado"); location.hash = volver; });
  };
}

// ---------- Shops (D5): objects for sale with price and stock ----------
function camposTienda(d = {}) {
  return `${campo("nombre", "Nombre", d.nombre, 'required maxlength="60" placeholder="Ej. El Yunque Torcido"')}
    ${area("descripcion", "Descripción (la ven los jugadores)", d.descripcion, 'maxlength="600"')}
    <fieldset class="propio-seccion"><legend>A la venta</legend>
      <ul class="lista-tienda" id="lista-tienda"></ul>
      <button type="button" class="btn btn-chico" id="anadir-a-tienda">+ Elegir objetos</button>
      <p class="nota">Precio en PO (sugerido: el del SRD o por rareza). Existencias vacías = sin límite.</p>
    </fieldset>`;
}
let objetosTienda = [];
function pintarTienda(vista, srd) {
  const ul = vista.querySelector("#lista-tienda");
  ul.innerHTML = objetosTienda.length ? objetosTienda.map((o, i) => `<li data-i="${i}"><strong>${esc(o.nombre)}</strong>
      <label>Precio <input type="number" min="0" step="1" data-precio value="${o.precio ?? ""}" class="cantidad-corta"></label>
      <label>Existencias <input type="number" min="1" data-stock value="${o.stock ?? ""}" class="cantidad-corta" placeholder="∞"></label>
      <button type="button" class="btn btn-chico btn-peligro" data-quitar-tienda>Quitar</button></li>`).join("")
    : `<li class="nota">Todavía nada.</li>`;
  ul.querySelectorAll("li[data-i]").forEach(li => {
    const o = objetosTienda[Number(li.dataset.i)];
    li.querySelector("[data-precio]").oninput = (e) => { o.precio = e.target.value === "" ? null : Number(e.target.value); };
    li.querySelector("[data-stock]").oninput = (e) => { o.stock = e.target.value === "" ? null : Number(e.target.value); };
    li.querySelector("[data-quitar-tienda]").onclick = () => { objetosTienda.splice(Number(li.dataset.i), 1); pintarTienda(vista, srd); };
  });
}
function activarTienda(vista, form, srd, els, d = {}) {
  objetosTienda = structuredClone(d?.objetos || []);
  pintarTienda(vista, srd);
  const propios = els.filter(e => e.tipo === "objeto").map(objetoDeElemento).filter(Boolean);
  vista.querySelector("#anadir-a-tienda").onclick = () => {
    abrirCatalogoObjetos(srd, {
      titulo: "Objetos para la tienda", fuente: null,
      alConfirmar: (cesta) => {
        for (const { el, cantidad } of cesta) {
          const lib = propios.find(p => p.id === el.id);
          objetosTienda.push({ id: el.id, nombre: el.nombre, precio: lib?.def?.precio ?? srd.objetos[el.id]?.precio ?? null, stock: cantidad > 1 ? cantidad : null,
            ...(lib ? { def: lib.def, ...(lib.descripcion ? { descripcion: lib.descripcion } : {}), ...(lib.consumible ? { consumible: true } : {}) } : {}) });
        }
        pintarTienda(vista, srd);
      },
      extras: propios,
    });
  };
}
function leerTienda(form) {
  const f = new FormData(form);
  return { nombre: String(f.get("nombre") || "").trim(), descripcion: String(f.get("descripcion") || "").trim(), objetos: objetosTienda.map(o => ({ ...o })) };
}

// ---------- Public catalogue and a shared library (D3) ----------
export async function vistaExplorar(vista, perfil) {
  cargando(vista, "Buscando bibliotecas…");
  const base = baseBib(perfil);
  let libs, admin;
  try { [libs, admin] = await Promise.all([bibliotecasPublicas(), soyAdmin()]); } catch (e) { vista.innerHTML = `<p class="error">${esc(mensajeError(e))}</p>`; return; }
  libs.sort((a, b) => totalDe(b.cuentas) - totalDe(a.cuentas));
  vista.innerHTML = `${htmlNav({ atras: { href: base, texto: "Biblioteca" }, ruta: [{ texto: "Biblioteca", href: base }, { texto: "Explorar" }] })}
    <section class="lista-biblioteca">
      <h1 class="titulo-pagina">Bibliotecas públicas</h1>
      <p class="nota">Homebrew que otros comparten. Importar crea una copia en tu perfil con crédito al autor; te avisa cuando publique una versión nueva.</p>
      ${libs.length ? `${htmlFiltros("explorar", [["", "Todas", libs.length]], { buscar: "Buscar por nombre o autor" })}
        <div class="lista-bibliotecas">${libs.map(b => `<a class="fila-biblioteca" href="${base}/p/${esc(b.id)}" ${atributosFiltro("explorar", [], `${b.nombre} ${b.autorNombre} ${b.descripcion || ""}`)}>
          <span class="fila-biblioteca-icono">${icono("biblioteca")}</span>
          <span><strong>${esc(b.nombre)}</strong><small>de ${esc(b.autorNombre || "alguien")} · ${esc(resumenCuentas(b.cuentas) || "vacía")} · v${b.version || 0}</small></span></a>`).join("")}</div>`
        : `<p class="nota">Todavía nadie ha publicado una biblioteca.</p>`}
      ${admin ? `<p class="nota">Eres administrador: abre una biblioteca para ocultarla.</p>` : ""}
    </section>${htmlBarraSecciones(perfil, "biblioteca")}`;
  activarFiltros(vista, filtros);
}

export async function vistaPublica(vista, perfil, bid) {
  cargando(vista);
  const base = baseBib(perfil);
  let srd, b, els, admin, mias;
  try {
    [srd, b, admin, mias] = await Promise.all([cargarSrd(), leerBiblioteca(bid), soyAdmin(), misBibliotecas()]);
    if (!b) throw new Error("Esta biblioteca no existe o ya no se comparte.");
    els = await publicadosDe(b);
  } catch (e) { vista.innerHTML = `${htmlNav({ atras: { href: base, texto: "Biblioteca" } })}<p class="error">No se puede abrir: ${esc(mensajeError(e))}</p>`; return; }
  const mia = b.autorUid === estado.user.uid;
  const copia = mias.find(x => x.origen?.bibliotecaId === bid);
  vista.innerHTML = `${htmlNav({ atras: { href: `${base}/explorar`, texto: "Explorar" }, ruta: [{ texto: "Biblioteca", href: base }, { texto: "Explorar", href: `${base}/explorar` }, { texto: b.nombre }] })}
    <div class="pagina-biblioteca">
      <header class="tarjeta cabecera-biblioteca">
        <h1 class="titulo-pagina">${esc(b.nombre)}</h1>
        <p class="nota">de <strong>${esc(b.autorNombre || "alguien")}</strong> · versión ${b.version || 0} · ${esc(resumenCuentas(b.cuentas) || "vacía")}</p>
        ${b.descripcion ? `<p>${esc(b.descripcion)}</p>` : ""}
        ${b.oculta ? `<p class="aviso-minimo mal">Oculta por un administrador.</p>` : ""}
        <div class="acciones">
          ${mia ? `<a class="btn" href="${base}/b/${esc(bid)}">Es tuya: editar</a>`
            : copia ? `<a class="btn" href="${base}/b/${esc(copia.id)}">Ya la tienes${desactualizada(copia, b) ? " (desactualizada)" : ""}</a>`
            : `<button type="button" class="btn btn-primario" id="importar-biblioteca">Importar a mi perfil</button>`}
          ${mia ? "" : `<button type="button" class="btn btn-chico" id="reportar">Reportar</button>`}
          ${admin ? `<button type="button" class="btn btn-chico btn-peligro" id="ocultar">${b.oculta ? "Volver a mostrar" : "Ocultar (admin)"}</button>` : ""}
        </div>
      </header>
      <section class="lista-elementos">${els.map(el => htmlElemento(srd, { ...el, notaDm: undefined })).join("") || `<p class="nota">Vacía.</p>`}</section>
    </div>${htmlBarraSecciones(perfil, "biblioteca")}`;
  activarFichas(vista);
  vista.querySelector("#importar-biblioteca")?.addEventListener("click", (ev) => conCarga(ev.currentTarget, async () => {
    const nueva = await importarBiblioteca(b, perfilDe(perfil));
    toast("Importada con crédito a su autor"); location.hash = `${base}/b/${nueva.id}`;
  }));
  vista.querySelector("#reportar")?.addEventListener("click", (ev) => {
    const motivo = prompt("¿Qué pasa con esta biblioteca? (copia de un libro, contenido ofensivo…)");
    if (motivo && motivo.trim()) conCarga(ev.currentTarget, async () => { await reportar(b, motivo.trim().slice(0, 500)); toast("Gracias: el administrador lo revisará."); });
  });
  vista.querySelector("#ocultar")?.addEventListener("click", (ev) => conCarga(ev.currentTarget, async () => { await ocultarBiblioteca(bid, !b.oculta); toast(b.oculta ? "Visible otra vez" : "Oculta"); vistaPublica(vista, perfil, bid); }));
}

// ---------- Import kit (D4) ----------
export function vistaKit(vista, perfil) {
  const base = baseBib(perfil);
  vista.innerHTML = `${htmlNav({ atras: { href: base, texto: "Biblioteca" }, ruta: [{ texto: "Biblioteca", href: base }, { texto: "Kit de importación" }] })}
    <section class="tarjeta kit">
      <h1 class="titulo-pagina">Kit de importación</h1>
      <p>Para pasar tu homebrew sin escribirlo uno por uno:</p>
      <ol class="pasos-kit">
        <li><strong>Descarga la plantilla</strong> del tipo que quieras. Ábrela en Excel, Google Sheets o LibreOffice: cada fila es un elemento y trae ejemplos.</li>
        <li><strong>Llena las filas</strong> (borra los ejemplos). Deja vacías las columnas que no uses.</li>
        <li><strong>Guarda como CSV</strong> (Archivo → Descargar/Guardar como → CSV). Da igual si usa coma o punto y coma.</li>
        <li>En tu biblioteca, <strong>Importar desde un archivo</strong> → Revisar. Las filas con errores se señalan y no entran; los avisos no impiden nada.</li>
      </ol>
      <div class="acciones"><button type="button" class="btn btn-primario" data-plantilla="objeto">Plantilla de objetos</button>
        <button type="button" class="btn btn-primario" data-plantilla="monstruo">Plantilla de monstruos</button></div>
      <h2 class="titulo-seccion">Cómo se escriben</h2>
      <dl class="datos-mesa">
        <dt>tipo (objetos)</dt><dd>equipo, consumible, provisiones, municion, arma, armadura, escudo, accesorio, herramienta, foco, tesoro, clave</dd>
        <dt>rareza</dt><dd>común, poco común, rara, muy rara, legendaria, artefacto (vacío = no mágico)</dd>
        <dt>categoria</dt><dd>armas: sencilla / marcial · armaduras: ligera / media / pesada</dd>
        <dt>efectos</dt><dd>separados por «;»: <code>ca+1; salvaciones+1; pruebas+1; velocidad+10; vision 60; resistencia fuego; car_fija fue 19; car_suma con 2; ataque_conjuro+1; cd_conjuro+1; pg_por_nivel+1</code></dd>
        <dt>sí / no</dt><dd>consumible y sintonizacion: «sí» o vacío</dd>
        <dt>acciones (monstruos)</dt><dd>separadas por « | »: <code>Mordisco: +5, 2d6+3 perforante, alcance 5 | Aliento: salvación de DES CD 13, 6d6 fuego</code>. Sin números = rasgo de texto.</dd>
        <dt>vd</dt><dd>0, 1/8, 1/4, 1/2, 1…30 (los PX y la competencia salen solos)</dd>
      </dl>
      <p class="nota">También puedes importar el JSON que exporta Astra Dungeon (trae todo: PNJ, tiendas, especies…). Columnas: objetos — ${esc(COLUMNAS.objeto.join(", "))}; monstruos — ${esc(COLUMNAS.monstruo.join(", "))}.</p>
      <p class="nota">Solo contenido tuyo o de licencia abierta. De los libros, guarda mecánicas y página en «Del libro».</p>
    </section>${htmlBarraSecciones(perfil, "biblioteca")}`;
  vista.querySelectorAll("[data-plantilla]").forEach(b => { b.onclick = () => descargar(`plantilla_${b.dataset.plantilla}s.csv`, "﻿" + plantillaCsv(b.dataset.plantilla), "text/csv"); });
}

// ---------- What a player can consult from their campaigns (D2) ----------
export async function vistaDeCampanas(vista, perfil) {
  cargando(vista);
  const base = baseBib(perfil);
  let srd, campanas, copias;
  try {
    [srd, campanas] = await Promise.all([cargarSrd(), misCampanasJugador()]);
    copias = await Promise.all(campanas.map(c => copiasDeCampana(c.id).catch(() => [])));
  } catch (e) { vista.innerHTML = `<p class="error">${esc(mensajeError(e))}</p>`; return; }
  vista.innerHTML = `${htmlNav({ atras: { href: base, texto: "Biblioteca" }, ruta: [{ texto: "Biblioteca", href: base }, { texto: "De tus campañas" }] })}
    <section class="lista-biblioteca">
      <h1 class="titulo-pagina">De tus campañas</h1>
      <p class="nota">Lo que cada DM deja consultar: lo que ya apareció en la partida o lo que abrió para todos.</p>
      ${campanas.map((c, i) => `<section class="tarjeta"><h2 class="titulo-seccion">${esc(c.name)}</h2>
        ${copias[i].length ? copias[i].map(x => htmlElemento(srd, { ...x, id: x.id })).join("") : `<p class="nota">Nada todavía.</p>`}</section>`).join("") || `<p class="nota">No juegas en ninguna campaña.</p>`}
    </section>${htmlBarraSecciones(perfil, "biblioteca")}`;
  activarFichas(vista);
}

// ---------- Taking a species, background, feat or subclass from a library onto a sheet (D6) ----------
// `elementos`: library elements (any kinds; only those a sheet can take are listed). `aplicar(el)` saves the change.
export async function misElementosParaHoja() {
  const libs = await misBibliotecas();
  const listas = await Promise.all([...libs.map(b => b.id), LIBRO].map(bid => elementosDe(bid).catch(() => [])));
  return listas.flat();
}
export function montarDesdeBiblioteca(caja, elementos, aplicar, { titulo = "Desde tu biblioteca" } = {}) {
  if (!caja) return;
  const usables = elementos.filter(e => ["especie", "trasfondo", "dote", "subclase"].includes(e.tipo));
  if (!usables.length) { caja.innerHTML = `<h3>${esc(titulo)}</h3><p class="nota">Crea especies, trasfondos, dotes o subclases en tu Biblioteca para usarlas aquí.</p>`; return; }
  caja.innerHTML = `<h3>${esc(titulo)}</h3>
    <form class="formulario en-linea" id="form-desde-biblioteca">
      <select name="el" aria-label="Elemento">${["especie", "trasfondo", "dote", "subclase"].map(t => {
        const de = usables.filter(e => e.tipo === t);
        return de.length ? `<optgroup label="${esc(nombreTipoElemento(t, true))}">${de.map(e => `<option value="${esc(e.bid || "")}|${esc(e.id)}">${esc(e.nombre)}</option>`).join("")}</optgroup>` : "";
      }).join("")}</select>
      <button class="btn" type="submit">Usar</button>
    </form>
    <p class="nota">Una especie o trasfondo pasa a ser el propio del personaje (tamaño, velocidad, visión y habilidades se calculan; lo demás queda como rasgo). Una dote o subclase se añade como rasgo.</p>`;
  const f = caja.querySelector("#form-desde-biblioteca");
  f.onsubmit = (ev) => {
    ev.preventDefault();
    const [b, id] = f.elements.el.value.split("|");
    const el = usables.find(e => e.id === id && (e.bid || "") === b);
    if (el && confirm(`¿Usar «${el.nombre}» (${nombreTipoElemento(el.tipo).toLowerCase()}) en este personaje?`)) conCarga(f.querySelector("button"), () => aplicar(el));
  };
}
