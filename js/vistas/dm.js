// DM profile: campaign list, create campaign, campaign detail (invite code, requests, players).
import { estado } from "../estado.js";
import {
  misCampanasDM, crearCampana, leerCampana, editarCampana, nuevoCodigo, desactivarCodigo,
  enlaceInvitacion, solicitudesPendientes, responderSolicitud, quitarDeCampana
} from "../datos.js";
import { esc, toast, conCarga, cargando, fecha, mensajeError } from "../ui.js";

export async function vistaInicioDM(vista) {
  cargando(vista, "Cargando tus campañas…");
  let campanas;
  try {
    campanas = await misCampanasDM();
  } catch (e) {
    vista.innerHTML = `<p class="error">${esc(mensajeError(e))}</p>`;
    return;
  }

  vista.innerHTML = `
    <header class="encabezado">
      <h1>Mis campañas</h1>
      <button id="nueva" class="btn btn-primario">+ Crear campaña</button>
    </header>
    <section id="form-nueva" class="tarjeta" hidden>
      <h2>Nueva campaña</h2>
      <form class="formulario">
        <label>Nombre <input name="nombre" required maxlength="60" placeholder="Ej. Icewind Dale"></label>
        <label>Descripción <textarea name="descripcion" rows="3" maxlength="500" placeholder="De qué trata, cuándo juegan…"></textarea></label>
        <label>Progresión de nivel
          <select name="progresion">
            <option value="hitos" selected>Hitos (el DM decide cuándo suben de nivel)</option>
            <option value="xp" disabled>Experiencia (XP) · próximamente</option>
          </select>
        </label>
        <div class="acciones">
          <button type="submit" class="btn btn-primario">Crear</button>
          <button type="button" id="cancelar" class="btn">Cancelar</button>
        </div>
      </form>
    </section>
    <section class="rejilla">
      ${campanas.length ? campanas.map(c => `
        <a class="tarjeta campana" href="#/dm/c/${esc(c.id)}">
          <h3>${esc(c.name)}</h3>
          <p>${esc(c.description || "Sin descripción")}</p>
          <div class="meta">
            <span>👥 ${c.memberUids.length} jugador${c.memberUids.length === 1 ? "" : "es"}</span>
            <span>📅 ${esc(fecha(c.createdAt))}</span>
          </div>
        </a>`).join("") : `
        <div class="vacio">
          <p>Aún no tienes campañas.</p>
          <p>Crea la primera para obtener un código de invitación para tus jugadores.</p>
        </div>`}
    </section>`;

  const panel = vista.querySelector("#form-nueva");
  vista.querySelector("#nueva").onclick = () => { panel.hidden = false; panel.querySelector("input").focus(); };
  vista.querySelector("#cancelar").onclick = () => { panel.hidden = true; };
  const form = panel.querySelector("form");
  form.onsubmit = (ev) => {
    ev.preventDefault();
    const d = new FormData(form);
    conCarga(form.querySelector("button[type=submit]"), async () => {
      const id = await crearCampana({ nombre: d.get("nombre").trim(), descripcion: d.get("descripcion").trim() });
      toast("Campaña creada");
      location.hash = `#/dm/c/${id}`;
    });
  };
}

