// Memorial (phase C): the Crónica's third segment. The DM records memorable moments (kind, session, characters,
// optional secret to reveal later, highlight for the front page); players read the public ones, filtered by kind.
// A public "Caído" moment marks its characters as fallen (a tag on the party cards; the DM can bring them back).
import { esc, toast, conCarga } from "../ui.js?v=202612100150";
import { estado } from "../estado.js?v=202612100150";
import { crearMomento, editarMomento, borrarMomento, marcarCaido } from "../datos.js?v=202612100150";
import { enviarAviso } from "../avisos.js?v=202612100150";
import { TIPOS_MOMENTO, nombreTipo, ordenarMomentos, visibles, destacado, porTipo, caidosPorMarcar } from "../momentos.js?v=202612100150";
import { htmlFiltros, atributosFiltro, activarFiltros } from "./filtros.js?v=202612100150";

const parrafos = (t) => esc(t || "").split(/\n{2,}/).map(p => `<p>${p.replace(/\n/g, "<br>")}</p>`).join("");
const filtros = {};

function htmlMomento(m, { soyDm }) {
  return `<article class="momento tipo-${esc(m.tipo || "otro")} ${m.secreto ? "secreto" : ""}" ${atributosFiltro("memorial", [m.tipo || "otro"], `${m.titulo} ${m.texto} ${(m.nombres || []).join(" ")}`)}>
    <header><span class="momento-tipo">${esc(nombreTipo(m.tipo))}</span>
      ${m.sesion ? `<small>Sesión ${esc(m.sesion)}</small>` : ""}
      ${m.secreto ? `<span class="etiqueta etiqueta-secreto">Secreto</span>` : ""}${soyDm && m.destacado ? `<span class="etiqueta">En portada</span>` : ""}</header>
    <h3 class="momento-titulo">${esc(m.titulo)}</h3>
    ${m.texto ? `<div class="texto-cronica">${parrafos(m.texto)}</div>` : ""}
    ${(m.nombres || []).length ? `<p class="momento-quienes">${(m.nombres || []).map(n => `<span class="chip">${esc(n)}</span>`).join("")}</p>` : ""}
    ${soyDm ? `<div class="acciones">
      ${m.secreto ? `<button type="button" class="btn btn-chico btn-primario" data-revelar="${esc(m.id)}">Revelar al grupo</button>` : ""}
      <button type="button" class="btn btn-chico" data-destacar="${esc(m.id)}">${m.destacado ? "Quitar de la portada" : "Poner en portada"}</button>
      <button type="button" class="btn btn-chico btn-peligro" data-borrar-momento="${esc(m.id)}">Borrar</button></div>` : ""}
  </article>`;
}

// The highlighted moment on the Portada.
export function htmlMomentoPortada(momentos, soyDm) {
  const m = destacado(momentos);
  if (!m) return "";
  return `<section class="tarjeta momento-portada tipo-${esc(m.tipo || "otro")}">
    <header class="encabezado"><h2 class="titulo-seccion">Del Memorial</h2><button type="button" class="btn-texto" data-ir-segmento="memorial">Ver todos</button></header>
    <p class="momento-tipo">${esc(nombreTipo(m.tipo))}${m.sesion ? ` · Sesión ${esc(m.sesion)}` : ""}</p>
    <h3 class="momento-titulo">${esc(m.titulo)}</h3>
    ${m.texto ? `<div class="texto-cronica">${parrafos(m.texto.length > 280 ? m.texto.slice(0, 277) + "…" : m.texto)}</div>` : ""}
  </section>`;
}

