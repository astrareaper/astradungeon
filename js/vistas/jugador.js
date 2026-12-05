// Player profile: home (characters placeholder, my campaigns, join with code, my requests) and the join page.
import { estado, tienePerfil } from "../estado.js?v=202612050331";
import {
  misCampanasJugador, misSolicitudes, leerInvitacion, enviarSolicitud, salirDeCampana, cambiarPerfil
} from "../datos.js?v=202612050331";
import { misPersonajes, estadoEnCampanas } from "../personajes.js?v=202612050331";
import { nivelesPendientes } from "../subida.js?v=202612050331";
import { calcular } from "../reglas.js?v=202612050331";
import { misAvisos, sinLeer } from "../avisos.js?v=202612050331";
import { db, doc, collection, query, where } from "../firebase.js?v=202612050331";
import { escuchar, refrescarVista } from "../vivo.js?v=202612050331";
import { cargarSrd } from "../srd.js?v=202612050331";
import { esc, toast, conCarga, cargando, fecha, mensajeError } from "../ui.js?v=202612050331";

const ESTADOS = {
  pendiente: { texto: "Pendiente", clase: "pendiente" },
  aprobada: { texto: "Aprobada", clase: "ok" },
  rechazada: { texto: "Rechazada", clase: "mal" },
  desconocido: { texto: "—", clase: "" }
};

export async function vistaInicioJugador(vista) {
  cargando(vista);
  let campanas, solicitudes, personajes, srd, noLeidos = {};
  try {
    [campanas, solicitudes, personajes, srd] = await Promise.all([misCampanasJugador(), misSolicitudes(), misPersonajes(), cargarSrd()]);
    // Campaign copies (with their sheet) and the unread notices of each campaign.
    const copias = await Promise.all(personajes.map(p => estadoEnCampanas(p)));
    personajes = personajes.map((p, i) => ({ ...p, copias: copias[i] }));
    const avisos = await Promise.all(campanas.map(c => misAvisos(c.id, false).catch(() => [])));
    noLeidos = Object.fromEntries(campanas.map((c, i) => [c.id, sinLeer(avisos[i]).length]));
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
  // Live: a level-up, a DM approval or a new notice updates the cards.
  for (const p of personajes) for (const c of p.copias) {
    escuchar(doc(db, "campaigns", c.campaignId, "sheets", c.sheetId), () => refrescarVista(vista),
      (x) => [x?.status ?? null, x?.sheet?.identidad?.nivel ?? null, JSON.stringify(x?.sheet?.elecciones?.porNivel || {})]);
  }
  for (const c of campanas) {
    escuchar(collection(db, "campaigns", c.id, "avisos"), () => refrescarVista(vista), (l) => l.map(a => [a.id, (a.leidoPor || []).length]));
  }
  const idsMiembro = new Set(campanas.map(c => c.id));
  const visibles = solicitudes.filter(s => !(s.status === "aprobada" && (s.type === "nuevo_personaje" || idsMiembro.has(s.campaignId))));

  vista.innerHTML = `
    <section class="tarjeta destacada">
      <header class="encabezado">
        <h2>Mis personajes</h2>
        <a href="#/jugador/crear" class="btn btn-primario">+ Crear personaje</a>
      </header>
      ${personajes.length ? htmlCuadricula(srd, personajes, noLeidos) : `<p>Aún no tienes personajes. El creador te guía paso a paso, aunque sea tu primera vez jugando.</p>`}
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

  activarFiltros(vista);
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

// ---------- "Mis personajes": one card per copy (personal original and each campaign copy) ----------
const TIPOS_COPIA = {
  activo: { texto: "Campaña", clase: "etiqueta-campana", filtro: "campana" },
  pendiente: { texto: "Esperando al DM", clase: "etiqueta-espera", filtro: "campana" },
  rechazado: { texto: "Rechazado", clase: "etiqueta-rechazo", filtro: "campana" },
  desconocido: { texto: "Campaña", clase: "etiqueta-personal", filtro: "campana" }
};

function htmlCuadricula(srd, personajes, noLeidos) {
  const tarjetas = [];
  const orden = [...personajes].sort((a, b) => (a.sheet.historia.nombre || "").localeCompare(b.sheet.historia.nombre || ""));
  for (const p of orden) {
    const nombre = p.sheet.historia.nombre || "Sin nombre";
    tarjetas.push(`<p class="grupo-nombre" data-tipo="titulo">${esc(nombre)}</p>`);
    for (const c of p.copias) {
      const t = TIPOS_COPIA[c.status] || TIPOS_COPIA.desconocido;
      const hoja = c.sheet || p.sheet;
      const jugable = c.status === "activo" && c.sheet;
      const pend = jugable ? nivelesPendientes(srd, c.sheet).length : 0;
      const avisos = jugable ? noLeidos[c.campaignId] || 0 : 0;
      tarjetas.push(tarjetaCopia(srd, {
        href: jugable ? `#/jugador/c/${c.campaignId}/h/${c.sheetId}` : `#/jugador/p/${p.id}`,
        etiqueta: t, nombre, hoja, lugar: c.campaignName,
        extras: [
          pend ? `<span class="aviso-tarjeta pendiente">Mejoras de nivel pendientes</span>` : "",
          avisos ? `<span class="aviso-tarjeta">${avisos} aviso${avisos === 1 ? "" : "s"} nuevo${avisos === 1 ? "" : "s"}</span>` : ""
        ]
      }));
    }
    const n = p.copias.length;
    tarjetas.push(tarjetaCopia(srd, {
      href: `#/jugador/p/${p.id}`, etiqueta: { texto: "Personal", clase: "etiqueta-personal", filtro: "personal" },
      nombre, hoja: p.sheet, lugar: n ? `Original · ${n} copia${n === 1 ? "" : "s"}` : "Original · sin campaña", extras: []
    }));
  }
  return `<div class="filtros" role="group" aria-label="Filtrar personajes">
      <button class="filtro activo" data-filtro="todos">Todos</button>
      <button class="filtro" data-filtro="campana">Campaña</button>
      <button class="filtro" data-filtro="personal">Personal</button>
      <button class="filtro" data-filtro="agrupar">Por personaje</button>
    </div>
    <div class="rejilla-personajes cuadricula">${tarjetas.join("")}</div>`;
}

