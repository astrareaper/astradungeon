// Campaign space: the bar fixed to the bottom of the screen and the shared pieces of its sections
// (notices list, party cards). The bar is for playing: Players: Hoja · Grupo · Convoy · Comercio · Combate.
// DM: Grupo · Convoy · Comercio · Combate (notices live in the bell of the top bar since A4). Settings live behind the ⚙ in the campaign header (`htmlCabeceraCampana`).
import { esc, fecha, toast, conCarga } from "../ui.js?v=202612100150";
import { calcular } from "../reglas.js?v=202612100150";
import { misAvisos, sinLeer, marcarLeidos } from "../avisos.js?v=202612100150";
import { db, collection } from "../firebase.js?v=202612100150";
import { escuchar } from "../vivo.js?v=202612100150";
import { envios, solicitudes, tratos, pendientesPara, aceptarAutomaticos, resolverSolicitud } from "../convoy.js?v=202612100150";
import { PALETA_PJ, coloresDeCampana } from "../colores.js?v=202612100150";
import { loJuega, textoAsignacion, hojasDeCampana } from "../personajes.js?v=202612100150";
import { htmlNav, NOMBRE_SECCION } from "./navegacion.js?v=202612100150";
import { svgClase } from "./iconosClase.js?v=202612100150";
import { estado } from "../estado.js?v=202612100150";

const ICONOS = {
  hoja: `<path d="M11 5 H25 L31 11 V35 H11 Z M25 5 V11 H31 M16 18 H26 M16 23 H26 M16 28 H22"/>`,
  grupo: `<path d="M15 19 A5.5 5.5 0 1 1 15.01 19 Z M27.5 20 A4.5 4.5 0 1 1 27.51 20 Z M5 34 C5 27 9 23.5 15 23.5 C21 23.5 25 27 25 34 M25.5 24.5 C26.3 24.2 27 24 27.8 24 C32 24 35 27 35 32"/>`,
  avisos: `<path d="M20 6 C14 6 11 10 11 16 V23 L8 28 H32 L29 23 V16 C29 10 26 6 20 6 Z M16 31 C16 34 18 35 20 35 C22 35 24 34 24 31"/>`,
  convoy: `<path d="M7 17 H33 V33 H7 Z M7 17 C7 10.5 11 7.5 20 7.5 C29 7.5 33 10.5 33 17 M7 23 H33 M17.5 20.5 H22.5 V26 H17.5 Z"/>`,
  jugadores: `<path d="M8 12 H32 V30 H8 Z M8 12 L20 22 L32 12"/>`,
  campana: `<path d="M20 4.5 L29.11 32.5 L5.26 15.2 L34.74 15.2 L10.89 32.5 Z"/>`,
  comercio: `<path d="M9 14 H31 L29 34 H11 Z M15 14 V11 A5 5 0 0 1 25 11 V14 M16 21 A4 4 0 0 0 24 21"/>`,
  ajustes: `<path d="M20 9 A11 11 0 1 0 20.01 9 Z M20 16 A4 4 0 1 0 20.01 16 Z M20 3 V9 M20 31 V37 M3 20 H9 M31 20 H37 M8 8 L12.2 12.2 M27.8 27.8 L32 32 M32 8 L27.8 12.2 M12.2 27.8 L8 32"/>`,
  cronica: `<path d="M10 5 H26 L31 10 V35 H10 Z M15 15 H26 M15 21 H26 M15 27 H22"/>`,
  personajes: `<path d="M20 19 A6.5 6.5 0 1 1 20.01 19 Z M8 35 C9 28 14 24.5 20 24.5 C26 24.5 31 28 32 35"/>`,
  bandera: `<path d="M9 35 V6 M9 7 H28 L24 13 L28 19 H9"/>`,
  biblioteca: `<path d="M7 7 H14 V34 H7 Z M16 7 H23 V34 H16 Z M25.5 8.5 L31.5 7 L35.5 32.5 L29.5 34 Z M7 13 H14 M16 13 H23"/>`,
  combate: `<path d="M8 8 L26 26 M8 8 H13 M8 8 V13 M23 29 L29 23 M26 26 L32 32 M32 8 L14 26 M32 8 H27 M32 8 V13 M11 23 L17 29 M14 26 L8 32"/>`
};
export const icono = (n) => `<svg viewBox="0 0 40 40" aria-hidden="true">${ICONOS[n]}</svg>`;