export async function vistaCampanaDM(vista, id) {
  cargando(vista);
  let c, pendientes;
  try {
    c = await leerCampana(id);
    if (!c || c.dmUid !== estado.user.uid) {
      vista.innerHTML = `<p class="error">Esta campaña no existe o no eres su DM.</p><a href="#/dm" class="btn">Volver</a>`;
      return;
    }
    pendientes = await solicitudesPendientes(id);
  } catch (e) {
    vista.innerHTML = `<p class="error">${esc(mensajeError(e))}</p><a href="#/dm" class="btn">Volver</a>`;
    return;
  }

  const miembros = Object.entries(c.members || {})
    .map(([uid, m]) => ({ uid, ...m }))
    .sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  const enlace = c.inviteCode ? enlaceInvitacion(c.inviteCode) : "";

  vista.innerHTML = `
    <a href="#/dm" class="migas">← Mis campañas</a>
    <header class="encabezado">
      <div>
        <h1>${esc(c.name)}</h1>
        <p class="sub">${esc(c.description || "Sin descripción")}</p>
      </div>
      <button id="editar" class="btn">Editar</button>
    </header>

    <section id="form-editar" class="tarjeta" hidden>
      <form class="formulario">
        <label>Nombre <input name="nombre" required maxlength="60" value="${esc(c.name)}"></label>
        <label>Descripción <textarea name="descripcion" rows="3" maxlength="500">${esc(c.description || "")}</textarea></label>
        <div class="acciones">
          <button type="submit" class="btn btn-primario">Guardar</button>
          <button type="button" id="cancelar-edicion" class="btn">Cancelar</button>
        </div>
      </form>
    </section>

    <div class="columnas">
      <section class="tarjeta">
        <h2>Invitación</h2>
        ${c.inviteCode ? `
          <p class="codigo">${esc(c.inviteCode)}</p>
          <p class="nota">Comparte el código o el enlace. Cada jugador te enviará una solicitud para unirse.</p>
          <div class="acciones">
            <button id="copiar" class="btn btn-primario">Copiar enlace</button>
            <button id="regenerar" class="btn">Nuevo código</button>
            <button id="desactivar" class="btn btn-peligro">Desactivar</button>
          </div>` : `
          <p class="nota">No hay código activo. Nadie nuevo puede pedir unirse.</p>
          <button id="regenerar" class="btn btn-primario">Generar código</button>`}
      </section>

      <section class="tarjeta">
        <h2>Solicitudes ${pendientes.length ? `<span class="insignia">${pendientes.length}</span>` : ""}</h2>
        ${pendientes.length ? `<ul class="lista">
          ${pendientes.map(s => `
            <li data-id="${esc(s.id)}">
              <div><strong>${esc(s.fromName)}</strong><small>Quiere unirse · ${esc(fecha(s.createdAt))}</small></div>
              <div class="acciones">
                <button class="btn btn-primario aprobar">Aprobar</button>
                <button class="btn rechazar">Rechazar</button>
              </div>
            </li>`).join("")}
        </ul>` : `<p class="nota">No hay solicitudes pendientes.</p>`}
      </section>
    </div>

    <section class="tarjeta">
      <h2>Jugadores (${miembros.length})</h2>
      ${miembros.length ? `<ul class="lista">
        ${miembros.map(m => `
          <li data-uid="${esc(m.uid)}">
            <div><strong>${esc(m.name)}</strong><small>Desde ${esc(fecha(m.joinedAt))}</small></div>
            <button class="btn btn-peligro quitar">Quitar</button>
          </li>`).join("")}
      </ul>` : `<p class="nota">Todavía no hay jugadores. Comparte el código de invitación.</p>`}
      <p class="nota">Los personajes y el panel del grupo llegan con el creador de personajes.</p>
    </section>`;

  // Edit name and description
  const panelEditar = vista.querySelector("#form-editar");
  vista.querySelector("#editar").onclick = () => { panelEditar.hidden = !panelEditar.hidden; };
  vista.querySelector("#cancelar-edicion").onclick = () => { panelEditar.hidden = true; };
  const formEditar = panelEditar.querySelector("form");
  formEditar.onsubmit = (ev) => {
    ev.preventDefault();
    const d = new FormData(formEditar);
    conCarga(formEditar.querySelector("button[type=submit]"), async () => {
      await editarCampana(id, { nombre: d.get("nombre").trim(), descripcion: d.get("descripcion").trim() });
      toast("Campaña actualizada");
      estado.render();
    });
  };

  // Invite code
  vista.querySelector("#copiar")?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(enlace);
      toast("Enlace copiado");
    } catch {
      prompt("Copia este enlace:", enlace);
    }
  });
  vista.querySelector("#regenerar").onclick = (ev) => {
    if (c.inviteCode && !confirm("El código actual dejará de funcionar. ¿Generar uno nuevo?")) return;
    conCarga(ev.currentTarget, async () => {
      await nuevoCodigo(id, c.name, c.inviteCode);
      toast("Nuevo código generado");
      estado.render();
    });
  };
  vista.querySelector("#desactivar")?.addEventListener("click", (ev) => {
    if (!confirm("Nadie podrá usar el código para unirse. ¿Desactivarlo?")) return;
    conCarga(ev.currentTarget, async () => {
      await desactivarCodigo(id, c.inviteCode);
      toast("Código desactivado");
      estado.render();
    });
  });

  // Requests
  vista.querySelectorAll("li[data-id]").forEach(li => {
    const solicitud = pendientes.find(s => s.id === li.dataset.id);
    li.querySelector(".aprobar").onclick = (ev) => conCarga(ev.currentTarget, async () => {
      await responderSolicitud(id, solicitud, true);
      toast(`${solicitud.fromName} se unió a la campaña`);
      estado.render();
    });
    li.querySelector(".rechazar").onclick = (ev) => conCarga(ev.currentTarget, async () => {
      await responderSolicitud(id, solicitud, false);
      toast("Solicitud rechazada");
      estado.render();
    });
  });

  // Remove players
  vista.querySelectorAll("li[data-uid] .quitar").forEach(boton => {
    boton.onclick = () => {
      const uid = boton.closest("li").dataset.uid;
      const nombre = c.members[uid]?.name || "este jugador";
      if (!confirm(`¿Quitar a ${nombre} de la campaña?`)) return;
      conCarga(boton, async () => {
        await quitarDeCampana(id, uid);
        toast(`${nombre} ya no está en la campaña`);
        estado.render();
      });
    };
  });
}
