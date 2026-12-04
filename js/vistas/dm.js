// DM profile: campaign list, create campaign, campaign detail (invite code, requests, players).
import { estado } from "../estado.js";
import {
  misCampanasDM, crearCampana, leerCampana, editarCampana, nuevoCodigo, desactivarCodigo,
  enlaceInvitacion, solicitudesPendientes, responderSolicitud, quitarDeCampana
} from "../datos.js";
import { hojasDeCampana, leerHojaCampana, responderPersonaje, guardarHojaCampana } from "../personajes.js";
import { cargarSrd } from "../srd.js";
import { calcular, conSigno } from "../reglas.js";
import { montarHojaJugable } from "./hoja.js";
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
            <span>${c.memberUids.length} jugador${c.memberUids.length === 1 ? "" : "es"}</span>
            <span>${esc(fecha(c.createdAt))}</span>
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
  let c, pendientes, hojas, srd;
  try {
    c = await leerCampana(id);
    if (!c || c.dmUid !== estado.user.uid) {
      vista.innerHTML = `<p class="error">Esta campaña no existe o no eres su DM.</p><a href="#/dm" class="btn">Volver</a>`;
      return;
    }
    [pendientes, hojas, srd] = await Promise.all([solicitudesPendientes(id), hojasDeCampana(id), cargarSrd()]);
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
              <div><strong>${esc(s.fromName)}</strong><small>${s.type === "nuevo_personaje"
                ? `Nuevo personaje: ${esc(s.characterName || "")}`
                : "Quiere unirse"} · ${esc(fecha(s.createdAt))}</small></div>
              <div class="acciones">
                ${s.type === "nuevo_personaje" ? `<a class="btn" href="#/dm/c/${esc(id)}/h/${esc(s.sheetId)}">Revisar hoja</a>` : `
                <button class="btn btn-primario aprobar">Aprobar</button>
                <button class="btn rechazar">Rechazar</button>`}
              </div>
            </li>`).join("")}
        </ul>` : `<p class="nota">No hay solicitudes pendientes.</p>`}
      </section>
    </div>

    <section class="tarjeta">
      <h2>Panel del grupo</h2>
      ${panelGrupo(srd, id, hojas.filter(h => h.status === "activo"))}
    </section>

    <section class="tarjeta">
      <h2>Jugadores (${miembros.length})</h2>
      ${miembros.length ? `<ul class="lista">
        ${miembros.map(m => `
          <li data-uid="${esc(m.uid)}">
            <div><strong>${esc(m.name)}</strong><small>Desde ${esc(fecha(m.joinedAt))}</small></div>
            <button class="btn btn-peligro quitar">Quitar</button>
          </li>`).join("")}
      </ul>` : `<p class="nota">Todavía no hay jugadores. Comparte el código de invitación.</p>`}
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
    if (solicitud.type === "nuevo_personaje") return;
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

function panelGrupo(srd, cid, hojas) {
  if (!hojas.length) return `<p class="nota">Aún no hay personajes aprobados. Cuando un jugador te envíe su personaje, aparecerá en Solicitudes.</p>`;
  return `<div class="tabla-desplazable"><table class="tabla">
    <thead><tr><th>Personaje</th><th>Jugador</th><th>PG</th><th>CA</th><th>Perc. pasiva</th><th></th></tr></thead>
    <tbody>${hojas.map(h => {
      const r = calcular(srd, h.sheet);
      const clase = srd.clases[h.sheet.identidad.clase];
      return `<tr><td><strong>${esc(h.name)}</strong><br><small>${esc(clase.nombre)} ${r.nivel}</small></td>
        <td>${esc(h.ownerName || "")}</td><td>${h.sheet.estado?.pg ?? r.pgMax} / ${r.pgMax}</td><td>${r.ca}</td><td>${r.percepcionPasiva}</td>
        <td><a class="btn btn-chico" href="#/dm/c/${esc(cid)}/h/${esc(h.id)}">Ver hoja</a></td></tr>`;
    }).join("")}</tbody></table></div>`;
}