// Bottom bar. `pestanas`: [{ id, texto, icono, href, cuenta }]; `activa`: the id of the current one.
export function htmlBarra(pestanas, activa, etiqueta = "Secciones de la campaña") {
  return `<nav class="barra-campana" aria-label="${esc(etiqueta)}">${pestanas.map(p => `
    <a href="${esc(p.href)}" class="${p.id === activa ? "activa" : ""}" ${p.id === activa ? 'aria-current="page"' : ""} data-pestana-campana="${esc(p.id)}">
      <span class="icono-barra">${icono(p.icono)}<span class="cuenta-barra" ${p.cuenta ? "" : "hidden"}>${p.cuenta || ""}</span></span>
      <span>${esc(p.texto)}</span>
    </a>`).join("")}</nav>`;
}

export function pestanasJugador(cid, sid, noLeidos = 0) {
  const base = `#/jugador/c/${cid}/h/${sid}`;
  return [
    { id: "hoja", texto: "Hoja", icono: "hoja", href: base },
    { id: "grupo", texto: "Grupo", icono: "grupo", href: `${base}/grupo` },
    { id: "convoy", texto: "Convoy", icono: "convoy", href: `${base}/convoy` },
    { id: "comercio", texto: "Comercio", icono: "comercio", href: `${base}/comercio` },
    { id: "combate", texto: "Combate", icono: "combate", href: `${base}/combate` },
    { id: "cronica", texto: "Crónica", icono: "cronica", href: `${base}/cronica` }
  ];
}

// DM: the campaign opens on its Crónica (front page); Grupo has its own route since A5.
export function pestanasDM(cid, noLeidos = 0) {
  const base = `#/dm/c/${cid}`;
  return [
    { id: "cronica", texto: "Crónica", icono: "cronica", href: base },
    { id: "grupo", texto: "Grupo", icono: "grupo", href: `${base}/grupo` },
    { id: "convoy", texto: "Convoy", icono: "convoy", href: `${base}/convoy` },
    { id: "comercio", texto: "Comercio", icono: "comercio", href: `${base}/comercio` },
    { id: "combate", texto: "Combate", icono: "combate", href: `${base}/combate` }
  ];
}

// Campaign header (A2): a navigation row (‹ to the campaigns, breadcrumb, ⚙) and the title row with ⇄ to jump to another
// campaign. The ⚙ opens the DM's campaign settings (players and invite, rules, storages, data) or the player's
// "Mi personaje en esta campaña" (colour, "¿Vas a faltar?", leaving). `cuenta`: badge (join requests for the DM).
export function htmlCabeceraCampana({ etiqueta, nombre, ajustes, cuenta = 0, activo = false, tituloAjustes = "Ajustes de la campaña",
  atras = null, ruta = null, cambiar = "" }) {
  const engrane = `<a class="boton-ajustes ${activo ? "activo" : ""}" href="${esc(ajustes)}" aria-label="${esc(tituloAjustes)}${cuenta ? ` (${cuenta} pendientes)` : ""}" title="${esc(tituloAjustes)}" data-ajustes>
      <span class="icono-barra">${icono("ajustes")}<span class="cuenta-barra" ${cuenta ? "" : "hidden"}>${cuenta || ""}</span></span></a>`;
  return `<header class="cabecera-campana con-ajustes">
    ${htmlNav({ atras, ruta: ruta || [{ texto: nombre }], extra: engrane })}
    <div class="fila-titulo"><div><span class="etiqueta etiqueta-campana">${esc(etiqueta)}</span><h1>${esc(nombre)}</h1></div>${cambiar}</div>
  </header>`;
}

