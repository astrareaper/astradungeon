// Crónica tab: the campaign's front page.
// Portada (A5 + B2): "Próxima sesión" with attendance (Asisto / No asisto / Que me cubran), "La última vez…" (the DM's
// summary of the last session) and "La mesa" (schedule, place, minimum of players, notes).
// Sesiones (B3): every session, newest first, with its summary or why it was cancelled. Memorial and Historia show as
// "pronto". The DM programs, edits, closes (with a summary that becomes "La última vez") and cancels sessions; players
// answer for themselves. "Que me cubran" marks the player's characters as available for a loan until the session closes.
import { esc, toast, conCarga, fecha } from "../ui.js?v=202612100132";
import { guardarMesa, guardarUltimaVez, crearSesion, editarSesion, borrarSesion, responderAsistencia } from "../datos.js?v=202612100132";
import { marcarDisponibilidad } from "../personajes.js?v=202612100132";
import { enviarAviso } from "../avisos.js?v=202612100132";
import { estado, nombreEnPerfil } from "../estado.js?v=202612100132";
import { proxima, ordenadas, siguienteNumero, conteo, minimo, coberturasPendientes, fechaSesion, cuando, diasHasta, RESPUESTAS, ESTADOS } from "../sesiones.js?v=202612100132";
import { htmlMemorial, activarMemorial, htmlMomentoPortada } from "./memorial.js?v=202612100132";
import { visibles } from "../momentos.js?v=202612100132";
import { htmlSegmentos, activarSegmentos } from "./segmentos.js?v=202612100132";

const parrafos = (t) => esc(t || "").split(/\n{2,}/).map(p => `<p>${p.replace(/\n/g, "<br>")}</p>`).join("");
export const jugadoresDe = (c) => Object.entries(c.members || {}).map(([uid, m]) => ({ uid, nombre: m.name || "Jugador" }));
const nombres = (l) => l.map(x => esc(x.nombre)).join(", ");

