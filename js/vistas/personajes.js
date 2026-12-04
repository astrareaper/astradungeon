// Player: character detail page (sheet + actions: send to campaign, copy, delete).
import { cargarSrd } from "../srd.js";
import { leerPersonaje, enviarACampana, eliminarPersonaje, copiarPersonaje, estadoEnCampanas, quitarCampanaDeLista } from "../personajes.js";
import { misCampanasJugador } from "../datos.js";
import { htmlHoja, activarPestanas } from "./hoja.js";
import { esc, toast, conCarga, cargando, mensajeError } from "../ui.js";
import { estado } from "../estado.js";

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
  const disponibles = campanas.filter(c => !(p.campaigns || []).some(x => x.campaignId === c.id));

  vista.innerHTML = `
    <a href="#/jugador" class="migas">← Mis personajes</a>
    ${htmlHoja(srd, p.sheet)}
    <section class="tarjeta">
      <h2>Campañas</h2>
      ${enCampanas.length ? `<ul class="lista">${enCampanas.map(c => {
        const [texto, clase] = ESTADOS[c.status] || ESTADOS.desconocido;
        return `<li data-cid="${esc(c.campaignId)}"><div><strong>${esc(c.campaignName)}</strong><small>Principal</small></div>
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
  activarPestanas(vista);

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
