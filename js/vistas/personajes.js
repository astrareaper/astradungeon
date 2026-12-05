// Player: character detail page (sheet + actions: send to campaign, copy, delete).
import { cargarSrd } from "../srd.js?v=202612050349";
import { leerPersonaje, enviarACampana, eliminarPersonaje, copiarPersonaje, estadoEnCampanas, quitarCampanaDeLista, guardarPersonaje, leerHojaCampana, guardarHojaCampana, hojasDeCampana } from "../personajes.js?v=202612050349";
import { misCampanasJugador, leerCampana } from "../datos.js?v=202612050349";
import { misAvisos, sinLeer, enviarAviso } from "../avisos.js?v=202612050349";
import { htmlBarra, pestanasJugador, vigilarAvisos, vigilarConvoy, htmlAvisos, htmlTarjetasGrupo, aprobables, activarAprobar } from "./campana.js?v=202612050349";
import { montarConvoy } from "./convoy.js?v=202612050349";
import { tratos, pedirVenta } from "../convoy.js?v=202612050349";
import { montarHojaJugable } from "./hoja.js?v=202612050349";
import { nivelesPendientes } from "../subida.js?v=202612050349";
import { esc, toast, conCarga, cargando, mensajeError } from "../ui.js?v=202612050349";
import { estado } from "../estado.js?v=202612050349";
import { db, doc, collection } from "../firebase.js?v=202612050349";
import { escuchar, refrescarVista } from "../vivo.js?v=202612050349";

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
    <a href="#/jugador" class="migas">← Mis personajes</a>
    <header class="cabecera-campana"><span class="etiqueta etiqueta-personal">Personal</span><span class="sub">Tu original. Envíalo a una campaña, cópialo o edítalo con libertad.</span></header>
    ${conSubida.map(c => `<section class="tarjeta aviso-subida">
      <p><strong>¡Subiste de nivel en ${esc(c.campaignName)}!</strong> Tienes elecciones pendientes del nivel ${c.pend.join(", ")}.</p>
      <a class="btn btn-primario" href="#/jugador/c/${esc(c.campaignId)}/h/${esc(c.sheetId)}">Elegir mejoras</a>
    </section>`).join("")}
    <div id="hoja"></div>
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
    <div class="acciones">
      <button id="copiar" class="btn">Copiar personaje</button>
      <button id="eliminar" class="btn btn-peligro">Eliminar</button>
    </div>`;
  montarHojaJugable(vista.querySelector("#hoja"), srd, p.sheet, (hoja) => guardarPersonaje(p.id, hoja), toast);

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
export async function vistaHojaCampanaJugador(vista, cid, sid, seccion = "hoja") {
  cargando(vista);
  let srd, h, c, avisos;
  try {
    [srd, h, c, avisos] = await Promise.all([cargarSrd(), leerHojaCampana(cid, sid), leerCampana(cid), misAvisos(cid, false)]);
    if (!h || !c) throw new Error("No encontramos esta hoja.");
  } catch (e) {
    vista.innerHTML = `<p class="error">${esc(mensajeError(e))}</p><a href="#/jugador" class="btn">Volver</a>`;
    return;
  }
  const barra = htmlBarra(pestanasJugador(cid, sid, seccion === "avisos" ? 0 : sinLeer(avisos).length), seccion);
  const cabecera = `<a href="#/jugador" class="migas">← Mis personajes</a>
    <header class="cabecera-campana"><span class="etiqueta etiqueta-campana">Campaña</span><h1>${esc(c.name)}</h1></header>`;

  if (seccion === "grupo") {
    const hojas = (await hojasDeCampana(cid)).filter(x => x.status === "activo");
    vista.innerHTML = `${cabecera}<section class="con-barra"><h2>Grupo</h2>
      ${htmlTarjetasGrupo(srd, hojas, { miUid: estado.user.uid, enlace: (x) => x.id === sid ? `#/jugador/c/${cid}/h/${sid}` : null })}</section>${barra}`;
    escuchar(collection(db, "campaigns", cid, "sheets"), () => refrescarVista(vista), (l) => l.map(x => [x.id, x.status, x.sheet?.estado, x.sheet?.identidad]));
    vigilarAvisos(vista, cid, false);
    vigilarConvoy(vista, cid, false);
    return;
  }
  if (seccion === "convoy") {
    const hojas = (await hojasDeCampana(cid)).filter(x => x.status === "activo" && x.mode !== "pnj");
    vista.innerHTML = `${cabecera}<div id="convoy" class="con-barra"></div>${barra}`;
    await montarConvoy(vista, vista.querySelector("#convoy"), { cid, c, srd, soyDm: false, miHoja: h, hojas });
    vigilarAvisos(vista, cid, false);
    vigilarConvoy(vista, cid, false);
    return;
  }
  if (seccion === "avisos") {
    const porAprobar = await aprobables(cid, false);
    vista.innerHTML = `${cabecera}<section class="con-barra"><h2>Avisos</h2>${await htmlAvisos(cid, avisos, { convoyHref: `#/jugador/c/${cid}/h/${sid}/convoy`, porAprobar })}</section>${barra}`;
    activarAprobar(vista, cid, false);
    escuchar(collection(db, "campaigns", cid, "avisos"), () => refrescarVista(vista), (l) => l.map(a => a.id));
    vigilarConvoy(vista, cid, false);
    return;
  }

  const ventasAbiertas = (await tratos(cid).catch(() => [])).filter(t => t.sentido === "venta" && t.sheetId === sid && ["pendiente", "ofertado"].includes(t.estado));
  vista.innerHTML = `${cabecera}
    <p class="nota">Hoja oficial en la campaña. Puedes llevar tus PG, recursos y oro, gastar consumibles y elegir tus mejoras al subir de nivel; tu DM ve cada cambio. Los descansos y los objetos nuevos los da tu DM.</p>
    <div id="hoja" class="con-barra"></div>${barra}`;
  const jugable = montarHojaJugable(vista.querySelector("#hoja"), srd, h.sheet, (hoja, antes, motivo) => guardarHojaCampana(cid, sid, hoja, antes, { rol: "player", motivo }), toast, {
    modo: "jugador",
    reglas: c.reglas || { carga: "libre" },
    enlaceConvoy: `#/jugador/c/${cid}/h/${sid}/convoy`,
    enVenta: new Set(ventasAbiertas.map(t => t.objeto.id)),
    alVender: async (objeto, nota) => {
      try {
        await pedirVenta(cid, { sid, uid: h.ownerUid, nombre: h.name }, objeto, nota);
        toast("Pediste una oferta a tu DM. La verás en el Convoy.");
        estado.render();
      } catch (e) { toast(mensajeError(e), "error"); }
    },
    alSubirOro: (n, motivo) => enviarAviso(cid, { tipo: "oro", titulo: `${h.name} sumó ${n} PO`, texto: motivo, para: "dm", enlace: `#/dm/c/${cid}/h/${sid}` }).catch(e => console.warn(e)),
    alElegirNivel: (n) => enviarAviso(cid, { tipo: "nivel", titulo: `${h.name} eligió sus mejoras de nivel ${n}`, para: "dm", enlace: `#/dm/c/${cid}/h/${sid}` }).catch(e => console.warn(e))
  });
  // Live: changes made by the DM show up right away.
  escuchar(doc(db, "campaigns", cid, "sheets", sid), (nueva) => {
    if (!nueva) return refrescarVista(vista);
    if (jugable.recibir(nueva.sheet)) toast("Tu DM actualizó la hoja");
  }, (x) => x && { sheet: x.sheet, status: x.status });
  // a sale answered or closed changes the "En venta" marks
  escuchar(collection(db, "campaigns", cid, "tratos"), () => refrescarVista(vista),
    (l) => l.filter(t => t.sheetId === sid && t.sentido === "venta").map(t => [t.id, t.estado]));
  vigilarAvisos(vista, cid, false);
  vigilarConvoy(vista, cid, false);
}