function tarjetaCopia(srd, { href, etiqueta, nombre, hoja, lugar, extras }) {
  const clase = srd.clases[hoja.identidad.clase];
  let sub = "";
  try { sub = calcular(srd, hoja).subclase?.nombre || ""; } catch { /* old or custom sheets */ }
  return `<a class="tarjeta-pj tarjeta-pj-enlace" href="${esc(href)}" data-tipo="${etiqueta.filtro}">
    <span class="etiqueta ${etiqueta.clase}">${esc(etiqueta.texto)}</span>
    <strong class="nombre-pj">${esc(nombre)}</strong>
    <small>${esc(clase?.nombre || "")} ${hoja.identidad.nivel}${sub ? ` · ${esc(sub)}` : ""}</small>
    <small class="lugar">${esc(lugar || "")}</small>
    ${extras.join("")}
  </a>`;
}

function activarFiltros(vista) {
  const rejilla = vista.querySelector(".cuadricula");
  vista.querySelectorAll("[data-filtro]").forEach(b => b.addEventListener("click", () => {
    vista.querySelectorAll("[data-filtro]").forEach(x => x.classList.toggle("activo", x === b));
    const f = b.dataset.filtro;
    rejilla.classList.toggle("agrupada", f === "agrupar");
    rejilla.querySelectorAll("[data-tipo]").forEach(el => {
      const t = el.dataset.tipo;
      el.hidden = t === "titulo" ? f !== "agrupar" : !(f === "todos" || f === "agrupar" || f === t);
    });
  }));
  rejilla?.querySelectorAll('[data-tipo="titulo"]').forEach(el => { el.hidden = true; });
}