// DM: review a character sheet in their campaign, approve or reject it, and add custom traits.
export async function vistaHojaDM(vista, cid, sid) {
  cargando(vista);
  let srd, h, c;
  try {
    [srd, h, c] = await Promise.all([cargarSrd(), leerHojaCampana(cid, sid), leerCampana(cid)]);
    if (!h || !c || c.dmUid !== estado.user.uid) throw new Error("No encontramos esta hoja o no eres el DM de la campaña.");
  } catch (e) {
    vista.innerHTML = `<p class="error">${esc(mensajeError(e))}</p><a href="#/dm/c/${esc(cid)}" class="btn">Volver</a>`;
    return;
  }
  const pendiente = h.status === "pendiente";
  vista.innerHTML = `
    <a href="#/dm/c/${esc(cid)}" class="migas">← ${esc(c.name)}</a>
    ${pendiente ? `<section class="tarjeta destacada">
      <h2>Revisión de personaje</h2>
      <p><strong>${esc(h.ownerName || "Un jugador")}</strong> quiere jugar con este personaje en tu campaña. Revisa la hoja, añade rasgos por su historia si quieres, y apruébalo.</p>
      <label class="campo">Nota para el jugador (opcional) <input id="nota" maxlength="300"></label>
      <div class="acciones">
        <button id="aprobar" class="btn btn-primario">Aprobar personaje</button>
        <button id="rechazar" class="btn btn-peligro">Rechazar</button>
      </div>
    </section>` : `<p class="nota">Estado: ${esc(h.status)}</p>`}
    <div id="hoja"></div>
    <section class="tarjeta">
      <h2>Añadir rasgo personalizado</h2>
      <p class="nota">Por ejemplo, algo que nace de su historia. Aparece en la pestaña Rasgos de esta campaña.</p>
      <form id="form-rasgo" class="formulario">
        <label>Nombre <input name="nombre" required maxlength="60"></label>
        <label>Descripción <textarea name="texto" rows="3" required maxlength="1000"></textarea></label>
        <div class="formulario en-linea">
          <label>Usos <input name="usos" type="number" min="0" max="20" placeholder="Sin límite"></label>
          <label>Se recupera con
            <select name="recarga"><option value="">—</option><option value="corto">Descanso corto</option><option value="largo">Descanso largo</option></select></label>
        </div>
        <button class="btn btn-primario" type="submit">Añadir rasgo</button>
      </form>
    </section>`;
  montarHojaJugable(vista.querySelector("#hoja"), srd, h.sheet, (hoja) => guardarHojaCampana(cid, sid, hoja), toast);

  const solicitudId = `pj_${sid}`;
  vista.querySelector("#aprobar")?.addEventListener("click", (ev) => conCarga(ev.currentTarget, async () => {
    await responderPersonaje(cid, { id: solicitudId, sheetId: sid }, true, vista.querySelector("#nota").value);
    toast(`${h.name} se unió a ${c.name}`);
    location.hash = `#/dm/c/${cid}`;
  }));
  vista.querySelector("#rechazar")?.addEventListener("click", (ev) => {
    if (!confirm("¿Rechazar este personaje? El jugador podrá corregirlo y enviarlo de nuevo.")) return;
    conCarga(ev.currentTarget, async () => {
      await responderPersonaje(cid, { id: solicitudId, sheetId: sid }, false, vista.querySelector("#nota").value);
      toast("Personaje rechazado");
      location.hash = `#/dm/c/${cid}`;
    });
  });
  const form = vista.querySelector("#form-rasgo");
  form.onsubmit = (ev) => {
    ev.preventDefault();
    const d = new FormData(form);
    const hoja = structuredClone(h.sheet);
    hoja.rasgosPropios = hoja.rasgosPropios || [];
    hoja.rasgosPropios.push({
      nombre: d.get("nombre").trim(), texto: d.get("texto").trim(), fuente: "Rasgo del DM",
      usos: d.get("usos") ? Number(d.get("usos")) : null, recarga: d.get("recarga") || null
    });
    conCarga(form.querySelector("button"), async () => {
      await guardarHojaCampana(cid, sid, hoja);
      toast("Rasgo añadido");
      estado.render();
    });
  };
}
