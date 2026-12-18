// Player: character detail page (sheet + actions: send to campaign, copy, delete).
import { coloresDeCampana, ocupados } from "../colores.js?v=202612180009";
import { montarModoLibre } from "./modoLibre.js?v=202612180009";
import { htmlSegmentos, activarSegmentos } from "./segmentos.js?v=202612180009";
import { cargarSrd } from "../srd.js?v=202612180009";
import { leerPersonaje, enviarACampana, eliminarPersonaje, copiarPersonaje, estadoEnCampanas, quitarCampanaDeLista, guardarPersonaje, leerHojaCampana, guardarHojaCampana, hojasDeCampana,
  controlDe, loJuega, textoAsignacion, liberarHoja, marcarDisponibilidad, ponerColor } from "../personajes.js?v=202612180009";
import { misCampanasJugador, leerCampana, salirDeCampana, sesionesDe, momentosDe } from "../datos.js?v=202612180009";
import { misAvisos, sinLeer, enviarAviso } from "../avisos.js?v=202612180009";
import { htmlBarra, pestanasJugador, vigilarAvisos, vigilarConvoy, htmlAvisos, htmlTarjetasGrupo, aprobables, activarAprobar, htmlSelectorPj, recordarPj, htmlCabeceraCampana, htmlSelectorColor } from "./campana.js?v=202612180009";
import { htmlNav, NOMBRE_SECCION, cambiarCampanaJugador, cambiarPersonaje, recordarVisita } from "./navegacion.js?v=202612180009";
import { htmlCronica, activarCronica, limpiarCoberturas, firmaSesiones } from "./cronica.js?v=202612180009";
import { infoXp } from "./experiencia.js?v=202612180009";
import { montarConvoy } from "./convoy.js?v=202612180009";
import { tratos, pedirVenta } from "../convoy.js?v=202612180009";
import { montarHojaJugable, htmlHoja, activarPestanas } from "./hoja.js?v=202612180009";
import { nivelesPendientes } from "../subida.js?v=202612180009";
import { esc, toast, conCarga, cargando, mensajeError } from "../ui.js?v=202612180009";
import { descargarPersonaje, htmlImportar, montarImportar } from "./importar.js?v=202612180009";
import { htmlCombateJugador, montarCombateJugador, vigilarCombate } from "./combate.js?v=202612180009";
import { estado, nombreEnPerfil } from "../estado.js?v=202612180009";
const nombreYo = () => nombreEnPerfil("player");
import { db, doc, collection, query, where } from "../firebase.js?v=202612180009";
import { escuchar, refrescarVista } from "../vivo.js?v=202612180009";

const ESTADOS = { pendiente: ["Esperando al DM", "pendiente"], activo: ["Aprobado", "ok"], rechazado: ["Rechazado", "mal"], desconocido: ["—", ""] };

