// Privacy notice (#/privacidad, readable signed out too) and the one-time acceptance pop-up after the first sign-in
// (or when the notice's version changes: VERSION_PRIVACIDAD in js/cuenta.js). Owner's rule: the data is used only to
// provide the service and to develop it; nothing else.
import { auth, signOut } from "../firebase.js?v=202612172250";
import { esc, toast, conCarga, mensajeError } from "../ui.js?v=202612172250";
import { VERSION_PRIVACIDAD, aceptarPrivacidad } from "../cuenta.js?v=202612172250";

const FECHA = "17 de diciembre de 2026";

export const TEXTO_PRIVACIDAD = `
  <p class="nota">Versión del ${FECHA}.</p>
  <h2>Quién es responsable</h2>
  <p>Astra Dungeon es un proyecto hecho por astra (su autor) para organizar partidas de D&amp;D. El autor es el responsable de tus datos personales en este sitio.</p>
  <h2>Qué datos guardamos</h2>
  <ul>
    <li><strong>Tu cuenta de Google:</strong> nombre, correo e identificador, que Google nos da al iniciar sesión. No vemos ni guardamos tu contraseña.</li>
    <li><strong>Lo que creas aquí:</strong> tu perfil (nombre, imagen, color, «acerca de mí», clases preferidas), personajes, campañas, notas, sesiones, momentos del Memorial, bibliotecas y mensajes dentro de la app.</li>
    <li><strong>En tu navegador:</strong> borradores, la última pantalla visitada y preferencias, guardados solo en tu dispositivo (almacenamiento local). No usamos cookies de rastreo ni publicidad.</li>
    <li><strong>Datos técnicos:</strong> Google Firebase (donde viven los datos) y GitHub Pages (donde vive el sitio) registran datos técnicos como la dirección IP para operar y proteger su servicio.</li>
  </ul>
  <h2>Para qué los usamos</h2>
  <p>Solo para dos cosas: <strong>darte el servicio</strong> (que tus personajes, campañas y bibliotecas funcionen y se compartan con tu mesa) y <strong>desarrollar y mejorar el sitio</strong> (por ejemplo, revisar un error que reportaste). No vendemos tus datos, no los usamos para publicidad, no hacemos perfiles comerciales y no los compartimos con nadie más.</p>
  <h2>Quién ve qué</h2>
  <ul>
    <li>Tu perfil solo lo ves tú. Tu color y tus personajes los ve tu mesa en las campañas donde juegas.</li>
    <li>En una campaña, el DM y el grupo ven las hojas, el convoy, la Crónica y los avisos de esa campaña.</li>
    <li>Una biblioteca es privada salvo que tú la compartas por enlace o la hagas pública; lo marcado «Del libro» nunca se comparte.</li>
    <li>Los datos se guardan en servidores de Google Firebase, que pueden estar fuera de tu país.</li>
  </ul>
  <h2>Tus derechos</h2>
  <p>Puedes <strong>ver y corregir</strong> tus datos en la app, <strong>descargarlos</strong> (Mi perfil → Descargar mis datos) y <strong>borrarlos</strong> (Mi perfil → Eliminar mi cuenta). Al eliminar tu cuenta se borran tu perfil, tus personajes, tus bibliotecas y las campañas que diriges; las copias de tus personajes que ya están en campañas de otros DM se quedan con ese DM. Para cualquier otra solicitud de acceso, rectificación, cancelación u oposición, escribe al autor en
    <a href="https://github.com/astrareaper/astradungeon/issues" target="_blank" rel="noopener">github.com/astrareaper/astradungeon</a>.</p>
  <h2>Menores de edad</h2>
  <p>Si eres menor de edad, usa Astra Dungeon con permiso de tu madre, padre o tutor.</p>
  <h2>Cambios</h2>
  <p>Si este aviso cambia, te lo mostraremos de nuevo al entrar y tendrás que aceptarlo para seguir.</p>`;

export function vistaPrivacidad(vista) {
  vista.innerHTML = `<article class="tarjeta texto-legal"><h1>Aviso de privacidad</h1>${TEXTO_PRIVACIDAD}
    <p><a class="btn" href="#/">Volver</a></p></article>`;
}

// The pop-up: shown over the current screen until accepted. "No acepto" signs out.
export function pedirPrivacidad(alAceptar = () => {}) {
  if (document.getElementById("aviso-privacidad")) return;
  const capa = document.createElement("div");
  capa.id = "aviso-privacidad";
  capa.className = "capa-modal";
  capa.innerHTML = `<section class="modal tarjeta texto-legal" role="dialog" aria-modal="true" aria-labelledby="titulo-privacidad">
    <h1 id="titulo-privacidad">Aviso de privacidad</h1>
    <p>Antes de seguir, lee cómo usamos tus datos. En corto: <strong>solo para darte el servicio y para mejorar el sitio</strong>; nada de publicidad ni venta de datos.</p>
    <div class="modal-cuerpo">${TEXTO_PRIVACIDAD}</div>
    <div class="acciones">
      <button class="btn btn-primario" id="aceptar-privacidad">Acepto</button>
      <button class="btn btn-fantasma" id="rechazar-privacidad">No acepto y salgo</button>
    </div></section>`;
  document.body.append(capa);
  document.body.classList.add("con-modal");
  capa.querySelector("#aceptar-privacidad").focus();
  const cerrar = () => { capa.remove(); document.body.classList.remove("con-modal"); };
  capa.querySelector("#aceptar-privacidad").onclick = (ev) => conCarga(ev.currentTarget, async () => {
    try { await aceptarPrivacidad(); cerrar(); alAceptar(); } catch (e) { toast(mensajeError(e), "error"); }
  });
  capa.querySelector("#rechazar-privacidad").onclick = () => { cerrar(); signOut(auth); };
}
export const quitarAvisoPrivacidad = () => { document.getElementById("aviso-privacidad")?.remove(); document.body.classList.remove("con-modal"); };
export { VERSION_PRIVACIDAD };
