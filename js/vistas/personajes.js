// Player: character detail page (sheet + actions: send to campaign, copy, delete).
import { cargarSrd } from "../srd.js";
import { leerPersonaje, enviarACampana, eliminarPersonaje, copiarPersonaje, estadoEnCampanas, quitarCampanaDeLista, guardarPersonaje, leerHojaCampana, guardarHojaCampana } from "../personajes.js";
import { misCampanasJugador } from "../datos.js";
import { montarHojaJugable } from "./hoja.js";
import { nivelesPendientes } from "../subida.js";
import { esc, toast, conCarga, cargando, mensajeError } from "../ui.js";
import { estado } from "../estado.js";
import { db, doc } from "../firebase.js";
import { escuchar, refrescarVista } from "../vivo.js";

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
    ${conSubida.map(c => `<section class="tarjeta aviso-subida">
      <p><strong>¡Subiste de nivel en ${esc(c.campaignName)}!</strong> Tienes elecciones pendientes del nivel ${c.pend.join(", ")}.</p>
      <a class="btn btn-primario" href="#/jugador/c/${esc(c.campaignId)}/h/${esc(c.sheetId)}">Elegir mejoras</a>
    </section>`).join("")}
    ${enCampanas.some(c => c.status === "activo") ? `<p class="nota">En una campaña juega con la hoja de esa campaña: ${enCampanas.filter(c => c.status === "activo").map(c => `<a href="#/jugador/c/${esc(c.campaignId)}/h/${esc(c.sheetId)}">${esc(c.campaignName)}</a>`).join(", ")}. Esta es tu copia personal.</p>` : ""}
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

// Player: the official sheet of a character inside a campaign.
export async function vistaHojaCampanaJugador(vista, cid, sid) {
  cargando(vista);
  let srd, h;
  try {
    [srd, h] = await Promise.all([cargarSrd(), leerHojaCampana(cid, sid)]);
    if (!h) throw new Error("No encontramos esta hoja.");
  } catch (e) {
    vista.innerHTML = `<p class="error">${esc(mensajeError(e))}</p><a href="#/jugador" class="btn">Volver</a>`;
    return;
  }
  vista.innerHTML = `
    <a href="#/jugador/p/${esc(h.characterId)}" class="migas">← Copia personal</a>
    <p class="nota">Hoja oficial en la campaña. Puedes cambiar tu estado en juego, tu inventario, tu historia y tus elecciones al subir de nivel; tu DM ve cada cambio. Para cambiar otra cosa, pídeselo a tu DM.</p>
    <div id="hoja"></div>`;
  const jugable = montarHojaJugable(vista.querySelector("#hoja"), srd, h.sheet, (hoja, antes) => guardarHojaCampana(cid, sid, hoja, antes, { rol: "player" }), toast);
  // Live: changes made by the DM show up right away.
  escuchar(doc(db, "campaigns", cid, "sheets", sid), (nueva) => {
    if (!nueva) return refrescarVista(vista);
    if (jugable.recibir(nueva.sheet)) toast("Tu DM actualizó la hoja");
  }, (x) => x && { sheet: x.sheet, status: x.status });
}
