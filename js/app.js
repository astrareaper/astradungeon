// Entry point: auth state, top bar with the profile switch, and hash routing.
import { auth, signOut, onAuthStateChanged } from "./firebase.js?v=202612180009";
import { estado, PERFILES, perfilActivo, tienePerfil, nombreEnPerfil } from "./estado.js?v=202612180009";
import { leerUsuario, cambiarPerfil } from "./datos.js?v=202612180009";
import { esc, toast, cargando, mensajeError } from "./ui.js?v=202612180009";
import { vistaLogin, vistaBienvenida } from "./vistas/inicio.js?v=202612180009";
import { vistaInicioDM, vistaCampanaDM } from "./vistas/dm.js?v=202612180009";
import { vistaInicioJugador, vistaUnirse } from "./vistas/jugador.js?v=202612180009";
import { vistaCreador } from "./vistas/creador.js?v=202612180009";
import { vistaPersonaje, vistaHojaCampanaJugador } from "./vistas/personajes.js?v=202612180009";
import { vistaHojaDM, vistaPersonajeDM } from "./vistas/dm.js?v=202612180009";
import { soltarEscuchas } from "./vivo.js?v=202612180009";
import { vistaBiblioteca } from "./vistas/biblioteca.js?v=202612180009";
import { vistaInicioPerfil } from "./vistas/inicioPerfil.js?v=202612180009";
import { vistaNotificaciones } from "./vistas/notificaciones.js?v=202612180009";
import { iniciarCampana, pararCampana } from "./notificaciones.js?v=202612180009";
import { irACampanaJugador } from "./vistas/campana.js?v=202612180009";
import { vistaPerfil, miAvatar, miColor } from "./vistas/perfil.js?v=202612180009";
import { htmlAvatar } from "./avatares.js?v=202612180009";
import { vistaPrivacidad, pedirPrivacidad, quitarAvisoPrivacidad } from "./vistas/privacidad.js?v=202612180009";
import { privacidadAceptada } from "./cuenta.js?v=202612180009";

const MARCA = (ruta) => `<a href="${ruta}" class="marca" aria-label="Astra Dungeon, inicio"><img src="img/astra-estrella.png" alt=""><span>Dungeon</span></a>`;
const vista = document.getElementById("vista");
const barra = document.getElementById("barra");

// Close the profile menu when tapping anywhere else.
document.addEventListener("click", (ev) => {
  const m = barra.querySelector(".menu-perfil");
  if (m?.open && !m.contains(ev.target)) m.open = false;
});

function dibujarBarra() {
  if (!estado.user || !estado.usuario) {
    barra.innerHTML = MARCA("#/");
    return;
  }
  const actual = perfilActivo();
  const otro = actual === "dm" ? "player" : "dm";
  const textoCambio = tienePerfil(otro)
    ? `Cambiar a ${PERFILES[otro].nombre}`
    : `Activar perfil de ${PERFILES[otro].nombre}`;

  const inicio = PERFILES[actual].ruta;
  barra.innerHTML = `
    ${MARCA(inicio)}
    <div class="barra-derecha">
      <a href="${inicio}/notificaciones" class="boton-campana" data-campana-global aria-label="Notificaciones">
        <svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 6 C14 6 11 10 11 16 V23 L8 28 H32 L29 23 V16 C29 10 26 6 20 6 Z M16 31 C16 34 18 35 20 35 C22 35 24 34 24 31"/></svg>
        <span class="cuenta-campana" hidden></span><span class="punto-campana" hidden></span></a>
      <details class="menu-perfil">
        <summary>${htmlAvatar(miAvatar(), miColor(), { tamano: "chico" })}<span class="modo modo-${actual}">${PERFILES[actual].nombre}</span><span class="usuario-nombre">${esc(nombreEnPerfil())}</span></summary>
        <div class="menu-perfil-lista">
          <small title="${esc(estado.user.email || "")}">${esc(estado.user.email || "")}</small>
          <a href="#/perfil" class="btn btn-chico" id="ir-perfil">Mi perfil</a>
          <button id="cambiar" class="btn btn-chico">${esc(textoCambio)}</button>
          <button id="salir" class="btn btn-chico btn-fantasma">Salir</button>
        </div>
      </details>
    </div>`;

  barra.querySelector("#cambiar").onclick = async () => {
    try {
      await cambiarPerfil(otro);
      iniciarCampana(otro, true);
      location.hash = PERFILES[otro].ruta;
      render();
    } catch (e) {
      toast(mensajeError(e), "error");
    }
  };
  barra.querySelector("#salir").onclick = () => { pararCampana(); signOut(auth); };
  iniciarCampana(actual);
}

