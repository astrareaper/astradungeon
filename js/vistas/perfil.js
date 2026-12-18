// "Mi perfil" (#/perfil, both profiles): default avatar (class or creature) and accent colour, names, about me, favourite
// classes, my characters and campaigns, Memorial moments my characters took part in, privacy and data, delete account.
// Only the person sees this page (users/{uid} is owner-only); the accent colour is offered first in every campaign joined.
import { estado, PERFILES, perfilActivo, nombreEnPerfil } from "../estado.js?v=202612180009";
import { esc, toast, conCarga, cargando, mensajeError, fecha } from "../ui.js?v=202612180009";
import { misCampanasDM, misCampanasJugador, momentosDe } from "../datos.js?v=202612180009";
import { misPersonajes } from "../personajes.js?v=202612180009";
import { AVATARES, htmlAvatar, avatarDe, AVATAR_POR_DEFECTO } from "../avatares.js?v=202612180009";
import { PALETA_PJ, CLASES } from "../colores.js?v=202612180009";
import { nombreTipo } from "../momentos.js?v=202612180009";
import { guardarPerfil, misDatos, eliminarCuenta, repetirGuias } from "../cuenta.js?v=202612180009";
import { htmlNav } from "./navegacion.js?v=202612180009";

const NOMBRE_CLASE = { barbaro: "Bárbaro", bardo: "Bardo", clerigo: "Clérigo", druida: "Druida", guerrero: "Guerrero", monje: "Monje",
  paladin: "Paladín", explorador: "Explorador", picaro: "Pícaro", hechicero: "Hechicero", brujo: "Brujo", mago: "Mago" };

// The person's avatar and colour (for the top bar and anywhere else).
export const miAvatar = () => estado.usuario?.avatar || AVATAR_POR_DEFECTO;
export const miColor = () => Number.isInteger(estado.usuario?.colorPerfil) ? estado.usuario.colorPerfil : 0;

