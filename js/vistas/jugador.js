// Player profile: home (characters placeholder, my campaigns, join with code, my requests) and the join page.
import { htmlImportar, montarImportar } from "./importar.js?v=202612092040";
import { estado, tienePerfil } from "../estado.js?v=202612092040";
import {
  misCampanasJugador, misSolicitudes, leerInvitacion, enviarSolicitud, salirDeCampana, cambiarPerfil
} from "../datos.js?v=202612092040";
import { misPersonajes, enviarACampana, leerPersonaje, estadoEnCampanas, hojasAsignadasA, misEntregas, aceptarEntrega, rechazarEntrega, textoAsignacion, hojasDeCampana } from "../personajes.js?v=202612092040";
import { ultimosPj } from "./campana.js?v=202612092040";
import { htmlBarraSecciones } from "./navegacion.js?v=202612092040";
import { nivelesPendientes } from "../subida.js?v=202612092040";
import { calcular } from "../reglas.js?v=202612092040";
import { misAvisos, sinLeer } from "../avisos.js?v=202612092040";
import { db, doc, collection, query, where } from "../firebase.js?v=202612092040";
import { escuchar, refrescarVista } from "../vivo.js?v=202612092040";
import { cargarSrd } from "../srd.js?v=202612092040";
import { esc, toast, conCarga, cargando, fecha, mensajeError } from "../ui.js?v=202612092040";

const ESTADOS = {
  pendiente: { texto: "Pendiente", clase: "pendiente" },
  aprobada: { texto: "Aprobada", clase: "ok" },
  rechazada: { texto: "Rechazada", clase: "mal" },
  desconocido: { texto: "—", clase: "" }
};

