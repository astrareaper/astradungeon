// Campaign space: the bar fixed to the bottom of the screen and the shared pieces of its sections
// (notices list, party cards). Players: Hoja · Grupo · Convoy · Combate · Avisos. DM: Grupo · Jugadores · Convoy · Combate · Avisos · Campaña.
import { esc, fecha, toast, conCarga } from "../ui.js?v=202612091814";
import { calcular } from "../reglas.js?v=202612091814";
import { misAvisos, sinLeer, marcarLeidos } from "../avisos.js?v=202612091814";
import { db, collection } from "../firebase.js?v=202612091814";
import { escuchar } from "../vivo.js?v=202612091814";
import { envios, solicitudes, tratos, pendientesPara, aceptarAutomaticos, resolverSolicitud } from "../convoy.js?v=202612091814";
import { loJuega, textoAsignacion } from "../personajes.js?v=202612091814";

const ICONOS = {
  hoja: `<path d="M11 5 H25 L31 11 V35 H11 Z M25 5 V11 H31 M16 18 H26 M16 23 H26 M16 28 H22"/>`,
  grupo: `<path d="M15 19 A5.5 5.5 0 1 1 15.01 19 Z M27.5 20 A4.5 4.5 0 1 1 27.51 20 Z M5 34 C5 27 9 23.5 15 23.5 C21 23.5 25 27 25 34 M25.5 24.5 C26.3 24.2 27 24 27.8 24 C32 24 35 27 35 32"/>`,
  avisos: `<path d="M20 6 C14 6 11 10 11 16 V23 L8 28 H32 L29 23 V16 C29 10 26 6 20 6 Z M16 31 C16 34 18 35 20 35 C22 35 24 34 24 31"/>`,
  convoy: `<path d="M7 17 H33 V33 H7 Z M7 17 C7 10.5 11 7.5 20 7.5 C29 7.5 33 10.5 33 17 M7 23 H33 M17.5 20.5 H22.5 V26 H17.5 Z"/>`,
  jugadores: `<path d="M8 12 H32 V30 H8 Z M8 12 L20 22 L32 12"/>`,
  campana: `<path d="M20 4.5 L29.11 32.5 L5.26 15.2 L34.74 15.2 L10.89 32.5 Z"/>`,
  combate: `<path d="M8 8 L26 26 M8 8 H13 M8 8 V13 M23 29 L29 23 M26 26 L32 32 M32 8 L14 26 M32 8 H27 M32 8 V13 M11 23 L17 29 M14 26 L8 32"/>`
};
const icono = (n) => `<svg viewBox="0 0 40 40" aria-hidden="true">${ICONOS[n]}</svg>`;

// Bottom bar. `pestanas`: [{ id, texto, icono, href, cuenta }]; `activa`: the id of the current one.
export function htmlBarra(pestanas, activa) {
  return `<nav class="barra-campana" aria-label="Secciones de la campaña">${pestanas.map(p => `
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
    { id: "combate", texto: "Combate", icono: "combate", href: `${base}/combate` },
    { id: "avisos", texto: "Avisos", icono: "avisos", href: `${base}/avisos`, cuenta: noLeidos }
  ];
}

export function pestanasDM(cid, noLeidos = 0, solicitudes = 0) {
  const base = `#/dm/c/${cid}`;
  return [
    { id: "grupo", texto: "Grupo", icono: "grupo", href: base },
    { id: "jugadores", texto: "Jugadores", icono: "jugadores", href: `${base}/jugadores`, cuenta: solicitudes },
    { id: "convoy", texto: "Convoy", icono: "convoy", href: `${base}/convoy` },
    { id: "combate", texto: "Combate", icono: "combate", href: `${base}/combate` },
    { id: "avisos", texto: "Avisos", icono: "avisos", href: `${base}/avisos`, cuenta: noLeidos },
    { id: "campana", texto: "Campaña", icono: "campana", href: `${base}/campana` }
  ];
}