export async function vistaPersonaje(vista, id) {
  cargando(vista);
  let srd, p, campanas, enCampanas;
  try {
    [srd, p, campanas] = await Promise.all([cargarSrd(), leerPersonaje(id), misCampanasJugador()]);
    if (!p) { vista.innerHTML = `<p class="error">Este personaje no existe.</p><a href="#/jugador" class="btn">Volver</a>`; return; }
    enCampanas = await estadoEnCampanas(p);
  } catch (e) {
    vista.innerHTML = `<p class="error">${esc(mensajeError(e))}</p><a href="#/jugador" class="btn">Volver</a>`;
    return;
  }
  // Live: the DM approving or rejecting a campaign copy updates the status here.
  for (const c of p.campaigns || []) {
    escuchar(doc(db, "campaigns", c.campaignId, "sheets", c.sheetId), () => refrescarVista(vista),
      (x) => [x?.status ?? null, x?.sheet?.identidad?.nivel ?? null, JSON.stringify(x?.sheet?.elecciones?.porNivel || {})]);
  }
  const disponibles = campanas.filter(c => !(p.campaigns || []).some(x => x.campaignId === c.id));

  // Campaign sheets the DM levelled up that still have choices to make (the assistant lives on the campaign sheet).
  const conSubida = enCampanas.filter(c => c.status === "activo" && c.sheet).map(c => ({ ...c, pend: nivelesPendientes(srd, c.sheet) })).filter(c => c.pend.length);
  vista.innerHTML = `
    ${(recordarVisita("player", location.hash, p.name || p.sheet?.historia?.nombre || "Personaje"), "")}${htmlNav({ atras: { href: "#/jugador/personajes", texto: "Personajes" }, ruta: [{ texto: "Personajes", href: "#/jugador/personajes" }, { texto: p.name || p.sheet?.historia?.nombre || "Personaje" }], extra: await cambiarPersonaje(p.id, "player") })}
    <header class="cabecera-campana"><span class="etiqueta etiqueta-personal">Personal</span><span class="sub">Tu original. Envíalo a una campaña, cópialo o edítalo con libertad.</span></header>
    ${conSubida.map(c => `<section class="tarjeta aviso-subida">
      <p><strong>¡Subiste de nivel en ${esc(c.campaignName)}!</strong> Tienes elecciones pendientes del nivel ${c.pend.join(", ")}.</p>
      <a class="btn btn-primario" href="#/jugador/c/${esc(c.campaignId)}/h/${esc(c.sheetId)}">Elegir mejoras</a>
    </section>`).join("")}
    ${htmlSegmentos([["hoja", "Hoja"], ["editar", "Editar"], ["campanas", "Campañas"]])}
    <div data-segmento="hoja">${p.modoLibre ? `<p class="nota franja-libre">Modo libre activo: sus herramientas están en <strong>Editar</strong>.</p>` : ""}<div id="hoja"></div></div>
    <div data-segmento="campanas">
    <section class="tarjeta">
      <h2>Campañas</h2>
      ${enCampanas.length ? `<ul class="lista">${enCampanas.map(c => {
        const [texto, clase] = ESTADOS[c.status] || ESTADOS.desconocido;
        return `<li data-cid="${esc(c.campaignId)}"><div><strong>${c.status === "activo" ? `<a href="#/jugador/c/${esc(c.campaignId)}/h/${esc(c.sheetId)}">${esc(c.campaignName)}</a>` : esc(c.campaignName)}</strong><small>Principal</small></div>
          <div class="acciones"><span class="estado ${clase}">${texto}</span>${c.status === "rechazado" ? `<button class="btn btn-chico quitar">Quitar</button>` : ""}</div></li>`;
      }).join("")}</ul>` : `<p class="nota">Este personaje aún no está en ninguna campaña.</p>`}
      ${disponibles.length ? `<form id="form-enviar" class="formulario en-linea">
        <select name="campana">${disponibles.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("")}</select>
        <button class="btn btn-primario" type="submit">Enviar al DM</button>
      </form><p class="nota">Tu DM revisará la hoja y podrá añadir rasgos especiales según tu historia.</p>`
      : campanas.length ? "" : `<p class="nota">Únete a una campaña con el código de tu DM para poder enviarle este personaje.</p>`}
    </section>
    </div>
    <div data-segmento="editar">
    <section class="tarjeta">
      <h2>Editar el original</h2>
      <p class="nota">Este es tu original: aquí cambias lo que quieras. Las copias de cada campaña son aparte y no se tocan desde aquí.</p>
      <div id="modo-libre"></div>
      <div class="acciones">
        <button id="copiar" class="btn">Copiar personaje</button>
        <button id="exportar" class="btn">Exportar JSON</button>
        <button id="eliminar" class="btn btn-peligro">Eliminar</button>
      </div>
    </section>
    </div>`;
  activarSegmentos(vista, `p:${p.id}`);
  montarModoLibre(vista.querySelector("#modo-libre"), { personaje: p, srd, perfil: "player" });
  montarHojaJugable(vista.querySelector("#hoja"), srd, p.sheet, (hoja) => guardarPersonaje(p.id, hoja), toast);
  vista.querySelector("#exportar").onclick = (ev) => conCarga(ev.currentTarget, async () => {
    const fresco = await leerPersonaje(p.id); // the sheet as saved now, with the latest changes
    descargarPersonaje(fresco.sheet);
  });

  vista.querySelector("#form-enviar")?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const c = disponibles.find(x => x.id === new FormData(ev.target).get("campana"));
    conCarga(ev.target.querySelector("button"), async () => {
      await enviarACampana(p, c);
      toast(`Enviado a ${c.name}. Tu DM lo verá en sus solicitudes.`);
      estado.render();
    });
  });
  vista.querySelectorAll("li[data-cid] .quitar").forEach(bt => {
    bt.onclick = () => conCarga(bt, async () => { await quitarCampanaDeLista(p, bt.closest("li").dataset.cid); estado.render(); });
  });
  vista.querySelector("#copiar").onclick = (ev) => conCarga(ev.currentTarget, async () => {
    const nuevo = await copiarPersonaje(p);
    toast("Copia creada");
    location.hash = `#/jugador/p/${nuevo}`;
  });
  vista.querySelector("#eliminar").onclick = (ev) => {
    if (!confirm(`¿Eliminar a ${p.sheet.historia.nombre || "este personaje"}? No se puede deshacer.`)) return;
    conCarga(ev.currentTarget, async () => {
      await eliminarPersonaje(p);
      toast("Personaje eliminado");
      location.hash = "#/jugador";
    });
  };
}