// ---------- Próxima sesión ----------
function htmlProxima(c, s, { soyDm, sesiones, hojas, yo }) {
  const jug = jugadoresDe(c);
  if (!s) {
    const n = siguienteNumero(sesiones, c.ultimaVez);
    return `<section class="tarjeta proxima-sesion">
      <h2 class="titulo-seccion">Próxima sesión</h2>
      ${soyDm ? `<p class="nota">No hay ninguna programada. Al programarla, cada jugador recibe un aviso para responder si va.</p>
        <form id="form-sesion" class="formulario">
          <div class="formulario en-linea">
            <label>Sesión <input name="numero" type="number" min="1" max="999" inputmode="numeric" value="${n}"></label>
            <label>Fecha y hora <input name="fecha" type="datetime-local" required></label>
          </div>
          <label>Dónde (opcional) <input name="lugar" maxlength="160" placeholder="${esc(c.mesa?.lugar || "Casa de…, canal de voz…")}"></label>
          <label>Nota (opcional) <input name="nota" maxlength="300" placeholder="Ej. Empezamos donde nos quedamos, traigan dados"></label>
          <button class="btn btn-primario" type="submit">Programar sesión</button>
        </form>`
        : `<p class="nota">El DM todavía no programa la próxima sesión.</p>`}
    </section>`;
  }
  const k = conteo(s, jug);
  const m = minimo(s, jug, c.mesa?.minimo);
  const mia = s.asistencia?.[yo]?.r;
  const lugar = s.lugar || c.mesa?.lugar || "";
  const rel = cuando(s.fecha);
  const fila = (clave, texto, lista) => lista.length ? `<li class="asist-${clave}"><span class="asist-cuenta">${lista.length}</span> ${texto}: ${nombres(lista)}</li>` : "";
  const cubrir = soyDm ? k.cubranme.flatMap(j => hojas.filter(h => h.ownerUid === j.uid && h.status === "activo").map(h =>
    `<li><a href="#/dm/c/${esc(c.id)}/h/${esc(h.id)}#quien">${esc(h.name)}</a> <small>${h.jugadorUid && h.jugadorUid !== h.ownerUid ? `lo lleva ${esc(h.jugadorNombre || "alguien")}` : "nadie lo lleva todavía"}</small></li>`)) : [];
  const aviso = m.estado === "no_llega" ? `<p class="aviso-minimo mal">Con estas respuestas no llegan al mínimo de ${m.minimo} (como mucho ${m.posibles}).${soyDm ? " Puedes cancelarla o esperar." : ""}</p>`
    : m.estado === "llega" ? `<p class="aviso-minimo bien">Ya llegan al mínimo de ${m.minimo}.</p>`
    : m.estado === "puede" ? `<p class="aviso-minimo">Faltan ${m.minimo - m.van} para el mínimo de ${m.minimo}.</p>` : "";
  return `<section class="tarjeta proxima-sesion" data-sesion="${esc(s.id)}">
    <header class="encabezado"><h2 class="titulo-seccion">Sesión ${esc(s.numero)}</h2>${rel ? `<span class="etiqueta">${esc(rel)}</span>` : ""}</header>
    <p class="fecha-sesion">${esc(fechaSesion(s.fecha))}</p>
    ${lugar ? `<p class="nota">${esc(lugar)}</p>` : ""}${s.nota ? `<p>${esc(s.nota)}</p>` : ""}
    ${soyDm ? "" : `<div class="respuestas" role="group" aria-label="¿Vas?">
      ${RESPUESTAS.map(([v, t]) => `<button type="button" class="btn ${mia === v ? "btn-primario activo" : ""}" data-asistir="${v}" aria-pressed="${mia === v}">${t}</button>`).join("")}</div>
      ${mia === "cubranme" ? `<p class="nota">Tus personajes quedan disponibles para que el DM elija quién los lleva. Al cerrar la sesión vuelven a como estaban.</p>` : ""}`}
    <ul class="asistencia">
      ${fila("si", "Van", k.si)}${fila("no", "No van", k.no)}${fila("cubranme", "Que los cubran", k.cubranme)}${fila("sin", "Sin responder", k.sinResponder)}
    </ul>
    ${!jug.length ? `<p class="nota">Todavía no hay jugadores en la campaña.</p>` : ""}
    ${aviso}
    ${cubrir.length ? `<div class="cubrir"><strong>Elige quién lleva a:</strong><ul class="lista-simple">${cubrir.join("")}</ul></div>` : ""}
    ${soyDm ? `<div class="acciones-sesion">
      <details class="editar-cronica"><summary>Cerrar como jugada</summary>
        <form id="form-cerrar" class="formulario">
          <label>Qué pasó <textarea name="resumen" rows="5" maxlength="3000" placeholder="Dónde quedó el grupo, qué descubrió, qué quedó pendiente… (se publica como «La última vez»)"></textarea></label>
          <label class="casilla"><input type="checkbox" name="avisar" checked> Avisar al grupo</label>
          <button class="btn btn-primario" type="submit">Cerrar sesión ${esc(s.numero)}</button>
        </form></details>
      <details class="editar-cronica" ${m.estado === "no_llega" ? "open" : ""}><summary>Cancelar</summary>
        <form id="form-cancelar" class="formulario">
          <label>Motivo (lo verán todos) <input name="motivo" maxlength="200" placeholder="${m.estado === "no_llega" ? "No llegamos al mínimo" : "Ej. Se movió al domingo"}"></label>
          <button class="btn btn-peligro" type="submit">Cancelar la sesión</button>
        </form></details>
      <details class="editar-cronica"><summary>Cambiar fecha o lugar</summary>
        <form id="form-editar-sesion" class="formulario">
          <label>Fecha y hora <input name="fecha" type="datetime-local" required value="${esc(s.fecha || "")}"></label>
          <label>Dónde <input name="lugar" maxlength="160" value="${esc(s.lugar || "")}"></label>
          <label>Nota <input name="nota" maxlength="300" value="${esc(s.nota || "")}"></label>
          <label class="casilla"><input type="checkbox" name="avisar" checked> Avisar al grupo</label>
          <button class="btn btn-primario" type="submit">Guardar</button>
        </form></details>
    </div>` : ""}
  </section>`;
}