// Section pages of the player (A3): "personajes" (the character grid, create, import, PNJ offers) and "campanas"
// (join with a code, my requests, my campaigns). The home itself is vistaInicioPerfil.
export async function vistaInicioJugador(vista, seccion = "personajes") {
  cargando(vista);
  let campanas, solicitudes, personajes, srd, noLeidos = {}, asignadas = [], entregas = [];
  try {
    [campanas, solicitudes, personajes, srd] = await Promise.all([misCampanasJugador(), misSolicitudes(), misPersonajes(), cargarSrd()]);
    // Campaign copies (with their sheet) and the unread notices of each campaign.
    const copias = await Promise.all(personajes.map(p => estadoEnCampanas(p)));
    personajes = personajes.map((p, i) => ({ ...p, copias: copias[i] }));
    const avisos = await Promise.all(campanas.map(c => misAvisos(c.id, false).catch(() => [])));
    noLeidos = Object.fromEntries(campanas.map((c, i) => [c.id, sinLeer(avisos[i]).length]));
    // Characters I play without owning them (loans, companions) and PNJ the DM offers me for good.
    const [porCampana, ofertas] = await Promise.all([
      Promise.all(campanas.map(c => hojasAsignadasA(c.id).catch(() => []))),
      Promise.all(campanas.map(c => misEntregas(c.id).catch(() => [])))]);
    const conCompanero = await Promise.all(campanas.map((c, i) => porCampana[i].some(h => h.asignacion === "acompanante") ? hojasDeCampana(c.id).catch(() => []) : []));
    asignadas = campanas.flatMap((c, i) => porCampana[i].filter(h => h.status === "activo")
      .map(h => ({ ...h, campaignId: c.id, campaignName: c.name, etiqueta: textoAsignacion(h, conCompanero[i]) })));
    entregas = campanas.flatMap((c, i) => ofertas[i].map(e => ({ ...e, campana: c })));
  } catch (e) {
    vista.innerHTML = `<p class="error">${esc(mensajeError(e))}</p>`;
    return;
  }
  // Live: approvals, rejections and campaigns joined or left show up without reloading.
  escuchar(query(collection(db, "campaigns"), where("memberUids", "array-contains", estado.user.uid)), () => refrescarVista(vista),
    (lista) => lista.map(c => [c.id, c.name, c.description]));
  for (const s of solicitudes) {
    escuchar(doc(db, "campaigns", s.campaignId, "requests", s.requestId), () => refrescarVista(vista), (x) => x?.status ?? null);
  }
  // Live: a level-up, a DM approval or a new notice updates the cards.
  for (const p of personajes) for (const c of p.copias) {
    escuchar(doc(db, "campaigns", c.campaignId, "sheets", c.sheetId), () => refrescarVista(vista),
      (x) => [x?.status ?? null, x?.sheet?.identidad?.nivel ?? null, JSON.stringify(x?.sheet?.elecciones?.porNivel || {})]);
  }
  for (const c of campanas) {
    escuchar(collection(db, "campaigns", c.id, "avisos"), () => refrescarVista(vista), (l) => l.map(a => [a.id, (a.leidoPor || []).length]));
    // a loan or a companion given or taken back
    escuchar(query(collection(db, "campaigns", c.id, "sheets"), where("jugadorUid", "==", estado.user.uid)), () => refrescarVista(vista),
      (l) => l.map(h => [h.id, h.status, h.asignacion]));
  }
  const idsMiembro = new Set(campanas.map(c => c.id));
  const visibles = solicitudes.filter(s => !(s.status === "aprobada" && (s.type === "nuevo_personaje" || idsMiembro.has(s.campaignId))));

  const personajesHtml = `
    <section class="tarjeta destacada">
      <header class="encabezado">
        <h2>Mis personajes</h2>
        <button id="abrir-importar" class="btn">Importar</button>
        <a href="#/jugador/crear" class="btn btn-primario">+ Crear personaje</a>
      </header>
      ${htmlImportar()}
      ${entregas.length ? `<div class="ofertas-pj">${entregas.map(e => `<section class="franja-asignacion" data-entrega="${esc(e.campana.id)}/${esc(e.id)}">
        <p><strong>El DM de ${esc(e.campana.name)} te ofrece a ${esc(e.nombrePj)}</strong><br><small>Si aceptas, será tu personaje: tu Principal en esa campaña y un original nuevo en Mis personajes.</small></p>
        <div class="acciones"><button class="btn btn-chico btn-primario" data-aceptar-entrega>Aceptar</button><button class="btn btn-chico" data-rechazar-entrega>Rechazar</button></div>
      </section>`).join("")}</div>` : ""}
      ${personajes.length || asignadas.length ? htmlCuadricula(srd, personajes, noLeidos, asignadas, campanas) : `<p>Aún no tienes personajes. El creador te guía paso a paso, aunque sea tu primera vez jugando.</p>`}
    </section>`;
  const campanasHtml = `
    <div class="columnas">
      <section class="tarjeta">
        <h2>Unirse a una campaña</h2>
        <form id="form-codigo" class="formulario en-linea">
          <input name="codigo" required maxlength="6" minlength="6" placeholder="Código de 6 letras"
                 autocomplete="off" spellcheck="false" class="entrada-codigo">
          <button class="btn btn-primario" type="submit">Buscar</button>
        </form>
        ${visibles.length ? `
          <h3>Mis solicitudes</h3>
          <ul class="lista">
            ${visibles.map(s => {
              const e = s.status === "aprobada"
                ? { texto: "Ya no eres miembro", clase: "" }
                : (ESTADOS[s.status] || ESTADOS.desconocido);
              return `<li>
                <div><strong>${esc(s.campaignName)}</strong><small>${s.type === "nuevo_personaje" ? `Personaje: ${esc(s.characterName || "")}` : "Unirme"} · DM: ${esc(s.dmName || "—")} · ${esc(fecha(s.createdAt))}</small></div>
                <span class="estado ${e.clase}">${esc(e.texto)}</span>
              </li>`;
            }).join("")}
          </ul>` : ""}
      </section>

      <section class="tarjeta">
        <h2>Mis campañas</h2>
        ${campanas.length ? `<ul class="lista">
          ${campanas.map(c => `
            <li data-id="${esc(c.id)}">
              <a class="enlace-campana" href="#/jugador/c/${esc(c.id)}/ir/cronica"><strong>${esc(c.name)}</strong><small>DM: ${esc(c.dmName || "—")} · ${c.memberUids.length} jugadores</small></a>
              <button class="btn salir">Salir</button>
            </li>`).join("")}
        </ul>` : `<p class="nota">Aún no estás en ninguna campaña. Pídele a tu DM el código de invitación.</p>`}
      </section>
    </div>`;
  const esPj = seccion === "personajes";
  vista.innerHTML = `<div class="con-barra"><h1 class="titulo-pagina">${esPj ? "Personajes" : "Campañas"}</h1>${esPj ? personajesHtml : campanasHtml}</div>
    ${htmlBarraSecciones("player", seccion)}`;

  if (esPj) {
    activarFiltros(vista);
    montarImportar(vista, srd, { perfil: "player", abrir: vista.querySelector("#abrir-importar"), destino: (id) => `#/jugador/p/${id}` });
  }
  vista.querySelectorAll("[data-entrega]").forEach(el => {
    const [cid, eid] = el.dataset.entrega.split("/");
    const e = entregas.find(x => x.campana.id === cid && x.id === eid);
    el.querySelector("[data-aceptar-entrega]").onclick = (ev) => conCarga(ev.currentTarget, async () => {
      await aceptarEntrega(e.campana, e);
      toast(`${e.nombrePj} ahora es tuyo`);
      location.hash = `#/jugador/c/${cid}/h/${e.sheetId}`;
    });
    el.querySelector("[data-rechazar-entrega]").onclick = (ev) => conCarga(ev.currentTarget, async () => {
      await rechazarEntrega(cid, e);
      toast("Oferta rechazada");
      estado.render();
    });
  });
  const form = vista.querySelector("#form-codigo");
  if (form) form.onsubmit = (ev) => {
    ev.preventDefault();
    const codigo = new FormData(form).get("codigo").trim().toUpperCase();
    location.hash = `#/unirse/${codigo}`;
  };

  vista.querySelectorAll("li[data-id] .salir").forEach(boton => {
    boton.onclick = () => {
      const c = campanas.find(x => x.id === boton.closest("li").dataset.id);
      if (!confirm(`¿Salir de "${c.name}"? Para volver necesitarás un código y la aprobación del DM.`)) return;
      conCarga(boton, async () => {
        await salirDeCampana(c.id);
        toast(`Saliste de ${c.name}`);
        estado.render();
      });
    };
  });
}