// Player: campaign space for one character (bottom bar: Hoja · Grupo · Convoy · Avisos).
let colorPendienteDe = null;
document.addEventListener("change", (ev) => {
  if (!ev.target.closest?.("#form-color-pendiente") || !colorPendienteDe) return;
  guardarColorPendiente(Number(ev.target.value));
});
document.addEventListener("click", (ev) => { if (ev.target.closest?.("#color-ok") && colorPendienteDe) guardarColorPendiente(colorPendienteDe.actual); });
function guardarColorPendiente(color) {
  const { cid, sid } = colorPendienteDe;
  ponerColor(cid, sid, color).then(() => { toast("Color guardado"); estado.render(); }).catch(e => toast(mensajeError(e), "error"));
}

export async function vistaHojaCampanaJugador(vista, cid, sid, seccion = "hoja") {
  cargando(vista);
  let srd, h, c, avisos, hojas;
  try {
    [srd, h, c, avisos, hojas] = await Promise.all([cargarSrd(), leerHojaCampana(cid, sid), leerCampana(cid), misAvisos(cid, false), hojasDeCampana(cid)]);
    if (!h || !c) throw new Error("No encontramos esta hoja.");
  } catch (e) {
    vista.innerHTML = `<p class="error">${esc(mensajeError(e))}</p><a href="#/jugador" class="btn">Volver</a>`;
    return;
  }
  const yo = estado.user.uid;
  const activas = hojas.filter(x => x.status === "activo");
  // The characters I play here: my own, loans and companions (the switch at the top).
  // my own characters someone covers for me while I'm absent stay in the switch (read-only until I come back)
  const cubierta = (x) => x.ownerUid === yo && x.mode !== "pnj" && x.jugadorUid && x.jugadorUid !== yo;
  const mias = activas.filter(x => loJuega(x, yo) || cubierta(x));
  // my own characters here (not loans): "Que me cubran" marks them; after the session they go back as they were
  const propias = activas.filter(x => x.ownerUid === yo && x.mode !== "pnj");
  limpiarCoberturas(cid, () => sesionesDe(cid), propias).catch(e => console.warn(e));
  if (!loJuega(h, yo) && !cubierta(h)) {
    const otra = mias[0];
    vista.innerHTML = `<section class="tarjeta angosta"><h1>Este personaje ya no está contigo</h1>
      <p>${esc(h.name)} volvió con ${h.mode === "pnj" ? "el DM" : esc(h.ownerName || "su dueño")}.</p>
      <div class="acciones">${otra ? `<a class="btn btn-primario" href="#/jugador/c/${esc(cid)}/h/${esc(otra.id)}">Ir a ${esc(otra.name)}</a>` : ""}<a href="#/jugador/personajes" class="btn">Mis personajes</a></div></section>`;
    escuchar(doc(db, "campaigns", cid, "sheets", sid), () => refrescarVista(vista), (x) => x?.jugadorUid ?? null);
    return;
  }
  recordarPj(cid, sid);
  const sufijo = seccion === "hoja" ? "" : `/${seccion}`;
  const colores = coloresDeCampana(activas);
  const selector = htmlSelectorPj(mias, sid, (x) => `#/jugador/c/${cid}/h/${x.id}${sufijo}`, yo, colores);
  const barra = htmlBarra(pestanasJugador(cid, sid, seccion === "avisos" ? 0 : sinLeer(avisos).length), seccion);
  const enAjustes = seccion === "ajustes";
  const base = `#/jugador/c/${cid}/h/${sid}`;
  const cabecera = `${htmlCabeceraCampana({ etiqueta: "Campaña", nombre: c.name, ajustes: `${base}/ajustes`, activo: enAjustes, tituloAjustes: "Mi personaje en esta campaña",
    atras: enAjustes ? { href: base, texto: c.name } : { href: "#/jugador/campanas", texto: "Campañas" },
    ruta: [{ texto: "Campañas", href: "#/jugador/campanas" }, { texto: c.name, href: base }, { texto: NOMBRE_SECCION[seccion] || "Hoja" }],
    cambiar: await cambiarCampanaJugador(cid, seccion) })}${selector}
    ${h.colorPendiente && h.ownerUid === yo && seccion !== "ajustes" ? `<section class="tarjeta aviso-color color-pj-${colores[sid]}">
      <h2>Tu color ya lo usa alguien</h2><p class="nota">El color de tu perfil está ocupado en ${esc(c.name)}. Te dimos uno libre; elige el que prefieras.</p>
      <form id="form-color-pendiente">${htmlSelectorColor(colores[sid], ocupados(activas, sid), { nombre: "colorPend" })}</form>
      <button class="btn btn-chico" type="button" id="color-ok">Me quedo con este</button></section>` : ""}`;
  recordarVisita("player", location.hash, `${c.name} · ${h.name} · ${NOMBRE_SECCION[seccion] || "Hoja"}`);
  // Loans, companions or a new character given to me change the switch.
  escuchar(collection(db, "campaigns", cid, "sheets"), () => refrescarVista(vista),
    (l) => l.filter(x => x.status === "activo" && (loJuega(x, yo) || cubierta(x))).map(x => [x.id, x.asignacion || "", x.name]).sort().join("|"));

  // the profile colour was taken when the DM approved: pick one (or keep the free one given); one listener for the page
  colorPendienteDe = { cid, sid, actual: colores[sid] };
  // A fight going on shows a quiet banner on every tab (the order is in the Combate tab; actions happen at the table).
  const misIds = new Set(mias.map(x => x.id));
  const banda = () => vigilarCombate(vista, cid, misIds, `#/jugador/c/${cid}/h/${sid}/combate`);
  if (seccion === "combate") {
    vista.innerHTML = `${cabecera}<div class="con-barra">${htmlCombateJugador()}</div>${barra}`;
    montarCombateJugador(vista, cid, misIds);
    vigilarAvisos(vista, cid, false);
    vigilarConvoy(vista, cid, false);
    return;
  }
  if (seccion === "grupo") {
    vista.innerHTML = `${cabecera}<section class="con-barra"><h2>Grupo</h2>
      ${htmlTarjetasGrupo(srd, activas, { miUid: yo, enlace: (x) => loJuega(x, yo) ? `#/jugador/c/${cid}/h/${x.id}/grupo` : null })}</section>${barra}`;
    escuchar(collection(db, "campaigns", cid, "sheets"), () => refrescarVista(vista), (l) => l.map(x => [x.id, x.status, x.sheet?.estado, x.sheet?.identidad]));
    vigilarAvisos(vista, cid, false);
    vigilarConvoy(vista, cid, false);
    banda();
    return;
  }
  if ((seccion === "convoy" || seccion === "comercio") && cubierta(h)) {
    vista.innerHTML = `${cabecera}<section class="tarjeta con-barra"><h2>Convoy</h2><p class="nota">Mientras faltas, ${esc(h.jugadorNombre || "quien te cubre")} usa el convoy con ${esc(h.name)}. Marca "Juego yo" en su hoja para volver.</p></section>${barra}`;
    vigilarAvisos(vista, cid, false);
    return;
  }
  if (seccion === "convoy" || seccion === "comercio") {
    vista.innerHTML = `${cabecera}<div id="convoy" class="con-barra"></div>${barra}`;
    await montarConvoy(vista, vista.querySelector("#convoy"), { cid, c, srd, soyDm: false, miHoja: h, hojas: activas, comercio: seccion === "comercio" });
    vigilarAvisos(vista, cid, false);
    vigilarConvoy(vista, cid, false);
    banda();
    return;
  }
  if (seccion === "cronica") {
    const [sesiones, momentos] = await Promise.all([sesionesDe(cid).catch(() => []), momentosDe(cid, false).catch(() => [])]);
    vista.innerHTML = `${cabecera}<div class="con-barra">${htmlCronica(c, { soyDm: false, sesiones, momentos })}</div>${barra}`;
    activarCronica(vista, c, false, { sesiones, misHojas: propias, momentos });
    escuchar(query(collection(db, "campaigns", cid, "momentos"), where("secreto", "==", false)), () => refrescarVista(vista), (l) => l.map(m => [m.id, m.titulo, m.destacado]));
    escuchar(doc(db, "campaigns", cid), () => refrescarVista(vista), (x) => x && { mesa: x.mesa, ultimaVez: x.ultimaVez?.texto, d: x.description });
    escuchar(collection(db, "campaigns", cid, "sesiones"), () => refrescarVista(vista), firmaSesiones);
    vigilarConvoy(vista, cid, false);
    banda();
    return;
  }
  if (seccion === "avisos") {
    const porAprobar = await aprobables(cid, false);
    vista.innerHTML = `${cabecera}<section class="con-barra"><h2>Avisos</h2>${await htmlAvisos(cid, avisos, { convoyHref: `#/jugador/c/${cid}/h/${sid}/convoy`, porAprobar })}</section>${barra}`;
    activarAprobar(vista, cid, false);
    escuchar(collection(db, "campaigns", cid, "avisos"), () => refrescarVista(vista), (l) => l.map(a => a.id));
    vigilarConvoy(vista, cid, false);
    banda();
    return;
  }

  if (seccion === "ajustes") {
    const prestadaA = h.jugadorUid === yo && h.ownerUid !== yo;
    vista.innerHTML = `${cabecera}<div class="con-barra">
      <h2 class="titulo-ajustes">${esc(h.name)} en ${esc(c.name)}</h2>
      <section class="tarjeta color-pj-${colores[sid]}"><h2>Tu color</h2>
        <p class="nota">Se ve en tu ficha del combate, en Grupo y en la cabecera de tu hoja. Los que ya usa alguien salen apagados.</p>
        <form id="form-color">${htmlSelectorColor(colores[sid], ocupados(activas, sid))}</form></section>
      ${!prestadaA && h.mode !== "pnj" ? htmlDisponibilidad(h) : ""}
      ${prestadaA ? `<section class="tarjeta"><h2>Este personaje no es tuyo</h2><p class="nota">${esc(textoAsignacion(h, activas))}</p>
        <button class="btn" id="devolver-ajustes">Devolver a ${esc(h.name)}</button></section>` : ""}
      <section class="tarjeta"><h2>Salir de la campaña</h2>
        <p class="nota">Dejas de ver la campaña y sus hojas. Para volver necesitarás un código y la aprobación del DM. Tus personajes personales no se tocan.</p>
        <button class="btn btn-peligro" id="salir-campana">Salir de ${esc(c.name)}</button></section>
    </div>${barra}`;
    activarDisponibilidad(vista, cid, h, sid);
    vista.querySelector("#form-color").addEventListener("change", (ev) => {
      const color = Number(ev.target.value);
      ponerColor(cid, sid, color).then(() => { toast("Color guardado"); estado.render(); }).catch(e => toast(mensajeError(e), "error"));
    });
    vista.querySelector("#devolver-ajustes")?.addEventListener("click", (ev) => {
      if (!confirm(`¿Devolver a ${h.name}?`)) return;
      conCarga(ev.currentTarget, async () => { await liberarHoja(cid, sid); toast(`Devolviste a ${h.name}`); location.hash = "#/jugador"; });
    });
    vista.querySelector("#salir-campana").addEventListener("click", (ev) => {
      if (!confirm(`¿Salir de "${c.name}"? Para volver necesitarás un código y la aprobación del DM.`)) return;
      conCarga(ev.currentTarget, async () => { await salirDeCampana(cid); toast(`Saliste de ${c.name}`); location.hash = "#/jugador"; });
    });
    vigilarAvisos(vista, cid, false);
    vigilarConvoy(vista, cid, false);
    return;
  }
  if (cubierta(h)) { // someone covers for me: I only see the sheet and can come back ("Juego yo")
    vista.innerHTML = `${cabecera}${htmlDisponibilidad(h)}
      <div id="hoja" class="con-barra">${htmlHoja(srd, h.sheet, { reglas: c.reglas || { carga: "libre" } })}</div>${barra}`;
    activarPestanas(vista.querySelector("#hoja"));
    activarDisponibilidad(vista, cid, h, sid);
    escuchar(doc(db, "campaigns", cid, "sheets", sid), () => refrescarVista(vista), (x) => x && { sheet: x.sheet, j: x.jugadorUid || null, d: x.disponibilidad || null });
    vigilarAvisos(vista, cid, false);
    vigilarConvoy(vista, cid, false);
    banda();
    return;
  }
  const ventasAbiertas = (await tratos(cid).catch(() => [])).filter(t => t.sentido === "venta" && t.sheetId === sid && ["pendiente", "ofertado"].includes(t.estado));
  const prestada = h.jugadorUid === yo && h.ownerUid !== yo; // a loan or a companion: someone else's character
  const eligeNivel = !prestada || h.asignacion === "acompanante";
  const franja = prestada ? `<section class="franja-asignacion">
      <p><strong>${esc(textoAsignacion(h, activas))}</strong><br><small>${h.asignacion === "acompanante"
        ? "Te lo dio el DM: lo llevas junto a tu personaje y eliges sus mejoras de nivel."
        : h.mode === "pnj" ? "Te lo prestó el DM. Lleva sus PG, recursos, oro y objetos; sus mejoras de nivel las pone el DM."
        : `Cubres a ${esc(h.ownerName || "su dueño")} mientras falta. Lleva sus PG, recursos, oro y objetos; sus mejoras de nivel las elige su dueño.`}</small></p>
      <button class="btn btn-chico" id="devolver">Devolver</button>
    </section>` : "";
  // "¿Vas a faltar?" lives in the ⚙ (only a short reminder here when the owner marked an absence)
  const disponibilidad = !prestada && h.mode !== "pnj" && h.disponibilidad
    ? `<p class="nota aviso-ausencia">${h.disponibilidad === "bloqueado" ? "Marcaste que faltas (bloqueado)." : "Marcaste que faltas y pediste que te cubran."} <a href="#/jugador/c/${esc(cid)}/h/${esc(sid)}/ajustes">Cambiar en ⚙</a></p>` : "";
  vista.innerHTML = `${cabecera}${franja}
    <p class="nota">Hoja oficial en la campaña. Puedes llevar ${prestada ? "sus" : "tus"} PG, recursos y oro y gastar consumibles${eligeNivel ? ", y elegir las mejoras al subir de nivel" : ""}; el DM ve cada cambio. Los descansos y los objetos nuevos los da el DM.</p>
    ${disponibilidad}
    <div id="hoja" class="con-barra con-color color-pj-${colores[sid]}"></div>${barra}`;
  vista.querySelector("#devolver")?.addEventListener("click", (ev) => {
    if (!confirm(`¿Devolver a ${h.name}? Ya no aparecerá entre tus personajes.`)) return;
    conCarga(ev.currentTarget, async () => {
      await liberarHoja(cid, sid);
      await enviarAviso(cid, { tipo: "personaje", titulo: `${nombreYo()} devolvió a ${h.name}`, para: h.mode === "pnj" ? ["dm"] : ["dm", h.ownerUid] }).catch(e => console.warn(e));
      toast(`Devolviste a ${h.name}`);
      const otra = mias.find(x => x.id !== sid);
      location.hash = otra ? `#/jugador/c/${cid}/h/${otra.id}` : "#/jugador";
    });
  });
  if (infoXp(c, h, activas)) escuchar(doc(db, "campaigns", cid), () => refrescarVista(vista), (x) => x && { xp: x.xpGrupo, n: x.reglas?.nivelacion });
  const jugable = montarHojaJugable(vista.querySelector("#hoja"), srd, h.sheet, (hoja, antes, motivo) => guardarHojaCampana(cid, sid, hoja, antes, { rol: "player", motivo }), toast, {
    modo: "jugador",
    reglas: c.reglas || { carga: "libre" },
    xp: infoXp(c, h, activas),
    enlaceConvoy: `#/jugador/c/${cid}/h/${sid}/convoy`,
    enVenta: new Set(ventasAbiertas.map(t => t.objeto.id)),
    alVender: async (objeto, nota) => {
      try {
        await pedirVenta(cid, { sid, uid: controlDe(h), nombre: h.name }, objeto, nota);
        toast("Pediste una oferta a tu DM. La verás en el Convoy.");
        estado.render();
      } catch (e) { toast(mensajeError(e), "error"); }
    },
    alSubirOro: (n, motivo) => enviarAviso(cid, { tipo: "oro", titulo: `${h.name} sumó ${n} PO`, texto: motivo, para: "dm", enlace: `#/dm/c/${cid}/h/${sid}` }).catch(e => console.warn(e)),
    alQuitarPropio: (o, motivo) => enviarAviso(cid, { tipo: "objeto", titulo: `${h.name} quitó un objeto propio: ${o.nombre || o.def?.nombre || "sin nombre"}`, texto: motivo, para: "dm", enlace: `#/dm/c/${cid}/ajustes/objetos` }).catch(e => console.warn(e)),
    subidaPermitida: eligeNivel,
    alElegirNivel: (n) => enviarAviso(cid, { tipo: "nivel", titulo: `${h.name} eligió sus mejoras de nivel ${n}`, para: "dm", enlace: `#/dm/c/${cid}/h/${sid}` }).catch(e => console.warn(e))
  });
  // Live: changes made by the DM show up right away.
  escuchar(doc(db, "campaigns", cid, "sheets", sid), (nueva) => {
    if (!nueva) return refrescarVista(vista);
    // who plays it or the owner's availability changed: the banners above the sheet change
    if ((nueva.jugadorUid || null) !== (h.jugadorUid || null) || (nueva.disponibilidad || null) !== (h.disponibilidad || null)) return refrescarVista(vista);
    if (jugable.recibir(nueva.sheet)) toast(prestada ? "La hoja cambió" : "Tu DM actualizó la hoja");
  }, (x) => x && { sheet: x.sheet, status: x.status, j: x.jugadorUid || null, d: x.disponibilidad || null });
  // a sale answered or closed changes the "En venta" marks
  escuchar(collection(db, "campaigns", cid, "tratos"), () => refrescarVista(vista),
    (l) => l.filter(t => t.sheetId === sid && t.sentido === "venta").map(t => [t.id, t.estado]));
  vigilarAvisos(vista, cid, false);
  vigilarConvoy(vista, cid, false);
    banda();
}