// Player: open a campaign without knowing the sheet (⇄ links): the character last played there, else the first one I play.
export async function irACampanaJugador(vista, cid, seccion = "hoja") {
  const yo = estado.user.uid;
  const mias = (await hojasDeCampana(cid)).filter(x => x.status === "activo" && (loJuega(x, yo) || (x.ownerUid === yo && x.mode !== "pnj")));
  const ultimo = ultimosPj()[cid]?.sid;
  const h = mias.find(x => x.id === ultimo) || mias[0];
  if (!h) {
    vista.innerHTML = `<section class="tarjeta angosta"><h1>Aún no juegas aquí</h1>
      <p>No tienes un personaje activo en esta campaña. Si lo enviaste, espera a que el DM lo apruebe.</p>
      <a href="#/jugador" class="btn">Volver</a></section>`;
    return;
  }
  const sec = NOMBRE_SECCION[seccion] && seccion !== "hoja" ? `/${seccion}` : "";
  location.replace(`#/jugador/c/${cid}/h/${h.id}${sec}`);
}

// The campaign bell moved to the top bar (A4, js/notificaciones.js); kept so older callers still work.
export function vigilarAvisos() {}

// Keeps the Convoy tab's counter (things to accept, requests to approve) and the Comercio tab's (trades to answer) up to date, and players
// receive automatically what an approved request of theirs sent them.
export function vigilarConvoy(vista, cid, soyDm) {
  const pintar = async () => {
    try {
      const [e, s, t] = await Promise.all([envios(cid), solicitudes(cid), tratos(cid)]);
      const n = pendientesPara(e, s, soyDm, []).total;
      const nt = pendientesPara([], [], soyDm, t).total;
      const poner = (id, v) => { const el = vista.querySelector(`[data-pestana-campana="${id}"] .cuenta-barra`); if (el) { el.textContent = v || ""; el.hidden = !v; } };
      poner("convoy", n);
      poner("comercio", nt);
    } catch (err) { console.warn(err); }
  };
  const recibir = () => { if (!soyDm) aceptarAutomaticos(cid).catch(err => console.warn(err)); };
  pintar();
  recibir();
  escuchar(collection(db, "campaigns", cid, "envios"), () => { pintar(); recibir(); }, (l) => l.map(x => [x.id, x.estado]));
  escuchar(collection(db, "campaigns", cid, "solicitudes"), pintar, (l) => l.map(x => [x.id, x.estado]));
  escuchar(collection(db, "campaigns", cid, "tratos"), pintar, (l) => l.map(x => [x.id, x.estado]));
}

// Request ids this person can approve right now (pending and not their own).
export async function aprobables(cid, soyDm) {
  return new Set(pendientesPara([], await solicitudes(cid), soyDm).porAprobar.map(s => s.id));
}

// Quick "Aprobar" buttons on request notices.
export function activarAprobar(raiz, cid, soyDm) {
  raiz.querySelectorAll("[data-aprobar-solicitud]").forEach(b => {
    b.onclick = () => conCarga(b, async () => {
      const s = (await solicitudes(cid)).find(x => x.id === b.dataset.aprobarSolicitud);
      if (!s || s.estado !== "pendiente") throw new Error("Esta solicitud ya se resolvió.");
      await resolverSolicitud(cid, s, true, soyDm ? "dm" : "player");
      toast("Aprobado");
      b.replaceWith(Object.assign(document.createElement("span"), { className: "estado ok", textContent: "Aprobado" }));
    });
  });
}

// Notices section. Marks everything as read once shown.
// `convoyHref`: where "convoy" links lead for this person; `porAprobar`: ids of requests they can approve.
export async function htmlAvisos(cid, avisos, { convoyHref = "", porAprobar = new Set() } = {}) {
  const nuevos = new Set(sinLeer(avisos).map(a => a.id));
  marcarLeidos(cid, avisos).catch(e => console.warn(e));
  if (!avisos.length) return `<p class="nota">Aún no hay avisos. Aquí aparecerán las subidas de nivel, los mensajes del DM, las recompensas y los movimientos del convoy.</p>`;
  return `<ul class="lista avisos-lista">${avisos.slice(0, 60).map(a => `
    <li class="${nuevos.has(a.id) ? "nuevo" : ""}">
      <div><strong>${esc(a.titulo)}</strong>${a.texto ? `<p>${esc(a.texto)}</p>` : ""}
        <small>${esc(a.deNombre || "")} · ${esc(fecha(a.creado))}</small></div>
      <div class="acciones">
        ${a.solicitudId && porAprobar.has(a.solicitudId) ? `<button class="btn btn-chico btn-primario" data-aprobar-solicitud="${esc(a.solicitudId)}">Aprobar</button>` : ""}
        ${a.enlace === "convoy" && a.tipo === "comercio" ? (convoyHref ? `<a class="btn btn-chico" href="${esc(convoyHref.replace(/\/convoy$/, "/comercio"))}">Ver comercio</a>` : "")
          : a.enlace === "convoy" ? (convoyHref ? `<a class="btn btn-chico" href="${esc(convoyHref)}">Ver convoy</a>` : "")
          : a.enlace ? `<a class="btn btn-chico" href="${esc(a.enlace)}">Abrir</a>` : ""}
      </div>
    </li>`).join("")}</ul>`;
}