// ---------- Sesiones (list) ----------
function htmlSesiones(c, sesiones, { soyDm }) {
  const jug = jugadoresDe(c);
  const lista = ordenadas(sesiones);
  if (!lista.length) return `<p class="nota">Todavía no hay sesiones. ${soyDm ? "Programa la primera desde la Portada." : ""}</p>`;
  return `<ul class="lista-sesiones">${lista.map(s => {
    const k = conteo(s, jug);
    const cuerpo = s.estado === "jugada" ? (s.resumen ? parrafos(s.resumen) : `<p class="nota">Sin resumen.</p>`)
      : s.estado === "cancelada" ? `<p class="nota">Cancelada${s.motivo ? `: ${esc(s.motivo)}` : "."}</p>`
      : `<p class="nota">Programada. Van ${k.si.length} de ${jug.length}.</p>`;
    return `<li><details class="sesion-fila estado-${esc(s.estado)}">
      <summary><strong>Sesión ${esc(s.numero)}</strong> <span>${esc(fechaSesion(s.fecha))}</span>
        <span class="estado ${s.estado === "jugada" ? "ok" : s.estado === "cancelada" ? "mal" : ""}">${ESTADOS[s.estado] || ""}</span>
        ${s.estado === "jugada" && k.si.length ? `<small>${k.si.length} ${k.si.length === 1 ? "jugador" : "jugadores"}</small>` : ""}</summary>
      <div class="texto-cronica">${cuerpo}</div>
      ${s.estado === "jugada" && k.si.length ? `<p class="nota">Fueron: ${nombres(k.si)}</p>` : ""}
      ${soyDm && s.estado !== "programada" ? `<button type="button" class="btn btn-chico btn-peligro" data-borrar-sesion="${esc(s.id)}">Borrar</button>` : ""}
    </details></li>`;
  }).join("")}</ul>`;
}

// The session a new moment belongs to: today's (or an overdue) programmed one, otherwise the last played.
export function sesionActual(c, sesiones) {
  const p = proxima(sesiones);
  if (p && diasHasta(p.fecha) <= 0) return p.numero;
  return siguienteNumero(sesiones, c.ultimaVez) - 1 || null;
}

export function htmlCronica(c, { soyDm = false, grupo = "", sesiones = [], hojas = [], momentos = [] } = {}) {
  const u = c.ultimaVez || null, m = c.mesa || {};
  const yo = estado.user?.uid;
  const filas = [["Horario", m.horario], ["Dónde", m.lugar], ["Mínimo", m.minimo ? `${m.minimo} jugadores para jugar` : ""], ["Notas", m.notas]].filter(([, v]) => v);
  return `<div class="cronica">
    <div class="cronica-pestanas">
      ${htmlSegmentos([["portada", "Portada"], ["sesiones", `Sesiones${sesiones.length ? ` <small>${sesiones.length}</small>` : ""}`],
        ["memorial", `Memorial${visibles(momentos, soyDm).length ? ` <small>${visibles(momentos, soyDm).length}</small>` : ""}`]])}
      <span class="etiqueta-pronto">Historia — pronto</span>
    </div>
    <div data-segmento="portada">
    ${c.description ? `<p class="cronica-descripcion">${esc(c.description)}</p>` : ""}
    ${htmlProxima(c, proxima(sesiones), { soyDm, sesiones, hojas, yo })}
    ${htmlMomentoPortada(momentos, soyDm)}
    <section class="tarjeta ultima-vez">
      <header class="encabezado"><h2 class="titulo-seccion">La última vez…</h2>
        ${u ? `<small>${u.sesion ? `Sesión ${esc(u.sesion)} · ` : ""}${esc(fecha(u.editado))}</small>` : ""}</header>
      ${u?.texto ? `<div class="texto-cronica">${parrafos(u.texto)}</div>`
        : `<p class="nota">${soyDm ? "Escribe qué pasó en la última sesión: dónde quedó el grupo, qué descubrió y qué quedó pendiente. Al cerrar una sesión su resumen aparece aquí." : "El DM todavía no escribe el resumen de la última sesión."}</p>`}
      ${soyDm ? `<details class="editar-cronica" ${u?.texto ? "" : "open"}><summary>${u?.texto ? "Corregir o escribir otro resumen" : "Escribir el resumen"}</summary>
        <form id="form-ultima-vez" class="formulario">
          <label>Sesión <input name="sesion" type="number" min="1" max="999" inputmode="numeric" value="${esc(u?.sesion || 1)}"></label>
          <label>Qué pasó <textarea name="texto" rows="5" maxlength="3000" required placeholder="Dónde quedó el grupo, qué descubrió, qué quedó pendiente…">${esc(u?.texto || "")}</textarea></label>
          <label class="casilla"><input type="checkbox" name="avisar"> Avisar al grupo</label>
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
          <label>Mínimo de jugadores <input name="minimo" type="number" min="1" max="20" inputmode="numeric" value="${esc(m.minimo || "")}">
            <small>Si con las respuestas no se llega, la sesión te sugiere cancelar.</small></label>
          <label>Notas <textarea name="notas" rows="3" maxlength="1500" placeholder="Reglas de la casa, tono, qué traer…">${esc(m.notas || "")}</textarea></label>
          <button class="btn btn-primario" type="submit">Guardar</button>
        </form></details>` : ""}
    </section>
    ${grupo}
    </div>
    <div data-segmento="sesiones">${htmlSesiones(c, sesiones, { soyDm })}</div>
    <div data-segmento="memorial">${htmlMemorial(c, momentos, { soyDm, hojas, sesionActual: sesionActual(c, sesiones) })}</div>
  </div>`;
}