export async function vistaUnirse(vista, codigo) {
  cargando(vista, "Buscando la campaña…");
  let invitacion;
  try {
    invitacion = await leerInvitacion(codigo);
  } catch (e) {
    vista.innerHTML = `<p class="error">${esc(mensajeError(e))}</p>`;
    return;
  }

  if (!invitacion || !invitacion.active) {
    vista.innerHTML = `
      <section class="tarjeta angosta">
        <h1>Código no válido</h1>
        <p>El código <strong>${esc(codigo.toUpperCase())}</strong> no existe o ya no está activo. Pídele a tu DM uno nuevo.</p>
        <a href="#/jugador" class="btn">Volver</a>
      </section>`;
    return;
  }

  const necesitaPerfil = !tienePerfil("player");
  // "¿Con quién juegas?": one of my characters (sent with the request: the DM approves both at once), a new one, or later
  const [mios, srd] = await Promise.all([necesitaPerfil ? [] : misPersonajes().catch(() => []), cargarSrd().catch(() => null)]);
  const libres = mios.filter(p => !(p.campaigns || []).some(x => x.campaignId === invitacion.campaignId));
  vista.innerHTML = `
    <section class="tarjeta angosta">
      <p class="sub">Invitación a la campaña</p>
      <h1>${esc(invitacion.campaignName)}</h1>
      <p>DM: <strong>${esc(invitacion.dmName || "—")}</strong></p>
      ${necesitaPerfil ? `<p class="nota">Se activará tu perfil de Jugador para enviar la solicitud.</p>` : ""}
      <form id="form-unirse" class="formulario">
        <fieldset class="elegir-personaje"><legend>¿Con quién juegas?</legend>
          ${libres.map((p, i) => `<label class="opcion-tarjeta"><input type="radio" name="con" value="${esc(p.id)}" ${i === 0 ? "checked" : ""}>
            <span><strong>${esc(p.sheet.historia.nombre || "Sin nombre")}</strong>
            <small>${esc(srd?.clases[p.sheet.identidad.clase]?.nombre || "")} · nivel ${p.sheet.identidad.nivel}</small></span></label>`).join("")}
          <label class="opcion-tarjeta"><input type="radio" name="con" value="nuevo" ${libres.length ? "" : "checked"}>
            <span><strong>Crear uno nuevo</strong><small>Abre el creador; al guardarlo se envía a la campaña.</small></span></label>
          <label class="opcion-tarjeta"><input type="radio" name="con" value="despues">
            <span><strong>Decidir después</strong><small>Te unes y envías un personaje cuando quieras.</small></span></label>
        </fieldset>
        <p class="nota">El DM revisará tu solicitud${libres.length ? " y tu personaje; al aprobarlo entras a la campaña con él" : ""}.</p>
        <div class="acciones">
          <button id="enviar" type="submit" class="btn btn-primario">Solicitar unirme</button>
          <a href="#/jugador" class="btn">Cancelar</a>
        </div>
      </form>
    </section>`;

  const form = vista.querySelector("#form-unirse");
  form.onsubmit = (ev) => {
    ev.preventDefault();
    const con = new FormData(form).get("con") || "despues";
    const personaje = libres.find(p => p.id === con);
    conCarga(vista.querySelector("#enviar"), async () => {
      if (estado.usuario.activeProfile !== "player" || necesitaPerfil) await cambiarPerfil("player");
      const resultado = await enviarSolicitud(invitacion, personaje ? personaje.sheet.historia.nombre || "" : "");
      const campana = { id: invitacion.campaignId, name: invitacion.campaignName, dmName: invitacion.dmName || "" };
      if (resultado === "ya_miembro" && !personaje && con !== "nuevo") { toast("Ya eres parte de esta campaña."); location.hash = "#/jugador/campanas"; return; }
      if (personaje) {
        await enviarACampana(personaje, campana);
        toast(`Solicitud enviada con ${personaje.sheet.historia.nombre}. Tu DM revisará los dos.`);
        location.hash = "#/jugador/campanas";
      } else if (con === "nuevo") {
        sessionStorage.setItem("astra:crearPara", JSON.stringify(campana));
        toast("Solicitud enviada. Ahora crea a tu personaje: al guardarlo se enviará a la campaña.");
        location.hash = "#/jugador/crear";
      } else {
        toast({ enviada: "Solicitud enviada. Tu DM la verá en su bandeja.", ya_pendiente: "Ya tienes una solicitud pendiente para esta campaña.", ya_miembro: "Ya eres parte de esta campaña." }[resultado]);
        location.hash = "#/jugador/campanas";
      }
    });
  };
}