// Companions go right after the character they go with.
export function ordenGrupo(hojas) {
  const ids = new Set(hojas.map(h => h.id));
  const base = hojas.filter(h => !(h.asignacion === "acompanante" && ids.has(h.acompanaA)));
  return base.flatMap(h => [h, ...hojas.filter(x => x.asignacion === "acompanante" && x.acompanaA === h.id)]);
}

// Tags of a party card: PNJ / Tú, absence, who plays it.
function etiquetasGrupo(h, hojas, miUid) {
  const t = [];
  if (h.caido) t.push(`<span class="etiqueta etiqueta-caido">Caído</span>`);
  if (h.mode === "pnj") t.push(`<span class="etiqueta etiqueta-pnj">PNJ</span>`);
  if (miUid && loJuega(h, miUid)) t.push(`<span class="etiqueta etiqueta-tu">Tú</span>`);
  if (h.disponibilidad === "bloqueado") t.push(`<span class="etiqueta etiqueta-ausente">Ausente</span>`);
  if (h.disponibilidad === "cubranme") t.push(`<span class="etiqueta etiqueta-cubrir">${h.jugadorUid ? "Ausente" : "Cúbranme"}</span>`);
  return t.join("");
}
function lineaQuien(h, hojas) {
  if (h.jugadorUid) {
    const que = textoAsignacion(h, hojas);
    return h.asignacion === "acompanante" ? `${esc(que)} · lo lleva ${esc(h.jugadorNombre || "")}`
      : h.mode === "pnj" ? `Del DM · lo lleva ${esc(h.jugadorNombre || "")}` : `${esc(h.ownerName || "")} · lo cubre ${esc(h.jugadorNombre || "")}`;
  }
  return h.mode === "pnj" ? "Del DM" : esc(h.ownerName || "");
}

// Character switch (option A): one chip per active character I play in this campaign; hidden with only one.
// `href(h)` gives where each chip leads (same section of the campaign).
export function htmlSelectorPj(mias, actual, href, miUid = null, colores = {}) {
  if (mias.length < 2) return "";
  return `<nav class="selector-pj" aria-label="Cambiar de personaje">${ordenGrupo(mias).map(h => {
    const extra = !h.jugadorUid ? "" : h.asignacion === "acompanante" ? "acompañante" : h.mode === "pnj" ? "préstamo"
      : h.ownerUid === miUid ? `lo cubre ${h.jugadorNombre || ""}` : `cubriendo a ${h.ownerName || ""}`;
    return `<a class="chip-pj ${colores[h.id] != null ? `con-color color-pj-${colores[h.id]}` : ""} ${h.id === actual ? "activo" : ""}" href="${esc(href(h))}" ${h.id === actual ? 'aria-current="true"' : ""}>
      <span class="inicial-pj" aria-hidden="true">${esc((h.name || "?").trim().charAt(0).toUpperCase())}</span>
      <span>${esc(h.name)}${h.id === actual ? ` · Nv ${h.sheet?.identidad?.nivel || 1}` : ""}</span>${extra ? `<span class="etiqueta-chip">${esc(extra)}</span>` : ""}</a>`;
  }).join("")}</nav>`;
}

