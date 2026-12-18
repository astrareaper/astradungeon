// The home of each profile (block A3): "Continuar donde lo dejaste", one big door to the main section (DM: Campañas,
// Jugador: Personajes), two smaller ones, and a "Pendiente" list of what waits for you. The section pages
// (Personajes, Campañas, Biblioteca) hold the full lists; the bottom bar moves between them.
import { guiaInicio } from "./guia.js?v=202612172250";
import { esc, cargando, mensajeError } from "../ui.js?v=202612172250";
import { nombreEnPerfil } from "../estado.js?v=202612172250";
import { misCampanasDM, misCampanasJugador, misSolicitudes, solicitudesPendientes } from "../datos.js?v=202612172250";
import { misPersonajes, estadoEnCampanas, misEntregas } from "../personajes.js?v=202612172250";
import { misAvisos, sinLeer } from "../avisos.js?v=202612172250";
import { nivelesPendientes } from "../subida.js?v=202612172250";
import { cargarSrd } from "../srd.js?v=202612172250";
import { db, collection } from "../firebase.js?v=202612172250";
import { escuchar, refrescarVista } from "../vivo.js?v=202612172250";
import { icono } from "./campana.js?v=202612172250";
import { htmlBarraSecciones, rutasSecciones, ultimaVisita } from "./navegacion.js?v=202612172250";

