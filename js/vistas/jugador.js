// Player profile: home (characters placeholder, my campaigns, join with code, my requests) and the join page.
import { estado, tienePerfil } from "../estado.js";
import {
  misCampanasJugador, misSolicitudes, leerInvitacion, enviarSolicitud, salirDeCampana, cambiarPerfil
} from "../datos.js";
import { misPersonajes, estadoEnCampanas } from "../personajes.js";
import { nivelesPendientes } from "../subida.js";
import { db, doc, collection, query, where } from "../firebase.js";
import { escuchar, refrescarVista } from "../vivo.js";
import { cargarSrd } from "../srd.js";
import { esc, toast, conCarga, cargando, fecha, mensajeError } from "../ui.js";

const ESTADOS = {
  pendiente: { texto: "Pendiente", clase: "pendiente" },
  aprobada: { texto: "Aprobada", clase: "ok" },
  rechazada: { texto: "Rechazada", clase: "mal" },
  desconocido: { texto: "—", clase: "" }
};

export async function vistaInicioJugador(vista) {
  cargando(vista);
  let campanas, solicitudes, personajes, srd;
  try {
    [campanas, solicitudes, personajes, srd] = await Promise.all([misCampanasJugador(), misSolicitudes(), misPersonajes(), cargarSrd()]);
    // Campaign copies: their level and whether a level-up still has choices to make.
    const copias = await Promise.all(personajes.map(p => estadoEnCampanas(p)));
    personajes = personajes.map((p, i) => ({ ...p, copias: copias[i].filter(c => c.status === "activo" && c.sheet) }));
  } catch (e) {
    vista.innerHTML = `<p class="error">${esc(mensajeError(e))}</p>`;
    return;
  }
  // Live: approvals, rejections and campaigns joined or left show up without reloading.
  escuchar(query(collection(db, "campaigns"), where("memberUids", "array-contains", estado.user.uid)), () => refrescarVista(vista),
    (lista) => lista.map(c => [c.id, c.name, c.description]));
  for (const s of solicitudes) {
    escuchar(doc(db, "campaigns", s.campaignId, "requests", s.requestId), () => refrescarVista(vista), (x) => x?.status ?? null);
  }
  const idsMiembro = new Set(campanas.map(c => c.id));
  const visibles = solicitudes.filter(s => !(s.status === "aprobada" && (s.type === "nuevo_personaje" || idsMiembro.has(s.campaignId))));

  vista.innerHTML = `
    <section class="tarjeta destacada">
      <header class="encabezado">
        <h2>Mis personajes</h2>
        <a href="#/jugador/crear" class="btn btn-primario">+ Crear personaje</a>
      </header>
      ${personajes.length ? `<div class="rejilla-3">${personajes.map(p => {
        const h = p.sheet;
        const clase = srd.clases[h.identidad.clase], especie = srd.especies[h.identidad.especie];
        return `<a class="tarjeta campana" href="#/jugador/p/${esc(p.id)}">
          <h3>${esc(h.historia.nombre || "Sin nombre")}</h3>
          <p>${esc(especie?.nombre || "")} · ${esc(clase?.nombre || "")} ${h.identidad.nivel}</p>
          <div class="meta"><span>${p.campaigns?.length ? esc(p.campaigns.map(c => {
            const copia = p.copias.find(x => x.campaignId === c.campaignId);
            return copia ? `${c.campaignName} (nivel ${copia.sheet.identidad.nivel})` : c.campaignName;
          }).join(", ")) : "Sin campaña"}</span></div>
          ${p.copias.some(c => nivelesPendientes(srd, c.sheet).length) ? `<span class="estado pendiente">Mejoras de nivel pendientes</span>` : ""}
        </a>`;
      }).join("")}</div>` : `<p>Aún no tienes personajes. El creador te guía paso a paso, aunque sea tu primera vez jugando.</p>`}
    </section>

    <div class="columnas">
      <section class="tarjeta">
        <h2>Unirse a una campaña</h2>
        <form id="form-codigo" class="formulario en-linea">
          <input name="codigo" required maxlength="6" minlength="6" placeholder="Código de 6 letras"
                 autocomplete="off" spellcheck="false" class="entrada-codigo">
          <button class="btn btn-primario" type="submit">Buscar</button>
        </form>
        ${visibles.length ? `
          <h3>Mis solicitudes</h3>
          <ul class="lista">
            ${visibles.map(s => {
              const e = s.status === "aprobada"
                ? { texto: "Ya no eres miembro", clase: "" }
                : (ESTADOS[s.status] || ESTADOS.desconocido);
              return `<li>
                <div><strong>${esc(s.campaignName)}</strong><small>${s.type === "nuevo_personaje" ? `Personaje: ${esc(s.characterName || "")}` : "Unirme"} · DM: ${esc(s.dmName || "—")} · ${esc(fecha(s.createdAt))}</small></div>
                <span class="estado ${e.clase}">${esc(e.texto)}</span>
              </li>`;
            }).join("")}
          </ul>` : ""}
      </section>

      <section class="tarjeta">
        <h2>Mis campañas</h2>
        ${campanas.length ? `<ul class="lista">
          ${campanas.map(c => `
            <li data-id="${esc(c.id)}">
              <div><strong>${esc(c.name)}</strong><small>DM: ${esc(c.dmName || "—")} · ${c.memberUids.length} jugadores</small></div>
              <button class="btn salir">Salir</button>
            </li>`).join("")}
        </ul>` : `<p class="nota">Aún no estás en ninguna campaña. Pídele a tu DM el código de invitación.</p>`}
      </section>
    </div>`;

  const form = vista.querySelector("#form-codigo");
  form.onsubmit = (ev) => {
    ev.preventDefault();
    const codigo = new FormData(form).get("codigo").trim().toUpperCase();
    location.hash = `#/unirse/${codigo}`;
  };

  vista.querySelectorAll("li[data-id] .salir").forEach(boton => {
    boton.onclick = () => {
      const c = campanas.find(x => x.id === boton.closest("li").dataset.id);
      if (!confirm(`¿Salir de "${c.name}"? Para volver necesitarás un código y la aprobación del DM.`)) return;
      conCarga(boton, async () => {
        await salirDeCampana(c.id);
        toast(`Saliste de ${c.name}`);
        estado.render();
      });
    };
  });
}