// Party cards: one per active sheet. `enlace(h)` gives where a card leads (or null for none).
export function htmlTarjetasGrupo(srd, hojas, { miUid = null, enlace = () => null, acciones = () => "" } = {}) {
  if (!hojas.length) return `<p class="nota">Aún no hay personajes aprobados en esta campaña.</p>`;
  const colores = coloresDeCampana(hojas);
  return `<div class="rejilla-personajes rejilla-grupo">${ordenGrupo(hojas).map(h => {
    const r = calcular(srd, h.sheet);
    const clase = srd.clases[h.sheet.identidad.clase];
    const pg = h.sheet.estado?.pg ?? r.pgMax;
    const pct = Math.max(0, Math.min(100, Math.round(100 * pg / r.pgMax)));
    const href = enlace(h);
    const quien = lineaQuien(h, hojas);
    const est = h.sheet.estado || {};
    // A8: token in the player's colour with the class icon, HP as a big number and a bar everyone can read at a glance
    const cuerpo = `
      <span class="token token-pj" aria-hidden="true">${svgClase(h.sheet.identidad.clase)}</span>
      <div class="pj-info">
        <div class="tarjeta-pj-cabeza"><strong class="nombre-pj">${esc(h.name)}</strong>${etiquetasGrupo(h, hojas, miUid)}
          <span class="pg-num ${pct <= 25 ? "critica" : pct <= 50 ? "herida" : ""}"><strong>${pg}</strong>/${r.pgMax}${est.pgTemp ? ` <em>+${est.pgTemp}</em>` : ""}</span></div>
        <progress class="barra-pg ${pct <= 25 ? "critica" : pct <= 50 ? "herida" : ""}" max="${r.pgMax}" value="${Math.max(0, pg)}" aria-label="Puntos de golpe ${pg} de ${r.pgMax}"></progress>
        <small>${esc(clase?.nombre || "")} ${r.nivel}${r.subclase ? ` · ${esc(r.subclase.nombre)}` : ""} · CA ${r.ca} · Perc. ${r.percepcionPasiva}</small>
        ${quien ? `<small>${quien}</small>` : ""}
        ${est.concentracion ? `<small class="concentrando">Concentrando: ${esc(est.concentracion.nombre)}${est.concentracion.salvacion ? ` · salvación CD ${est.concentracion.salvacion} pendiente` : ""}</small>` : ""}
      </div>`;
    return `<div class="tarjeta-pj con-color color-pj-${colores[h.id]} ${h.asignacion === "acompanante" ? "acompanante" : ""} ${h.caido ? "caido" : ""}">${href ? `<a href="${esc(href)}" class="tarjeta-pj-enlace">${cuerpo}</a>` : `<div class="tarjeta-pj-enlace">${cuerpo}</div>`}${acciones(h, r)}</div>`;
  }).join("")}</div>`;
}

// The character last opened in each campaign (this device): the switch and "Mis personajes" put it first.
const CLAVE_ULTIMO = "astra:ultimoPj";
export function recordarPj(cid, sid) {
  try {
    const todo = JSON.parse(localStorage.getItem(CLAVE_ULTIMO) || "{}");
    todo[cid] = { sid, t: Date.now() };
    localStorage.setItem(CLAVE_ULTIMO, JSON.stringify(todo));
  } catch { /* private mode: nothing to remember */ }
}
export function ultimosPj() {
  try { return JSON.parse(localStorage.getItem(CLAVE_ULTIMO) || "{}"); } catch { return {}; }
}

// Colour picker: the 10 player colours; taken ones are greyed out with who has them (the DM may still pick them).
export function htmlSelectorColor(actual, ocupados = {}, { forzar = false, nombre = "color" } = {}) {
  return `<div class="selector-color" role="radiogroup" aria-label="Color de acento">${PALETA_PJ.map(([t], i) => {
    const de = ocupados[i];
    const bloqueado = de && !forzar && i !== actual;
    return `<label class="muestra-color color-pj-${i} ${i === actual ? "elegido" : ""} ${de ? "ocupado" : ""}" title="${esc(de ? `${t} · lo usa ${de}` : t)}">
      <input type="radio" name="${nombre}" value="${i}" ${i === actual ? "checked" : ""} ${bloqueado ? "disabled" : ""} aria-label="${esc(t)}${de ? ` (lo usa ${de})` : ""}">
      <span class="punto" aria-hidden="true"></span><small>${esc(de ? de : t)}</small></label>`;
  }).join("")}</div>`;
}
