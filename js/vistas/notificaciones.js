// Notifications screen (block A4): `#/{dm|jugador}/notificaciones[/{cid}]`, opened from the bell of the top bar.
// "Para ti" (yellow: addressed to you or waiting for you, plus Astra news) and "En tus campañas" (blue: the campaign log).
// Every row names its campaign. Actionable rows (a request you can approve) keep their button and stay unread until
// resolved; the rest are marked read when shown. With a campaign in the route the list shows only that one and the DM
// can write to the party from here (this replaces the old Avisos tab).
import { esc, toast, conCarga, cargando, fecha, mensajeError } from "../ui.js?v=202612100300";
import { estado } from "../estado.js?v=202612100300";
import { misCampanasDM, misCampanasJugador, sesionesDe } from "../datos.js?v=202612100300";
import { hojasDeCampana } from "../personajes.js?v=202612100300";
import { responderSesion } from "./cronica.js?v=202612100300";
import { RESPUESTAS } from "../sesiones.js?v=202612100300";
import { misAvisos, marcarLeidos, enviarAviso } from "../avisos.js?v=202612100300";
import { nivelAviso, recientes, novedadesSinVer } from "../clasificarAvisos.js?v=202612100300";
import { leerNovedades, novedadVista, marcarNovedadesVistas, iniciarCampana } from "../notificaciones.js?v=202612100300";
import { aprobables, activarAprobar } from "./campana.js?v=202612100300";
import { htmlFiltros, atributosFiltro, activarFiltros } from "./filtros.js?v=202612100300";
import { htmlNav, baseDe } from "./navegacion.js?v=202612100300";
import { db, collection } from "../firebase.js?v=202612100300";
import { escuchar, refrescarVista } from "../vivo.js?v=202612100300";

const TIPOS = { nivel: "Nivel", dm: "Del DM", personaje: "Personaje", oro: "Oro", objeto: "Objeto", descanso: "Descanso", comercio: "Comercio",
  convoy: "Convoy", recompensa: "Recompensa", sesion: "Sesión", momento: "Memorial", general: "Aviso" };
const filtros = {};

// Where a notice's link leads for this person.
function enlaceDe(a, cid, soyDm) {
  if (a.enlace === "convoy") {
    const sec = a.tipo === "comercio" ? "comercio" : "convoy";
    return soyDm ? `#/dm/c/${cid}/${sec}` : `#/jugador/c/${cid}/ir/${sec}`;
  }
  return a.enlace || (soyDm ? `#/dm/c/${cid}` : `#/jugador/c/${cid}`);
}

