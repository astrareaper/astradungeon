// Sign-in screen and first-time welcome (choose a name and the first profile).
import { auth, proveedorGoogle, signInWithPopup } from "../firebase.js?v=202612091703";
import { estado, PERFILES } from "../estado.js?v=202612091703";
import { crearUsuario } from "../datos.js?v=202612091703";
import { esc, toast, conCarga } from "../ui.js?v=202612091703";

export function vistaLogin(vista) {
  const invitado = location.hash.startsWith("#/unirse/");
  vista.innerHTML = `
    <section class="portada">
      <div class="sello"><img src="img/astra-estrella.png" alt=""></div>
      <h1>Dungeon</h1>
      <p class="lema">Personajes, campañas y biblioteca de tu mesa de D&amp;D, en un solo lugar.</p>
      ${invitado ? `<p class="nota">Te invitaron a una campaña. Inicia sesión para unirte.</p>` : ""}
      <button id="entrar" class="btn btn-primario btn-grande">Iniciar sesión con Google</button>
    </section>`;
  vista.querySelector("#entrar").onclick = async () => {
    try {
      await signInWithPopup(auth, proveedorGoogle);
    } catch (e) {
      if (e.code !== "auth/popup-closed-by-user" && e.code !== "auth/cancelled-popup-request") {
        toast("No se pudo iniciar sesión (" + e.code + ").", "error");
      }
    }
  };
}

export function vistaBienvenida(vista) {
  const invitado = location.hash.startsWith("#/unirse/");
  vista.innerHTML = `
    <section class="tarjeta angosta">
      <h1>¡Bienvenido, aventurero!</h1>
      <p>Antes de empezar, dinos cómo quieres que te llamen y cómo vas a usar Astra Dungeon.</p>
      <form id="form-bienvenida" class="formulario">
        <label>Tu nombre
          <input name="nombre" required maxlength="40" value="${esc(estado.user.displayName || "")}">
        </label>
        <fieldset class="opciones-perfil">
          <legend>¿Con qué perfil empiezas?</legend>
          <label class="opcion">
            <input type="radio" name="perfil" value="player" checked>
            <span class="opcion-cuerpo">
              <strong>Jugador</strong>
              <small>Crea personajes y únete a campañas.</small>
            </span>
          </label>
          <label class="opcion">
            <input type="radio" name="perfil" value="dm">
            <span class="opcion-cuerpo">
              <strong>DM</strong>
              <small>Crea campañas, invita jugadores y lleva la historia.</small>
            </span>
          </label>
        </fieldset>
        <p class="nota">Puedes activar el otro perfil cuando quieras con el botón de la barra superior.</p>
        <button class="btn btn-primario" type="submit">Comenzar</button>
      </form>
    </section>`;

  const form = vista.querySelector("#form-bienvenida");
  form.onsubmit = (ev) => {
    ev.preventDefault();
    const datos = new FormData(form);
    const nombre = datos.get("nombre").trim();
    const perfil = datos.get("perfil");
    if (!nombre) return;
    conCarga(form.querySelector("button[type=submit]"), async () => {
      await crearUsuario(nombre, perfil);
      if (!invitado) location.hash = PERFILES[perfil].ruta;
      estado.render();
    });
  };
}