// Keeps the bell's counter up to date while the campaign is open.
export function vigilarAvisos(vista, cid, soyDm) {
  escuchar(collection(db, "campaigns", cid, "avisos"), async () => {
    const n = sinLeer(await misAvisos(cid, soyDm)).length;
    const el = vista.querySelector('[data-pestana-campana="avisos"] .cuenta-barra');
    if (el) { el.textContent = n || ""; el.hidden = !n; }
  }, (l) => l.map(a => [a.id, (a.leidoPor || []).length]));
}

// Keeps the Convoy tab's counter (things to accept, requests to approve, trades to answer) up to date, and players
// receive automatically what an approved request of theirs sent them.
export function vigilarConvoy(vista, cid, soyDm) {
  const pintar = async () => {
    try {
      const [e, s, t] = await Promise.all([envios(cid), solicitudes(cid), tratos(cid)]);
      const n = pendientesPara(e, s, soyDm, t).total;
      const el = vista.querySelector('[data-pestana-campana="convoy"] .cuenta-barra');
      if (el) { el.textContent = n || ""; el.hidden = !n; }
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
export function htmlSelectorPj(mias, actual, href, miUid = null) {
  if (mias.length < 2) return "";
  return `<nav class="selector-pj" aria-label="Cambiar de personaje">${ordenGrupo(mias).map(h => {
    const extra = !h.jugadorUid ? "" : h.asignacion === "acompanante" ? "acompañante" : h.mode === "pnj" ? "préstamo"
      : h.ownerUid === miUid ? `lo cubre ${h.jugadorNombre || ""}` : `cubriendo a ${h.ownerName || ""}`;
    return `<a class="chip-pj ${h.id === actual ? "activo" : ""}" href="${esc(href(h))}" ${h.id === actual ? 'aria-current="true"' : ""}>
      <span class="inicial-pj" aria-hidden="true">${esc((h.name || "?").trim().charAt(0).toUpperCase())}</span>
      <span>${esc(h.name)}${h.id === actual ? ` · Nv ${h.sheet?.identidad?.nivel || 1}` : ""}</span>${extra ? `<span class="etiqueta-chip">${esc(extra)}</span>` : ""}</a>`;
  }).join("")}</nav>`;
}

// Party cards: one per active sheet. `enlace(h)` gives where a card leads (or null for none).
export function htmlTarjetasGrupo(srd, hojas, { miUid = null, enlace = () => null, acciones = () => "" } = {}) {
  if (!hojas.length) return `<p class="nota">Aún no hay personajes aprobados en esta campaña.</p>`;
  return `<div class="rejilla-personajes">${ordenGrupo(hojas).map(h => {
    const r = calcular(srd, h.sheet);
    const clase = srd.clases[h.sheet.identidad.clase];
    const pg = h.sheet.estado?.pg ?? r.pgMax;
    const pct = Math.max(0, Math.min(100, Math.round(100 * pg / r.pgMax)));
    const href = enlace(h);
    const cuerpo = `
      <div class="tarjeta-pj-cabeza"><strong>${esc(h.name)}</strong>${etiquetasGrupo(h, hojas, miUid)}</div>
      <small>${esc(clase?.nombre || "")} ${r.nivel}${r.subclase ? ` · ${esc(r.subclase.nombre)}` : ""}</small>
      <small>${lineaQuien(h, hojas)}</small>
      <progress class="barra-pg ${pct <= 25 ? "critica" : pct <= 50 ? "herida" : ""}" max="${r.pgMax}" value="${Math.max(0, pg)}" aria-label="Puntos de golpe ${pg} de ${r.pgMax}"></progress>
      <div class="datos-pj"><span>PG <strong>${pg}/${r.pgMax}</strong></span><span>CA <strong>${r.ca}</strong></span><span>Perc. <strong>${r.percepcionPasiva}</strong></span></div>
      ${h.sheet.estado?.concentracion ? `<small class="concentrando">Concentrando: ${esc(h.sheet.estado.concentracion.nombre)}${h.sheet.estado.concentracion.salvacion ? ` · salvación CD ${h.sheet.estado.concentracion.salvacion} pendiente` : ""}</small>` : ""}`;
    return `<div class="tarjeta-pj ${h.asignacion === "acompanante" ? "acompanante" : ""}">${href ? `<a href="${esc(href)}" class="tarjeta-pj-enlace">${cuerpo}</a>` : cuerpo}${acciones(h, r)}</div>`;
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
