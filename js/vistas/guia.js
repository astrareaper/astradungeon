// First-time guide per profile, over the profile's home. Player: make the first character (or join with a code);
// DM: make the first campaign right here. Then a short text on how the site works: an organiser and assistant, while the
// real game happens at the table. users.guias[perfil]: unset = not seen, "creando" = went to make the first thing,
// "hecha". Someone who already has characters / campaigns only sees the closing text once.
import { estado, PERFILES } from "../estado.js?v=202612180009";
import { esc, toast, conCarga, mensajeError } from "../ui.js?v=202612180009";
import { crearCampana } from "../datos.js?v=202612180009";
import { marcarGuia } from "../cuenta.js?v=202612180009";

const COMO_FUNCIONA = (perfil) => `
  <h1>Cómo funciona Astra Dungeon</h1>
  <p><strong>Astra Dungeon es el administrador y asistente de tu mesa</strong>: guarda personajes, campañas, inventarios, el convoy del grupo, los combates, las sesiones y la crónica, y calcula los números de las hojas.</p>
  <p><strong>El juego de verdad pasa en la mesa.</strong> Los dados se tiran entre todos (puedes escribir tu tirada o dejar que la app tire), las decisiones son de los jugadores y la historia la improvisa el DM. Las reglas de la app sugieren, nunca bloquean: siempre puedes escribir tu propio valor.</p>
  <p>${perfil === "dm"
    ? "Como DM puedes: invitar a tu mesa con un código, aprobar personajes, dar recompensas al convoy, abrir tiendas, llevar los combates, subir de nivel al grupo, programar sesiones y guardar momentos en el Memorial, y crear tu propio homebrew en la Biblioteca."
    : "Como jugador puedes: llevar tu hoja en juego (daño, conjuros, cargas, objetos), unirte a campañas con un código, ver al grupo y el combate en vivo, comerciar con el convoy, responder a las sesiones y apuntar todo en tu cuaderno."}</p>
  <p><strong>Pruébalo todo.</strong> Si algo no funciona como esperas, dínoslo: así mejora el sitio.</p>`;

function abrir(html) {
  cerrarGuia();
  const capa = document.createElement("div");
  capa.id = "guia-inicio";
  capa.className = "capa-modal";
  capa.innerHTML = `<section class="modal tarjeta guia" role="dialog" aria-modal="true">${html}</section>`;
  document.body.append(capa);
  document.body.classList.add("con-modal");
  capa.querySelector("button, a, input")?.focus();
  return capa;
}
export function cerrarGuia() {
  document.getElementById("guia-inicio")?.remove();
  if (!document.getElementById("aviso-privacidad")) document.body.classList.remove("con-modal");
}
// Leaving the home by any link closes the guide (it comes back on the next visit until it is finished).
window.addEventListener("hashchange", cerrarGuia);

function pasoFinal(perfil) {
  const capa = abrir(`${COMO_FUNCIONA(perfil)}<div class="acciones"><button class="btn btn-primario" id="guia-entendido">Entendido, a jugar</button></div>`);
  capa.querySelector("#guia-entendido").onclick = (ev) => conCarga(ev.currentTarget, async () => {
    await marcarGuia(perfil, "hecha").catch(e => toast(mensajeError(e), "error"));
    cerrarGuia();
  });
}

// Called by the profile home after it is drawn. `tiene` = the person already has characters (player) / campaigns (DM).
export function guiaInicio(perfil, { tiene = false } = {}) {
  const estadoGuia = estado.usuario?.guias?.[perfil];
  if (estadoGuia === "hecha" || estadoGuia === "saltada" || document.getElementById("aviso-privacidad")) return;
  if (tiene || estadoGuia === "creando") return pasoFinal(perfil);
  const despues = `<button class="btn btn-fantasma" id="guia-despues" type="button">Lo hago después</button>`;
  const nombre = esc(estado.usuario?.profiles?.[perfil]?.name || estado.usuario?.displayName || "");
  const capa = perfil === "dm"
    ? abrir(`<p class="nota">Primeros pasos · DM</p><h1>Hola${nombre ? `, ${nombre}` : ""}. Crea tu primera campaña</h1>
        <p>Una campaña es el espacio de tu mesa: ahí llegan los personajes de tus jugadores, el convoy, los combates y la crónica. Después podrás invitar a tu mesa con un código.</p>
        <form id="guia-campana" class="formulario">
          <label>Nombre de la campaña <input name="nombre" required maxlength="60" placeholder="La Escarcha Eterna"></label>
          <label>De qué trata (opcional) <textarea name="descripcion" rows="2" maxlength="300"></textarea></label>
          <div class="acciones"><button class="btn btn-primario" type="submit">Crear campaña</button>${despues}</div>
        </form>`)
    : abrir(`<p class="nota">Primeros pasos · Jugador</p><h1>Hola${nombre ? `, ${nombre}` : ""}. Crea tu primer personaje</h1>
        <p>El creador te guía paso a paso: clase (con una encuesta si no sabes cuál), especie, trasfondo, características y equipo. Si tu DM ya te dio un enlace o un código, puedes unirte a su campaña y crear el personaje desde ahí.</p>
        <div class="acciones">
          <button class="btn btn-primario" id="guia-crear" type="button">Crear mi primer personaje</button>
          <a class="btn" id="guia-codigo" href="${PERFILES.player.ruta}/campanas">Tengo un código de campaña</a>
          ${despues}</div>`);
  capa.querySelector("#guia-despues").onclick = () => pasoFinal(perfil);
  capa.querySelector("#guia-crear")?.addEventListener("click", (ev) => conCarga(ev.currentTarget, async () => {
    await marcarGuia("player", "creando");
    location.hash = "#/jugador/crear";
  }));
  capa.querySelector("#guia-codigo")?.addEventListener("click", () => { marcarGuia("player", "creando").catch(() => {}); });
  const form = capa.querySelector("#guia-campana");
  if (form) form.onsubmit = (ev) => {
    ev.preventDefault();
    const d = new FormData(form);
    conCarga(form.querySelector("[type=submit]"), async () => {
      try {
        const id = await crearCampana({ nombre: String(d.get("nombre")).trim(), descripcion: String(d.get("descripcion") || "").trim() });
        await marcarGuia("dm", "creando");
        cerrarGuia();
        location.hash = `#/dm/c/${id}/ajustes/jugadores`;
        setTimeout(() => pasoFinal("dm"), 400);
      } catch (e) { toast(mensajeError(e), "error"); }
    });
  };
}
