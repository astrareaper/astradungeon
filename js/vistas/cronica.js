// Crónica tab (A5): the campaign's front page — "La última vez…" (the DM's summary of the last session) and "La mesa"
// (schedule, place, minimum of players, notes). Sesiones, Memorial and Historia arrive in phases B/C and later; until
// then they show as one "pronto" chip. Players read; the DM edits in place and publishing a summary notifies the party.
import { esc, toast, conCarga, fecha } from "../ui.js?v=202612100115";
import { guardarMesa, guardarUltimaVez } from "../datos.js?v=202612100115";
import { enviarAviso } from "../avisos.js?v=202612100115";
import { estado } from "../estado.js?v=202612100115";

const parrafos = (t) => esc(t || "").split(/\n{2,}/).map(p => `<p>${p.replace(/\n/g, "<br>")}</p>`).join("");

export function htmlCronica(c, { soyDm = false, grupo = "" } = {}) {
  const u = c.ultimaVez || null, m = c.mesa || {};
  const filas = [["Horario", m.horario], ["Dónde", m.lugar], ["Mínimo", m.minimo ? `${m.minimo} jugadores para jugar` : ""], ["Notas", m.notas]].filter(([, v]) => v);
  return `<div class="cronica">
    <div class="cronica-pestanas" role="tablist">
      <span class="chip-seg activo" role="tab" aria-selected="true">Portada</span>
      <span class="etiqueta-pronto">Sesiones · Memorial · Historia — pronto</span>
    </div>
    ${c.description ? `<p class="cronica-descripcion">${esc(c.description)}</p>` : ""}
    <section class="tarjeta ultima-vez">
      <header class="encabezado"><h2 class="titulo-seccion">La última vez…</h2>
        ${u ? `<small>${u.sesion ? `Sesión ${esc(u.sesion)} · ` : ""}${esc(fecha(u.editado))}</small>` : ""}</header>
      ${u?.texto ? `<div class="texto-cronica">${parrafos(u.texto)}</div>`
        : `<p class="nota">${soyDm ? "Escribe qué pasó en la última sesión: dónde quedó el grupo, qué descubrió y qué quedó pendiente." : "El DM todavía no escribe el resumen de la última sesión."}</p>`}
      ${soyDm ? `<details class="editar-cronica" ${u?.texto ? "" : "open"}><summary>${u?.texto ? "Escribir el resumen de una sesión nueva" : "Escribir el resumen"}</summary>
        <form id="form-ultima-vez" class="formulario">
          <label>Sesión <input name="sesion" type="number" min="1" max="999" inputmode="numeric" value="${esc(u?.sesion ? Number(u.sesion) + (u?.texto ? 1 : 0) : 1)}"></label>
          <label>Qué pasó <textarea name="texto" rows="5" maxlength="3000" required placeholder="Dónde quedó el grupo, qué descubrió, qué quedó pendiente…"></textarea></label>
          <label class="casilla"><input type="checkbox" name="avisar" checked> Avisar al grupo</label>
          <button class="btn btn-primario" type="submit">Publicar</button>
        </form></details>` : ""}
    </section>
    <section class="tarjeta la-mesa">
      <h2 class="titulo-seccion">La mesa</h2>
      ${filas.length ? `<dl class="datos-mesa">${filas.map(([k, v]) => `<dt>${k}</dt><dd>${parrafos(v)}</dd>`).join("")}</dl>`
        : `<p class="nota">${soyDm ? "Cuenta a tu grupo cuándo y dónde juegan, cuántos hacen falta y las reglas de la casa." : "El DM aún no completa los datos de la mesa."}</p>`}
      ${soyDm ? `<details class="editar-cronica"><summary>Editar la mesa</summary>
        <form id="form-mesa" class="formulario">
          <label>Horario <input name="horario" maxlength="120" value="${esc(m.horario || "")}" placeholder="Ej. Sábados 18:00, cada dos semanas"></label>
          <label>Dónde <input name="lugar" maxlength="160" value="${esc(m.lugar || "")}" placeholder="Casa de…, canal de voz…"></label>
          <label>Mínimo de jugadores <input name="minimo" type="number" min="1" max="20" inputmode="numeric" value="${esc(m.minimo || "")}"></label>
          <label>Notas <textarea name="notas" rows="3" maxlength="1500" placeholder="Reglas de la casa, tono, qué traer…">${esc(m.notas || "")}</textarea></label>
          <button class="btn btn-primario" type="submit">Guardar</button>
        </form></details>` : ""}
    </section>
    ${grupo}
  </div>`;
}

export function activarCronica(vista, c, soyDm) {
  if (!soyDm) return;
  const fu = vista.querySelector("#form-ultima-vez");
  if (fu) fu.onsubmit = (ev) => {
    ev.preventDefault();
    const d = new FormData(fu);
    const texto = d.get("texto").trim(), sesion = Number(d.get("sesion")) || null;
    if (!texto) return;
    conCarga(fu.querySelector("button"), async () => {
      await guardarUltimaVez(c.id, { texto, sesion });
      if (d.get("avisar")) await enviarAviso(c.id, { tipo: "dm", titulo: `Resumen${sesion ? ` de la sesión ${sesion}` : " de la última sesión"}`,
        texto: texto.length > 140 ? texto.slice(0, 137) + "…" : texto, para: "todos" });
      toast("Resumen publicado");
      estado.render();
    });
  };
  const fm = vista.querySelector("#form-mesa");
  if (fm) fm.onsubmit = (ev) => {
    ev.preventDefault();
    const d = new FormData(fm);
    const mesa = { horario: d.get("horario").trim(), lugar: d.get("lugar").trim(), minimo: Number(d.get("minimo")) || null, notas: d.get("notas").trim() };
    conCarga(fm.querySelector("button"), async () => { await guardarMesa(c.id, mesa); toast("Datos de la mesa guardados"); estado.render(); });
  };
}