export function htmlMemorial(c, momentos, { soyDm = false, hojas = [], sesionActual = null } = {}) {
  const lista = ordenarMomentos(visibles(momentos, soyDm));
  const activas = hojas.filter(h => h.status === "activo");
  return `<div class="memorial">
    ${soyDm ? `<details class="tarjeta editar-cronica" ${lista.length ? "" : "open"}><summary>+ Nuevo momento</summary>
      <form id="form-momento" class="formulario">
        <label>Título <input name="titulo" required maxlength="100" placeholder="Ej. Brom sostuvo el puente solo"></label>
        <div class="formulario en-linea">
          <label>Tipo <select name="tipo">${TIPOS_MOMENTO.map(([v, t]) => `<option value="${v}">${t}</option>`).join("")}</select></label>
          <label>Sesión <input name="sesion" type="number" min="1" max="999" inputmode="numeric" value="${esc(sesionActual || "")}"></label>
        </div>
        <label>Qué pasó <textarea name="texto" rows="4" maxlength="2000" placeholder="Cuéntalo como se contará en la taberna…"></textarea></label>
        ${activas.length ? `<fieldset class="elegir-pjs"><legend>Quiénes</legend>${activas.map(h => `<label class="casilla"><input type="checkbox" name="pj" value="${esc(h.id)}"> ${esc(h.name)}</label>`).join("")}</fieldset>` : ""}
        <label class="casilla"><input type="checkbox" name="secreto"> Secreto: solo tú lo ves hasta que lo reveles</label>
        <label class="casilla"><input type="checkbox" name="destacado"> Ponerlo en la portada</label>
        <p class="nota">Si es un <strong>Caído</strong>, sus personajes quedan marcados como caídos en Grupo (puedes devolverlos a la vida desde su tarjeta).</p>
        <button class="btn btn-primario" type="submit">Guardar en el Memorial</button>
      </form></details>` : ""}
    ${lista.length ? `${htmlFiltros("memorial", [["", "Todos", lista.length], ...porTipo(lista)], { buscar: lista.length > 6 ? "Buscar un momento" : "", etiqueta: "Tipo de momento" })}
      <div class="lista-momentos">${lista.map(m => htmlMomento(m, { soyDm })).join("")}</div>`
      : `<p class="nota">${soyDm ? "Aquí quedan las hazañas, los caídos, los hallazgos y las traiciones que el grupo no debe olvidar." : "Todavía no hay momentos. El DM los irá guardando."}</p>`}
  </div>`;
}

// Marks fallen characters from a public "Caído" moment.
async function marcarCaidos(cid, m, hojas) {
  for (const h of caidosPorMarcar(m, hojas)) await marcarCaido(cid, h.id, m.id);
}
const avisarMomento = (c, m) => enviarAviso(c.id, { tipo: "momento", titulo: `Memorial: ${m.titulo}`, texto: nombreTipo(m.tipo), para: "todos" }).catch(e => console.warn(e));

export function activarMemorial(vista, c, momentos, { soyDm = false, hojas = [] } = {}) {
  activarFiltros(vista, filtros);
  if (!soyDm) return;
  const form = vista.querySelector("#form-momento");
  if (form) form.onsubmit = (ev) => {
    ev.preventDefault();
    const d = new FormData(form);
    const ids = d.getAll("pj");
    const m = { titulo: d.get("titulo").trim(), texto: d.get("texto").trim(), tipo: d.get("tipo"), sesion: Number(d.get("sesion")) || null,
      personajes: ids, nombres: ids.map(i => hojas.find(h => h.id === i)?.name || ""), secreto: !!d.get("secreto"), destacado: !!d.get("destacado") };
    if (!m.titulo) return;
    conCarga(form.querySelector("button[type=submit]"), async () => {
      if (m.destacado) await quitarDestacados(c.id, momentos);
      m.id = await crearMomento(c.id, m);
      await marcarCaidos(c.id, m, hojas);
      if (!m.secreto) await avisarMomento(c, m);
      toast(m.secreto ? "Momento guardado en secreto" : "Momento guardado en el Memorial");
      estado.render();
    });
  };
  const por = (id) => momentos.find(x => x.id === id);
  vista.querySelectorAll("[data-revelar]").forEach(b => {
    b.onclick = () => conCarga(b, async () => {
      const m = por(b.dataset.revelar);
      await editarMomento(c.id, m.id, { secreto: false });
      await marcarCaidos(c.id, { ...m, secreto: false }, hojas);
      await avisarMomento(c, m);
      toast("Revelado al grupo"); estado.render();
    });
  });
  vista.querySelectorAll("[data-destacar]").forEach(b => {
    b.onclick = () => conCarga(b, async () => {
      const m = por(b.dataset.destacar);
      if (!m.destacado) await quitarDestacados(c.id, momentos);
      await editarMomento(c.id, m.id, { destacado: !m.destacado });
      estado.render();
    });
  });
  vista.querySelectorAll("[data-borrar-momento]").forEach(b => {
    b.onclick = () => {
      if (!confirm("¿Borrar este momento del Memorial? No se puede deshacer.")) return;
      conCarga(b, async () => { await borrarMomento(c.id, b.dataset.borrarMomento); toast("Momento borrado"); estado.render(); });
    };
  });
}
// Only one moment on the front page at a time.
async function quitarDestacados(cid, momentos) {
  for (const x of momentos.filter(x => x.destacado)) await editarMomento(cid, x.id, { destacado: false });
}