// ---------- "Mis personajes": one card per copy (personal original and each campaign copy) ----------
const TIPOS_COPIA = {
  activo: { texto: "Campaña", clase: "etiqueta-campana", filtro: "campana" },
  pendiente: { texto: "Esperando al DM", clase: "etiqueta-espera", filtro: "campana" },
  rechazado: { texto: "Rechazado", clase: "etiqueta-rechazo", filtro: "campana" },
  desconocido: { texto: "Campaña", clase: "etiqueta-personal", filtro: "campana" }
};

// Option B: sections per campaign (the one opened last first), then the personal originals; "Por personaje" groups the
// copies under each character instead.
function htmlCuadricula(srd, personajes, noLeidos, asignadas = [], campanas = []) {
  const ultimos = ultimosPj();
  const porCampana = new Map(); // cid -> { nombre, tarjetas: [{ sid, html, nombre }] }
  const porPersonaje = [];
  const seccion = (cid, nombre) => porCampana.get(cid) || porCampana.set(cid, { nombre, tarjetas: [] }).get(cid);
  const avisosDe = (cid) => noLeidos[cid] || 0;
  const extrasDe = (cid, hoja, jugable) => {
    const pend = jugable ? nivelesPendientes(srd, hoja).length : 0;
    const n = jugable ? avisosDe(cid) : 0;
    return [pend ? `<span class="aviso-tarjeta pendiente">Mejoras de nivel pendientes</span>` : "",
      n ? `<span class="aviso-tarjeta">${n} aviso${n === 1 ? "" : "s"} nuevo${n === 1 ? "" : "s"}</span>` : ""];
  };
  const orden = [...personajes].sort((a, b) => (a.sheet.historia.nombre || "").localeCompare(b.sheet.historia.nombre || ""));
  for (const p of orden) {
    const nombre = p.sheet.historia.nombre || "Sin nombre";
    const grupo = [];
    for (const c of p.copias) {
      const t = TIPOS_COPIA[c.status] || TIPOS_COPIA.desconocido;
      const hoja = c.sheet || p.sheet;
      const jugable = c.status === "activo" && c.sheet;
      const datos = { href: jugable ? `#/jugador/c/${c.campaignId}/h/${c.sheetId}` : `#/jugador/p/${p.id}`, etiqueta: t, nombre, hoja, color: c.color,
        extras: extrasDe(c.campaignId, hoja, jugable), reciente: ultimos[c.campaignId]?.sid === c.sheetId };
      seccion(c.campaignId, c.campaignName).tarjetas.push({ nombre, html: tarjetaCopia(srd, { ...datos, lugar: "" }) });
      grupo.push(tarjetaCopia(srd, { ...datos, lugar: c.campaignName }));
    }
    const n = p.copias.length;
    const original = tarjetaCopia(srd, { href: `#/jugador/p/${p.id}`, etiqueta: { texto: "Personal", clase: "etiqueta-personal" },
      nombre, hoja: p.sheet, lugar: n ? `Original · ${n} copia${n === 1 ? "" : "s"}` : "Original · sin campaña", extras: [] });
    seccion("", "Personales").tarjetas.push({ nombre, html: original });
    porPersonaje.push(`<p class="grupo-nombre">${esc(nombre)}</p>${grupo.join("")}${original}`);
  }
  for (const h of asignadas) {
    const datos = { href: `#/jugador/c/${h.campaignId}/h/${h.id}`, etiqueta: { texto: h.asignacion === "acompanante" ? "Acompañante" : "Préstamo", clase: "etiqueta-prestamo" },
      nombre: h.name || "Sin nombre", hoja: h.sheet, extras: extrasDe(h.campaignId, h.sheet, h.asignacion === "acompanante"), reciente: ultimos[h.campaignId]?.sid === h.id };
    seccion(h.campaignId, h.campaignName).tarjetas.push({ nombre: datos.nombre, html: tarjetaCopia(srd, { ...datos, lugar: h.etiqueta }) });
    porPersonaje.push(`<p class="grupo-nombre">${esc(datos.nombre)}</p>${tarjetaCopia(srd, { ...datos, lugar: `${h.campaignName} · ${h.etiqueta}` })}`);
  }
  // campaigns: the one opened last first, then by name; personal originals at the end
  const claves = [...porCampana.keys()].filter(k => k).sort((a, b) => (ultimos[b]?.t || 0) - (ultimos[a]?.t || 0)
    || porCampana.get(a).nombre.localeCompare(porCampana.get(b).nombre));
  if (porCampana.has("")) claves.push("");
  const vistaCampanas = claves.map((k, i) => {
    const sec = porCampana.get(k);
    const nota = k && i === 0 && ultimos[k] ? "última abierta" : !k ? "originales" : "";
    return `<p class="seccion-campana"><span>${esc(sec.nombre)}</span>${nota ? `<small>${nota}</small>` : ""}</p>${sec.tarjetas.map(t => t.html).join("")}`;
  }).join("");
  return `<div class="filtros" role="group" aria-label="Ordenar personajes">
      <button class="filtro activo" data-filtro="campana" aria-pressed="true">Por campaña</button>
      <button class="filtro" data-filtro="personaje" aria-pressed="false">Por personaje</button>
    </div>
    <div class="rejilla-personajes cuadricula" data-vista="campana">${vistaCampanas}</div>
    <div class="rejilla-personajes cuadricula agrupada" data-vista="personaje" hidden>${porPersonaje.join("")}</div>`;
}