export async function vistaPerfil(vista) {
  cargando(vista, "Abriendo tu perfil…");
  const u = estado.usuario || {};
  const inicio = PERFILES[perfilActivo()].ruta;
  const [persJ, persDm, campDm, campJ] = await Promise.all([
    misPersonajes("player").catch(() => []), misPersonajes("dm").catch(() => []),
    u.profiles?.dm?.active ? misCampanasDM().catch(() => []) : [], misCampanasJugador().catch(() => [])
  ]);
  // Memorial moments where one of my characters' campaign sheets appears (public moments only).
  const misHojas = new Set(persJ.flatMap(p => (p.campaigns || []).map(c => c.sheetId)));
  const momentos = (await Promise.all(campJ.map(c => momentosDe(c.id, false).then(l => l.map(m => ({ ...m, campana: c }))).catch(() => []))))
    .flat().filter(m => (m.personajes || []).some(s => misHojas.has(s)))
    .sort((a, b) => (b.sesion || 0) - (a.sesion || 0));
  const avatar = miAvatar(), color = miColor();
  const grupo = (g, titulo) => `<h3>${titulo}</h3><div class="rejilla-avatares">${AVATARES.filter(a => a.grupo === g).map(a => `
    <label class="opcion-avatar" title="${esc(a.nombre)}"><input type="radio" name="avatar" value="${esc(a.id)}" ${a.id === avatar ? "checked" : ""}>
      ${htmlAvatar(a.id, color)}<small>${esc(a.nombre)}</small></label>`).join("")}</div>`;
  const filaPj = (p, ruta) => `<li><a href="${ruta}/p/${esc(p.id)}">${esc(p.name || p.sheet?.historia?.nombre || "Sin nombre")}</a>
    <small>${esc(NOMBRE_CLASE[p.sheet?.identidad?.clase] || "")} ${p.sheet?.identidad?.nivel || ""}${p.campaigns?.length ? ` · ${p.campaigns.map(c => esc(c.campaignName || "")).join(", ")}` : ""}</small></li>`;

  vista.innerHTML = `
    ${htmlNav({ atras: { href: inicio, texto: "Inicio" }, ruta: [{ texto: "Inicio", href: inicio }, { texto: "Mi perfil" }] })}
    <section class="perfil-cabecera">
      <span id="avatar-grande">${htmlAvatar(avatar, color, { tamano: "grande", etiqueta: esc(avatarDe(avatar).nombre) })}</span>
      <div><h1>${esc(u.displayName || nombreEnPerfil())}</h1>
        <small>${esc(estado.user.email || "")}${u.createdAt ? ` · desde ${esc(fecha(u.createdAt))}` : ""}</small>
        ${u.acerca ? `<p class="perfil-acerca">${esc(u.acerca)}</p>` : ""}
        ${(u.clasesFav || []).length ? `<p class="perfil-clases">${u.clasesFav.map(c => `<span class="chip-ficha clase-${esc(c)}">${esc(NOMBRE_CLASE[c] || c)}</span>`).join("")}</p>` : ""}</div>
    </section>

    <form id="form-perfil" class="tarjeta formulario">
      <h2>Tu imagen y tu color</h2>
      <p class="nota">Elige una imagen y un color. Al entrar a una campaña, tu color se usa si está libre; si alguien ya lo tiene, eliges otro.</p>
      ${grupo("clase", "Clases")}${grupo("criatura", "Criaturas")}
      <h3>Color</h3>
      <div class="selector-color" role="radiogroup" aria-label="Color de tu perfil">${PALETA_PJ.map(([t], i) => `
        <label class="muestra-color color-pj-${i} ${i === color ? "elegido" : ""}" title="${esc(t)}"><input type="radio" name="colorPerfil" value="${i}" ${i === color ? "checked" : ""} aria-label="${esc(t)}">
          <span class="punto" aria-hidden="true"></span><small>${esc(t)}</small></label>`).join("")}</div>
      <h2>Sobre ti</h2>
      ${Object.entries(PERFILES).filter(([p]) => u.profiles?.[p]?.active).map(([p, d]) => `
        <label>Tu nombre como ${esc(d.nombre)} <input name="nombre_${p}" maxlength="40" value="${esc(u.profiles[p].name || "")}"></label>`).join("")}
      <label>Acerca de mí <textarea name="acerca" rows="3" maxlength="600" placeholder="Cómo te gusta jugar, desde cuándo juegas, tu mesa…">${esc(u.acerca || "")}</textarea></label>
      <fieldset class="elegir-pjs"><legend>Clases preferidas (hasta 3)</legend>
        ${CLASES.map(c => `<label class="casilla"><input type="checkbox" name="clasesFav" value="${c}" ${(u.clasesFav || []).includes(c) ? "checked" : ""}> ${esc(NOMBRE_CLASE[c])}</label>`).join("")}</fieldset>
      <button class="btn btn-primario" type="submit">Guardar perfil</button>
    </form>

    <section class="tarjeta"><h2>Mis personajes</h2>
      ${persJ.length + persDm.length ? `<ul class="lista lista-perfil">${persJ.map(p => filaPj(p, "#/jugador")).join("")}${persDm.map(p => filaPj(p, "#/dm")).join("")}</ul>`
        : `<p class="nota">Aún no tienes personajes. <a href="#/jugador/crear">Crea el primero</a>.</p>`}</section>

    <section class="tarjeta"><h2>Mis campañas</h2>
      ${campDm.length + campJ.length ? `<ul class="lista lista-perfil">
        ${campDm.map(c => `<li><a href="#/dm/c/${esc(c.id)}">${esc(c.name)}</a><small>Diriges · ${Object.keys(c.members || {}).length} jugadores</small></li>`).join("")}
        ${campJ.map(c => `<li><a href="#/jugador/c/${esc(c.id)}/ir/cronica">${esc(c.name)}</a><small>Juegas · DM ${esc(c.dmName || "")}</small></li>`).join("")}
      </ul>` : `<p class="nota">Aún no estás en ninguna campaña.</p>`}</section>

    <section class="tarjeta"><h2>Momentos donde participaste</h2>
      ${momentos.length ? `<ul class="lista lista-perfil">${momentos.slice(0, 30).map(m => `<li>
        <a href="#/jugador/c/${esc(m.campana.id)}/ir/cronica">${esc(m.titulo)}</a>
        <small>${esc(nombreTipo(m.tipo))} · ${esc(m.campana.name)}${m.sesion ? ` · sesión ${m.sesion}` : ""}</small></li>`).join("")}</ul>`
        : `<p class="nota">Cuando tu DM guarde en el Memorial un momento con tus personajes, aparecerá aquí.</p>`}</section>

    <section class="tarjeta"><h2>Privacidad y datos</h2>
      <p class="nota">Tu perfil solo lo ves tú. Tus datos se usan únicamente para que el sitio funcione y para mejorarlo.</p>
      <div class="acciones">
        <a class="btn" href="#/privacidad">Aviso de privacidad</a>
        <button class="btn" id="descargar-datos" type="button">Descargar mis datos</button>
        <button class="btn" id="repetir-guias" type="button">Ver de nuevo la guía de inicio</button>
      </div></section>

    <section class="tarjeta zona-peligro"><h2>Eliminar mi cuenta</h2>
      <p class="nota">Se borran las campañas que diriges (para todos sus jugadores), tus personajes, tus bibliotecas y tu perfil, y sales de las campañas donde juegas. Las copias de tus personajes que ya están en campañas de otros DM se quedan con ese DM. No se puede deshacer.</p>
      <form id="form-eliminar" class="formulario">
        <label>Escribe ELIMINAR para confirmar <input name="confirmar" autocomplete="off"></label>
        <button class="btn btn-peligro" type="submit">Eliminar mi cuenta</button>
        <p class="nota" id="eliminar-paso" aria-live="polite"></p>
      </form></section>`;

  const form = vista.querySelector("#form-perfil");
  // live preview of the chosen image and colour
  form.addEventListener("change", (ev) => {
    if (ev.target.name === "clasesFav" && form.querySelectorAll("[name=clasesFav]:checked").length > 3) { ev.target.checked = false; toast("Hasta 3 clases."); }
    const a = form.querySelector("[name=avatar]:checked")?.value || avatar, c = Number(form.querySelector("[name=colorPerfil]:checked")?.value ?? color);
    vista.querySelector("#avatar-grande").innerHTML = htmlAvatar(a, c, { tamano: "grande" });
    form.querySelectorAll(".opcion-avatar .avatar").forEach(el => { el.className = el.className.replace(/color-pj-\d+/, `color-pj-${c}`); });
    form.querySelectorAll(".muestra-color").forEach(el => el.classList.toggle("elegido", el.querySelector("input").checked));
  });
  form.onsubmit = (ev) => {
    ev.preventDefault();
    const f = new FormData(form);
    conCarga(form.querySelector("[type=submit]"), async () => {
      await guardarPerfil({ avatar: f.get("avatar"), colorPerfil: Number(f.get("colorPerfil")), acerca: f.get("acerca"), clasesFav: f.getAll("clasesFav"),
        nombres: Object.fromEntries(Object.keys(PERFILES).map(p => [p, f.get(`nombre_${p}`)]).filter(([, v]) => v != null)) });
      toast("Perfil guardado", "ok");
      estado.render();
    });
  };
  vista.querySelector("#descargar-datos").onclick = (ev) => conCarga(ev.currentTarget, async () => {
    const datos = await misDatos();
    const url = URL.createObjectURL(new Blob([JSON.stringify(datos, null, 2)], { type: "application/json" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "astra-dungeon-mis-datos.json" });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast("Descargado: astra-dungeon-mis-datos.json", "ok");
  });
  vista.querySelector("#repetir-guias").onclick = (ev) => conCarga(ev.currentTarget, async () => {
    await repetirGuias();
    location.hash = inicio;
  });
  vista.querySelector("#form-eliminar").onsubmit = (ev) => {
    ev.preventDefault();
    if (String(new FormData(ev.target).get("confirmar") || "").trim() !== "ELIMINAR") return toast("Escribe ELIMINAR para confirmar.", "error");
    if (!confirm("¿Eliminar tu cuenta y todos tus datos? No se puede deshacer.")) return;
    const paso = vista.querySelector("#eliminar-paso");
    conCarga(ev.target.querySelector("[type=submit]"), async () => {
      try {
        await eliminarCuenta((t) => { paso.textContent = t; });
        location.hash = "#/";
        toast("Tu cuenta fue eliminada. Gracias por jugar.", "ok");
      } catch (e) {
        paso.textContent = "";
        toast(mensajeError(e), "error");
      }
    });
  };
}