export async function vistaUnirse(vista, codigo) {
  cargando(vista, "Buscando la campaña…");
  let invitacion;
  try {
    invitacion = await leerInvitacion(codigo);
  } catch (e) {
    vista.innerHTML = `<p class="error">${esc(mensajeError(e))}</p>`;
    return;
  }

  if (!invitacion || !invitacion.active) {
    vista.innerHTML = `
      <section class="tarjeta angosta">
        <h1>Código no válido</h1>
        <p>El código <strong>${esc(codigo.toUpperCase())}</strong> no existe o ya no está activo. Pídele a tu DM uno nuevo.</p>
        <a href="#/jugador" class="btn">Volver</a>
      </section>`;
    return;
  }

  const necesitaPerfil = !tienePerfil("player");
  vista.innerHTML = `
    <section class="tarjeta angosta">
      <p class="sub">Invitación a la campaña</p>
      <h1>${esc(invitacion.campaignName)}</h1>
      <p>DM: <strong>${esc(invitacion.dmName || "—")}</strong></p>
      ${necesitaPerfil ? `<p class="nota">Se activará tu perfil de Jugador para enviar la solicitud.</p>` : ""}
      <p class="nota">El DM revisará tu solicitud. Cuando la apruebe, la campaña aparecerá en "Mis campañas".</p>
      <div class="acciones">
        <button id="enviar" class="btn btn-primario">Solicitar unirme</button>
        <a href="#/jugador" class="btn">Cancelar</a>
      </div>
    </section>`;

  vista.querySelector("#enviar").onclick = (ev) => conCarga(ev.currentTarget, async () => {
    if (estado.usuario.activeProfile !== "player" || necesitaPerfil) await cambiarPerfil("player");
    const resultado = await enviarSolicitud(invitacion);
    const mensajes = {
      enviada: "Solicitud enviada. Tu DM la verá en su bandeja.",
      ya_pendiente: "Ya tienes una solicitud pendiente para esta campaña.",
      ya_miembro: "Ya eres parte de esta campaña."
    };
    toast(mensajes[resultado]);
    location.hash = "#/jugador";
  });
}