export async function vistaNotificaciones(vista, perfil, cidFiltro = "") {
  cargando(vista);
  const soyDm = perfil === "dm";
  const base = baseDe(perfil);
  let campanas, avisos, aprob, novedades, sesiones;
  try {
    campanas = await (soyDm ? misCampanasDM() : misCampanasJugador());
    if (cidFiltro) campanas = campanas.filter(c => c.id === cidFiltro);
    [avisos, aprob, novedades, sesiones] = await Promise.all([
      Promise.all(campanas.map(c => misAvisos(c.id, soyDm).then(l => recientes(l)).catch(() => []))),
      Promise.all(campanas.map(c => aprobables(c.id, soyDm).catch(() => new Set()))),
      cidFiltro ? [] : leerNovedades(),
      // players answer attendance right from the notice
      Promise.all(campanas.map(c => soyDm ? [] : sesionesDe(c.id).catch(() => [])))]);
  } catch (e) {
    vista.innerHTML = `<p class="error">${esc(mensajeError(e))}</p>`;
    return;
  }
  const yo = estado.user.uid;
  // a session notice waits for my answer while the session is programmed and I haven't answered
  const sesionAbierta = (i, a) => {
    const ses = a.sesionId && sesiones[i].find(x => x.id === a.sesionId);
    return ses && ses.estado === "programada" && !ses.asistencia?.[yo] ? ses : null;
  };
  const esperando = (i, a) => (a.solicitudId && aprob[i].has(a.solicitudId)) || !!sesionAbierta(i, a);
  const filas = [];
  campanas.forEach((c, i) => {
    for (const a of avisos[i]) {
      const accion = esperando(i, a);
      filas.push({ c, a, accion, sesion: sesionAbierta(i, a), nivel: accion ? "para_ti" : nivelAviso(a), nuevo: !(a.leidoPor || []).includes(yo) || accion });
    }
  });
  const sinVer = novedadesSinVer(novedades, novedadVista());
  const paraTi = filas.filter(f => f.nivel === "para_ti");
  const deCampana = filas.filter(f => f.nivel === "campana");
  const nuevosPT = paraTi.filter(f => f.nuevo).length + sinVer.length;
  const nuevosC = deCampana.filter(f => f.nuevo).length;
  const unica = cidFiltro ? campanas[0] : null;

  const tarjeta = ({ c, a, accion, nuevo, sesion }) => `<article class="notif tono-ti ${nuevo ? "nueva" : ""}" ${atributosFiltro("notif", ["para_ti"], `${c.name} ${a.titulo} ${a.texto || ""}`)}>
    <header><span class="notif-origen">${esc(c.name)} · ${esc(TIPOS[a.tipo] || "Aviso")}</span><small>${esc(fecha(a.creado))}</small></header>
    <p class="notif-titulo">${esc(a.titulo)}</p>${a.texto ? `<p class="notif-texto">${esc(a.texto)}</p>` : ""}
    <div class="acciones">${sesion ? RESPUESTAS.map(([v, t]) => `<button class="btn btn-chico ${v === "si" ? "btn-primario" : ""}" data-asistir="${v}" data-cid="${esc(c.id)}" data-sesion="${esc(sesion.id)}">${t}</button>`).join("") : ""}
      ${accion && a.solicitudId ? `<button class="btn btn-chico btn-primario" data-aprobar-solicitud="${esc(a.solicitudId)}" data-cid="${esc(c.id)}">Aprobar</button>` : ""}
      <a class="btn btn-chico" href="${esc(enlaceDe(a, c.id, soyDm))}">Abrir</a></div>
  </article>`;
  const fila = ({ c, a, nuevo }) => `<a class="notif tono-campana ${nuevo ? "nueva" : ""}" href="${esc(enlaceDe(a, c.id, soyDm))}" ${atributosFiltro("notif", ["campana"], `${c.name} ${a.titulo} ${a.texto || ""}`)}>
    <span class="notif-origen">${esc(c.name)}</span><span class="notif-titulo">${esc(a.titulo)}</span><small>${esc(fecha(a.creado))}</small></a>`;

  vista.innerHTML = `
    ${htmlNav({ atras: unica ? { href: soyDm ? `#/dm/c/${unica.id}` : `#/jugador/c/${unica.id}`, texto: unica.name } : { href: base, texto: "Inicio" },
      ruta: unica ? [{ texto: unica.name, href: soyDm ? `#/dm/c/${unica.id}` : `#/jugador/c/${unica.id}` }, { texto: "Notificaciones" }] : [{ texto: "Inicio", href: base }, { texto: "Notificaciones" }] })}
    <section class="notificaciones">
      <h1 class="titulo-pagina">Notificaciones</h1>
      ${unica ? `<p class="nota">Solo de <strong>${esc(unica.name)}</strong> · <a href="${base}/notificaciones">Ver todas</a></p>` : ""}
      ${unica && soyDm ? `<details class="tarjeta escribir-grupo"><summary>Escribir al grupo</summary>
        <form id="form-aviso" class="formulario">
          <label>Título <input name="titulo" required maxlength="80" placeholder="Ej. La sesión del sábado empieza a las 6"></label>
          <label>Detalle (opcional) <textarea name="texto" rows="2" maxlength="500"></textarea></label>
          <button class="btn btn-primario" type="submit">Enviar a todos</button>
        </form></details>` : ""}
      ${htmlFiltros("notif", [["", "Todo", null], ["para_ti", "Para ti", nuevosPT || null], ["campana", "Campañas", nuevosC || null]])}
      <section data-seccion-filtrable="notif"><h2 class="notif-seccion tono-ti">Para ti</h2>
      <div class="notif-lista">
        ${sinVer.map(n => `<article class="notif tono-ti nueva" ${atributosFiltro("notif", ["para_ti"], `astra ${n.titulo} ${n.texto}`)}>
          <header><span class="notif-origen">Astra · Novedades</span></header>
          <p class="notif-titulo">${esc(n.titulo)}</p><p class="notif-texto">${esc(n.texto)}</p></article>`).join("")}
        ${paraTi.slice(0, 40).map(tarjeta).join("")}
      </div></section>
      <section data-seccion-filtrable="notif"><h2 class="notif-seccion tono-campana">En tus campañas</h2>
      <div class="notif-lista notif-filas">${deCampana.slice(0, 60).map(fila).join("")}</div></section>
      ${!filas.length && !sinVer.length ? `<p class="nota">Nada nuevo por ahora. Aquí llegan las subidas de nivel, los mensajes del DM, las recompensas, los préstamos y lo que espera tu respuesta.</p>` : ""}
    </section>`;

  activarFiltros(vista, filtros);
  vista.querySelectorAll("[data-aprobar-solicitud]").forEach(b => activarAprobar(b.parentElement, b.dataset.cid, soyDm));
  vista.querySelectorAll("[data-asistir]").forEach(b => {
    b.onclick = () => conCarga(b, async () => {
      const i = campanas.findIndex(c => c.id === b.dataset.cid);
      const ses = sesiones[i].find(x => x.id === b.dataset.sesion);
      const propias = (await hojasDeCampana(b.dataset.cid)).filter(h => h.status === "activo" && h.ownerUid === yo && h.mode !== "pnj");
      await responderSesion(b.dataset.cid, ses, b.dataset.asistir, propias);
      toast(b.dataset.asistir === "si" ? "¡Nos vemos en la mesa!" : "Respuesta enviada al DM");
      estado.render();
    });
  });
  const form = vista.querySelector("#form-aviso");
  if (form) form.onsubmit = (ev) => {
    ev.preventDefault();
    const d = new FormData(form);
    conCarga(form.querySelector("button"), async () => {
      await enviarAviso(unica.id, { tipo: "dm", titulo: d.get("titulo").trim(), texto: d.get("texto").trim(), para: "todos" });
      toast("Aviso enviado al grupo");
      estado.render();
    });
  };
  // Shown = read (except what still waits for an answer); news seen.
  campanas.forEach((c, i) => marcarLeidos(c.id, avisos[i].filter(a => !esperando(i, a))).catch(e => console.warn(e)));
  if (sinVer.length) marcarNovedadesVistas(novedades);
  iniciarCampana(perfil);
  for (const c of campanas) escuchar(collection(db, "campaigns", c.id, "avisos"), () => refrescarVista(vista), (l) => l.map(a => a.id));
}