const saludo = () => { const h = new Date().getHours(); return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches"; };
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

function htmlPuerta({ href, icono: ic, titulo, detalle, cuenta = 0, chips = [], grande = false }) {
  return `<a class="puerta ${grande ? "puerta-grande" : ""}" href="${esc(href)}">
    <span class="puerta-cabeza"><span class="puerta-icono">${icono(ic)}</span><span class="puerta-titulo">${esc(titulo)}</span>
      ${cuenta ? `<span class="puerta-cuenta">${cuenta}</span>` : ""}</span>
    <span class="puerta-detalle">${esc(detalle)}</span>
    ${chips.length ? `<span class="puerta-chips">${chips.map(c => `<span>${esc(c)}</span>`).join("")}</span>` : ""}
  </a>`;
}

function htmlInicio(perfil, { puertas, pendientes }) {
  const visita = ultimaVisita(perfil);
  return `<section class="inicio-perfil con-barra">
    <p class="saludo">${saludo()}, ${esc(nombreEnPerfil(perfil))}</p>
    <h1>¿A dónde vamos?</h1>
    ${visita ? `<a class="continuar" href="${esc(visita.href)}">
      <span class="punto-vivo" aria-hidden="true"></span>
      <span class="continuar-texto"><small>Continuar donde lo dejaste</small><strong>${esc(visita.texto)}</strong></span>
      <span aria-hidden="true" class="continuar-flecha">›</span></a>` : ""}
    ${htmlPuerta({ ...puertas[0], grande: true })}
    <div class="puertas-dos">${puertas.slice(1).map(htmlPuerta).join("")}</div>
    ${pendientes.length ? `<section class="pendiente" aria-label="Pendiente">
      <h2 class="etiqueta-num">Pendiente</h2>
      ${pendientes.map(p => `<a class="fila-pendiente ${p.tono || ""}" href="${esc(p.href)}"><span>${esc(p.texto)}</span><span aria-hidden="true">›</span></a>`).join("")}
    </section>` : ""}
  </section>`;
}

export async function vistaInicioPerfil(vista, perfil) {
  cargando(vista);
  const r = rutasSecciones(perfil);
  try {
    if (perfil === "dm") {
      const [campanas, personajes] = await Promise.all([misCampanasDM(), misPersonajes("dm")]);
      const [solicitudes, avisos] = await Promise.all([
        Promise.all(campanas.map(c => solicitudesPendientes(c.id).catch(() => []))),
        Promise.all(campanas.map(c => misAvisos(c.id, true).catch(() => [])))]);
      const pendientes = [];
      campanas.forEach((c, i) => {
        const n = solicitudes[i].length, a = sinLeer(avisos[i]).length;
        if (n) pendientes.push({ texto: `${plural(n, "solicitud", "solicitudes")} · ${c.name}`, href: `#/dm/c/${c.id}/ajustes/jugadores`, tono: "tono-ti" });
        if (a) pendientes.push({ texto: `${plural(a, "aviso nuevo", "avisos nuevos")} · ${c.name}`, href: `#/dm/notificaciones/${c.id}`, tono: "tono-campana" });
      });
      const totalSol = solicitudes.reduce((s, l) => s + l.length, 0);
      for (const c of campanas) escuchar(collection(db, "campaigns", c.id, "avisos"), () => refrescarVista(vista), (l) => l.map(x => [x.id, (x.leidoPor || []).length]));
      vista.innerHTML = htmlInicio("dm", {
        puertas: [
          { href: r.campanas, icono: "bandera", titulo: "Campañas", cuenta: totalSol,
            detalle: campanas.length ? `${plural(campanas.length, "campaña", "campañas")}${totalSol ? ` · ${plural(totalSol, "solicitud", "solicitudes")}` : ""}` : "Crea tu primera campaña",
            chips: campanas.slice(0, 3).map(c => `${c.name} · ${c.memberUids.length}`) },
          { href: r.personajes, icono: "personajes", titulo: "Personajes", detalle: personajes.length ? `${plural(personajes.length, "PNJ", "PNJ")} · crear, importar` : "Crea PNJ y pregenerados" },
          { href: r.biblioteca, icono: "biblioteca", titulo: "Biblioteca", detalle: "SRD, bestiario y tu homebrew" }
        ], pendientes
      }) + htmlBarraSecciones("dm", "inicio", { campanas: totalSol });
      guiaInicio("dm", { tiene: campanas.length > 0 });
      return;
    }
    const [campanas, personajes, solicitudes, srd] = await Promise.all([misCampanasJugador(), misPersonajes(), misSolicitudes(), cargarSrd()]);
    const [copias, avisos, ofertas] = await Promise.all([
      Promise.all(personajes.map(p => estadoEnCampanas(p).catch(() => []))),
      Promise.all(campanas.map(c => misAvisos(c.id, false).catch(() => []))),
      Promise.all(campanas.map(c => misEntregas(c.id).catch(() => [])))]);
    const pendientes = [];
    const subidas = copias.flat().filter(c => c.status === "activo" && c.sheet && nivelesPendientes(srd, c.sheet).length);
    for (const c of subidas) pendientes.push({ texto: `Mejoras de nivel · ${c.sheet.historia?.nombre || "tu personaje"} en ${c.campaignName}`, href: `#/jugador/c/${c.campaignId}/h/${c.sheetId}`, tono: "tono-ti" });
    campanas.forEach((c, i) => {
      if (ofertas[i].length) pendientes.push({ texto: `El DM de ${c.name} te ofrece un personaje`, href: r.personajes, tono: "tono-ti" });
      const a = sinLeer(avisos[i]).length;
      if (a) pendientes.push({ texto: `${plural(a, "aviso nuevo", "avisos nuevos")} · ${c.name}`, href: `#/jugador/notificaciones/${c.id}`, tono: "tono-campana" });
    });
    const esperando = solicitudes.filter(s => s.status === "pendiente");
    for (const s of esperando) pendientes.push({ texto: `Esperando al DM · ${s.campaignName}`, href: r.campanas });
    for (const c of campanas) escuchar(collection(db, "campaigns", c.id, "avisos"), () => refrescarVista(vista), (l) => l.map(x => [x.id, (x.leidoPor || []).length]));
    const nOfertas = ofertas.reduce((s, l) => s + l.length, 0);
    vista.innerHTML = htmlInicio("player", {
      puertas: [
        { href: r.personajes, icono: "personajes", titulo: "Personajes", cuenta: subidas.length + nOfertas,
          detalle: personajes.length ? `${plural(personajes.length, "personaje", "personajes")}${subidas.length ? ` · ${plural(subidas.length, "subida de nivel", "subidas de nivel")}` : ""}` : "Crea tu primer personaje",
          chips: personajes.slice(0, 3).map(p => `${p.name || p.sheet?.historia?.nombre || "Sin nombre"} · Nv ${p.sheet?.identidad?.nivel || 1}`) },
        { href: r.campanas, icono: "bandera", titulo: "Campañas", detalle: campanas.length ? `${plural(campanas.length, "campaña", "campañas")} · unirse con código` : "Únete con un código" },
        { href: r.biblioteca, icono: "biblioteca", titulo: "Biblioteca", detalle: "Hechizos, objetos y bestiario del SRD" }
      ], pendientes
    }) + htmlBarraSecciones("player", "inicio", { personajes: subidas.length + nOfertas });
    guiaInicio("player", { tiene: personajes.length > 0 });
  } catch (e) {
    vista.innerHTML = `<p class="error">${esc(mensajeError(e))}</p>`;
  }
}