// "¿Vas a faltar?" on the owner's campaign sheet: Juego yo / Falto · bloqueado / Falto · cúbranme.
const OPCIONES_DISPONIBLE = [[null, "Juego yo"], ["bloqueado", "Falto · bloqueado"], ["cubranme", "Falto · cúbranme"]];
function htmlDisponibilidad(h) {
  const actual = h.disponibilidad || null;
  return `<section class="tarjeta disponibilidad">
      <strong>¿Vas a faltar?</strong>
      <div class="filtros" role="group" aria-label="Disponibilidad">${OPCIONES_DISPONIBLE.map(([v, t]) => `<button class="filtro ${actual === v ? "activo" : ""}" data-disponibilidad="${v || ""}" aria-pressed="${actual === v}">${t}</button>`).join("")}</div>
      <p class="nota">${actual === "bloqueado" ? "Nadie usará a tu personaje mientras faltas."
        : actual === "cubranme" ? (h.jugadorUid ? `Lo lleva ${esc(h.jugadorNombre || "otro jugador")} mientras faltas. Al marcar "Juego yo" vuelve contigo.` : "Tu DM puede prestárselo a otro jugador mientras faltas.")
        : "Si no vas a estar, bloquéalo o pide que alguien te cubra."}</p>
    </section>`;
}
function activarDisponibilidad(vista, cid, h, sid) {
  vista.querySelectorAll("[data-disponibilidad]").forEach(b => b.addEventListener("click", () => conCarga(b, async () => {
    const valor = b.dataset.disponibilidad || null;
    if ((h.disponibilidad || null) === valor) return;
    await marcarDisponibilidad(cid, h, valor);
    const textos = { bloqueado: `${h.name} no estará (bloqueado)`, cubranme: `${h.name} no estará: pide que alguien lo cubra` };
    await enviarAviso(cid, { tipo: "personaje", titulo: textos[valor] || `${h.name} vuelve a jugar`,
      texto: valor === "cubranme" ? "Puedes prestárselo a otro jugador desde su hoja." : "",
      para: h.jugadorUid && valor !== "cubranme" ? ["dm", h.jugadorUid] : ["dm"], enlace: `#/dm/c/${cid}/h/${sid}` }).catch(e => console.warn(e));
    toast(textos[valor] ? "Listo: tu DM ya lo sabe" : "Vuelves a llevar a tu personaje");
    estado.render();
  })));
}
