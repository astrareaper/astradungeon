// Entry point: auth state, top bar with the profile switch, and hash routing.
import { auth, signOut, onAuthStateChanged } from "./firebase.js";
import { estado, PERFILES, perfilActivo, tienePerfil, nombreEnPerfil } from "./estado.js";
import { leerUsuario, cambiarPerfil } from "./datos.js";
import { esc, toast, cargando, mensajeError } from "./ui.js";
import { vistaLogin, vistaBienvenida } from "./vistas/inicio.js";
import { vistaInicioDM, vistaCampanaDM } from "./vistas/dm.js";
import { vistaInicioJugador, vistaUnirse } from "./vistas/jugador.js";
import { vistaCreador } from "./vistas/creador.js";
import { vistaPersonaje, vistaHojaCampanaJugador } from "./vistas/personajes.js";
import { vistaHojaDM } from "./vistas/dm.js";
import { soltarEscuchas } from "./vivo.js";

const MARCA = (ruta) => `<a href="${ruta}" class="marca" aria-label="Astra Dungeon, inicio"><img src="img/astra-estrella.png" alt=""><span>Dungeon</span></a>`;
const vista = document.getElementById("vista");
const barra = document.getElementById("barra");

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

  barra.innerHTML = `
    ${MARCA(PERFILES[actual].ruta)}
    <div class="barra-derecha">
      <span class="modo modo-${actual}">Modo ${PERFILES[actual].nombre}</span>
      <button id="cambiar" class="btn btn-chico">${esc(textoCambio)}</button>
      <span class="usuario" title="${esc(estado.user.email || "")}">${esc(nombreEnPerfil())}</span>
      <button id="salir" class="btn btn-chico btn-fantasma">Salir</button>
    </div>`;

  barra.querySelector("#cambiar").onclick = async () => {
    try {
      await cambiarPerfil(otro);
      location.hash = PERFILES[otro].ruta;
      render();
    } catch (e) {
      toast(mensajeError(e), "error");
    }
  };
  barra.querySelector("#salir").onclick = () => signOut(auth);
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
  if (!estado.user) return vistaLogin(vista);
  if (!estado.usuario) return vistaBienvenida(vista);

  const ruta = location.hash || "#/";
  const partes = ruta.replace(/^#\/?/, "").split("/").filter(Boolean);

  try {
    if (partes[0] === "unirse" && partes[1]) return await vistaUnirse(vista, partes[1]);
    if (partes[0] === "dm") {
      if (!(await asegurarPerfil("dm"))) return;
      if (partes[1] === "c" && partes[2] && partes[3] === "h" && partes[4]) return await vistaHojaDM(vista, partes[2], partes[4]);
      if (partes[1] === "c" && partes[2]) return await vistaCampanaDM(vista, partes[2], partes[3] || "grupo");
      return await vistaInicioDM(vista);
    }
    if (partes[0] === "jugador") {
      if (!(await asegurarPerfil("player"))) return;
      if (partes[1] === "crear") return await vistaCreador(vista);
      if (partes[1] === "p" && partes[2]) return await vistaPersonaje(vista, partes[2]);
      if (partes[1] === "c" && partes[2] && partes[3] === "h" && partes[4]) return await vistaHojaCampanaJugador(vista, partes[2], partes[4], partes[5] || "hoja");
      return await vistaInicioJugador(vista);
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