// What a live update of the sessions should react to (answers, state, date), not timestamps.
export const firmaSesiones = (l) => l.map(s => [s.id, s.estado, s.fecha, s.lugar, s.nota, Object.entries(s.asistencia || {}).map(([u, a]) => [u, a.r])]);

// ---------- Answering (Portada and the notification bell) ----------
const TEXTO_R = { si: "sí va", no: "no va", cubranme: "pide que lo cubran" };
// `misHojas`: my own active sheets in this campaign (marked "cubranme" while I'm away).
export async function responderSesion(cid, s, r, misHojas = []) {
  const yo = estado.user.uid;
  const antes = s.asistencia?.[yo] || null;
  const resp = { r, nombre: nombreEnPerfil("jugador") };
  if (r === "cubranme") {
    const previa = antes?.r === "cubranme" ? (antes.previa || {}) : Object.fromEntries(misHojas.map(h => [h.id, h.disponibilidad || null]));
    for (const h of misHojas) if (h.disponibilidad !== "cubranme") await marcarDisponibilidad(cid, h, "cubranme");
    Object.assign(resp, { cubrir: misHojas.map(h => h.id), previa });
  } else if (antes?.r === "cubranme") {
    for (const h of misHojas) if ((antes.cubrir || []).includes(h.id) && h.disponibilidad === "cubranme")
      await marcarDisponibilidad(cid, h, antes.previa?.[h.id] ?? null);
  }
  await responderAsistencia(cid, s.id, resp);
  if (r !== "si" || antes) await enviarAviso(cid, { tipo: "sesion", titulo: `${resp.nombre} ${TEXTO_R[r]} a la sesión ${s.numero}`,
    texto: fechaSesion(s.fecha), para: "dm", enlace: `#/dm/c/${cid}` }).catch(e => console.warn(e));
}

// After a session closes, put back the availability my characters had before "Que me cubran". Runs from my own app
// (only the owner may change it), and only reads the sessions while one of my characters still says "cubranme".
// `sesiones` is the list or a function that loads it.
const limpiadas = new Set();
export async function limpiarCoberturas(cid, sesiones, misHojas) {
  const yo = estado.user.uid;
  if (!misHojas.some(h => h.disponibilidad === "cubranme")) return;
  if (typeof sesiones === "function") sesiones = await sesiones();
  for (const s of coberturasPendientes(sesiones, yo)) {
    if (limpiadas.has(s.id)) continue;
    limpiadas.add(s.id);
    const mia = s.asistencia[yo];
    for (const h of misHojas) if (mia.cubrir.includes(h.id) && h.disponibilidad === "cubranme")
      await marcarDisponibilidad(cid, h, mia.previa?.[h.id] ?? null).catch(e => console.warn(e));
    await responderAsistencia(cid, s.id, { ...mia, limpio: true }).catch(e => console.warn(e));
  }
}