// Makes sure the active profile matches the section being visited.
async function asegurarPerfil(perfil) {
  if (perfilActivo() === perfil) return true;
  if (tienePerfil(perfil)) {
    await cambiarPerfil(perfil);
    dibujarBarra();
    return true;
  }
  vista.innerHTML = `
    <section class="tarjeta angosta">
      <h1>Perfil de ${PERFILES[perfil].nombre} no activado</h1>
      <p>Esta sección necesita tu perfil de ${PERFILES[perfil].nombre}.</p>
      <button id="activar" class="btn btn-primario">Activar perfil de ${PERFILES[perfil].nombre}</button>
    </section>`;
  vista.querySelector("#activar").onclick = async () => {
    await cambiarPerfil(perfil);
    render();
  };
  return false;
}

async function render() {
  soltarEscuchas(); // stop the previous screen's live updates
  dibujarBarra();
  if ((location.hash || "").startsWith("#/privacidad")) return vistaPrivacidad(vista);
  if (!estado.user) { quitarAvisoPrivacidad(); return vistaLogin(vista); }
  if (!estado.usuario) return vistaBienvenida(vista);
  // first sign-in finished (or a new version of the notice): accept the privacy notice once
  if (!privacidadAceptada()) pedirPrivacidad(() => render());

  const ruta = location.hash || "#/";
  // "#/dm/c/x/h/y#quien": what follows a second "#" is an anchor inside the page, not part of the route
  const partes = ruta.replace(/^#\/?/, "").split("#")[0].split("/").filter(Boolean);

  try {
    if (partes[0] === "unirse" && partes[1]) return await vistaUnirse(vista, partes[1]);
    if (partes[0] === "perfil") return await vistaPerfil(vista);
    if (partes[0] === "dm") {
      if (!(await asegurarPerfil("dm"))) return;
      if (partes[1] === "c" && partes[2] && partes[3] === "h" && partes[4]) return await vistaHojaDM(vista, partes[2], partes[4]);
      if (partes[1] === "crear") return await vistaCreador(vista, { perfil: "dm" });
      if (partes[1] === "bestiario") return await vistaBiblioteca(vista, "dm", "bestiario");
      if (partes[1] === "biblioteca") return await vistaBiblioteca(vista, "dm", partes[2] || "", ...partes.slice(3));
      if (partes[1] === "notificaciones") return await vistaNotificaciones(vista, "dm", partes[2] || "");
      if (partes[1] === "c" && partes[2] && partes[3] === "avisos") return location.replace(`#/dm/notificaciones/${partes[2]}`);
      if (partes[1] === "campanas" || partes[1] === "personajes") return await vistaInicioDM(vista, partes[1]);
      if (partes[1] === "p" && partes[2]) return await vistaPersonajeDM(vista, partes[2]);
      if (partes[1] === "c" && partes[2]) return await vistaCampanaDM(vista, partes[2], partes[3] || "cronica", partes[4]);
      return await vistaInicioPerfil(vista, "dm");
    }
    if (partes[0] === "jugador") {
      if (!(await asegurarPerfil("player"))) return;
      if (partes[1] === "crear") return await vistaCreador(vista);
      if (partes[1] === "p" && partes[2]) return await vistaPersonaje(vista, partes[2]);
      if (partes[1] === "c" && partes[2] && partes[3] === "h" && partes[4]) return await vistaHojaCampanaJugador(vista, partes[2], partes[4], partes[5] || "hoja");
      if (partes[1] === "c" && partes[2] && (!partes[3] || partes[3] === "ir")) return await irACampanaJugador(vista, partes[2], partes[4] || "hoja");
      if (partes[1] === "biblioteca") return await vistaBiblioteca(vista, "player", partes[2] || "", ...partes.slice(3));
      if (partes[1] === "notificaciones") return await vistaNotificaciones(vista, "player", partes[2] || "");
      if (partes[1] === "c" && partes[2] && partes[3] === "h" && partes[5] === "avisos") return location.replace(`#/jugador/notificaciones/${partes[2]}`);
      if (partes[1] === "campanas" || partes[1] === "personajes") return await vistaInicioJugador(vista, partes[1]);
      return await vistaInicioPerfil(vista, "player");
    }
    // Any other route: go to the active profile's home.
    location.replace(PERFILES[perfilActivo()].ruta);
  } catch (e) {
    console.error(e);
    vista.innerHTML = `<p class="error">${esc(mensajeError(e))}</p>`;
  }
}

estado.render = render;
window.addEventListener("hashchange", render);

onAuthStateChanged(auth, async (user) => {
  estado.user = user;
  estado.usuario = null;
  if (user) {
    cargando(vista, "Abriendo tu perfil…");
    try {
      await leerUsuario();
    } catch (e) {
      console.error(e);
      toast(mensajeError(e), "error");
    }
  }
  render();
});