function tarjetaCopia(srd, { href, etiqueta, nombre, hoja, lugar, extras, reciente = false, color = null }) {
  const clase = srd.clases[hoja.identidad.clase];
  let sub = "";
  try { sub = calcular(srd, hoja).subclase?.nombre || ""; } catch { /* old or custom sheets */ }
  return `<a class="tarjeta-pj tarjeta-pj-enlace ${Number.isInteger(color) ? `con-color color-pj-${color}` : ""} ${reciente ? "reciente" : ""}" href="${esc(href)}">
    <span class="etiqueta ${etiqueta.clase}">${esc(etiqueta.texto)}</span>
    <strong class="nombre-pj">${esc(nombre)}</strong>
    <small>${esc(clase?.nombre || "")} ${hoja.identidad.nivel}${sub ? ` · ${esc(sub)}` : ""}</small>
    <small class="lugar">${esc(lugar || "")}</small>
    ${extras.join("")}
  </a>`;
}

function activarFiltros(vista) {
  const botones = vista.querySelectorAll("[data-filtro]");
  botones.forEach(b => b.addEventListener("click", () => {
    botones.forEach(x => { x.classList.toggle("activo", x === b); x.setAttribute("aria-pressed", x === b); });
    vista.querySelectorAll("[data-vista]").forEach(el => { el.hidden = el.dataset.vista !== b.dataset.filtro; });
  }));
}