export function activarCronica(vista, c, soyDm, { sesiones = [], misHojas = [], momentos = [], hojas = [] } = {}) {
  const ancla = location.hash.split("#")[2];
  const poner = activarSegmentos(vista, `cronica:${c.id}`, ["sesiones", "memorial"].includes(ancla) ? ancla : null);
  vista.querySelectorAll("[data-ir-segmento]").forEach(b => { b.onclick = () => { poner(b.dataset.irSegmento); window.scrollTo(0, 0); }; });
  activarMemorial(vista, c, momentos, { soyDm, hojas });
  const s = proxima(sesiones);
  const enviar = (form, fn) => {
    if (!form) return;
    form.onsubmit = (ev) => { ev.preventDefault(); conCarga(form.querySelector("button[type=submit]"), () => fn(new FormData(form))); };
  };
  if (!soyDm) {
    vista.querySelectorAll("[data-asistir]").forEach(b => {
      b.onclick = () => conCarga(b, async () => {
        await responderSesion(c.id, s, b.dataset.asistir, misHojas);
        toast(b.dataset.asistir === "si" ? "¡Nos vemos en la mesa!" : "Respuesta enviada al DM");
        estado.render();
      });
    });
    return;
  }
  const uids = jugadoresDe(c).map(j => j.uid);
  const avisarJugadores = (datos) => uids.length ? enviarAviso(c.id, { tipo: "sesion", para: uids, enlace: `#/jugador/c/${c.id}/ir/cronica`, ...datos }).catch(e => console.warn(e)) : null;

  enviar(vista.querySelector("#form-sesion"), async (d) => {
    const datos = { numero: Number(d.get("numero")) || siguienteNumero(sesiones, c.ultimaVez), fecha: d.get("fecha"), lugar: d.get("lugar").trim(), nota: d.get("nota").trim() };
    const id = await crearSesion(c.id, datos);
    await avisarJugadores({ titulo: `Sesión ${datos.numero}: ${fechaSesion(datos.fecha)} — ¿vas?`, texto: datos.lugar || c.mesa?.lugar || "", sesionId: id });
    toast("Sesión programada");
    estado.render();
  });
  if (s) {
    enviar(vista.querySelector("#form-cerrar"), async (d) => {
      const resumen = d.get("resumen").trim();
      await editarSesion(c.id, s.id, { estado: "jugada", resumen });
      if (resumen) await guardarUltimaVez(c.id, { texto: resumen, sesion: s.numero });
      if (d.get("avisar")) await enviarAviso(c.id, { tipo: "dm", titulo: `Resumen de la sesión ${s.numero}`,
        texto: resumen ? (resumen.length > 140 ? resumen.slice(0, 137) + "…" : resumen) : "La sesión quedó registrada.", para: "todos", enlace: "" }).catch(e => console.warn(e));
      toast(`Sesión ${s.numero} cerrada`);
      estado.render();
    });
    enviar(vista.querySelector("#form-cancelar"), async (d) => {
      const motivo = d.get("motivo").trim();
      await editarSesion(c.id, s.id, { estado: "cancelada", motivo });
      await avisarJugadores({ titulo: `Sesión ${s.numero} cancelada`, texto: [fechaSesion(s.fecha), motivo].filter(Boolean).join(" · ") });
      toast("Sesión cancelada");
      estado.render();
    });
    enviar(vista.querySelector("#form-editar-sesion"), async (d) => {
      const campos = { fecha: d.get("fecha"), lugar: d.get("lugar").trim(), nota: d.get("nota").trim() };
      await editarSesion(c.id, s.id, campos);
      if (d.get("avisar")) await avisarJugadores({ titulo: `Sesión ${s.numero} cambia: ${fechaSesion(campos.fecha)}`, texto: campos.lugar || c.mesa?.lugar || "", sesionId: s.id });
      toast("Sesión actualizada");
      estado.render();
    });
  }
  vista.querySelectorAll("[data-borrar-sesion]").forEach(b => {
    b.onclick = () => { if (confirm("¿Borrar esta sesión de la lista? No se puede deshacer.")) conCarga(b, async () => { await borrarSesion(c.id, b.dataset.borrarSesion); toast("Sesión borrada"); estado.render(); }); };
  });

  enviar(vista.querySelector("#form-ultima-vez"), async (d) => {
    const texto = d.get("texto").trim(), sesion = Number(d.get("sesion")) || null;
    if (!texto) return;
    await guardarUltimaVez(c.id, { texto, sesion });
    if (d.get("avisar")) await enviarAviso(c.id, { tipo: "dm", titulo: `Resumen${sesion ? ` de la sesión ${sesion}` : " de la última sesión"}`,
      texto: texto.length > 140 ? texto.slice(0, 137) + "…" : texto, para: "todos" });
    toast("Resumen publicado");
    estado.render();
  });
  enviar(vista.querySelector("#form-mesa"), async (d) => {
    const mesa = { horario: d.get("horario").trim(), lugar: d.get("lugar").trim(), minimo: Number(d.get("minimo")) || null, notas: d.get("notas").trim() };
    await guardarMesa(c.id, mesa); toast("Datos de la mesa guardados"); estado.render();
  });
}

