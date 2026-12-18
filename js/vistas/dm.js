// DM profile: campaign list, create campaign, campaign detail (invite code, requests, players).
import { iniciarCampana } from "../notificaciones.js?v=202612172250";
import { htmlPlegable, activarPlegables } from "./plegable.js?v=202612172250";
import { leerNotasObjetos, guardarNotasObjetos } from "../notasDm.js?v=202612172250";
import { COSTE_DESCANSO, puntosProvision } from "../provisiones.js?v=202612172250";
import { abrirCatalogo } from "./catalogo.js?v=202612172250";
import { htmlFichaObjeto } from "./objetos.js?v=202612172250";
import { fichaObjeto } from "../objetos.js?v=202612172250";
import { coloresDeCampana, colorLibre, colorParaHoja, ocupados } from "../colores.js?v=202612172250";
import { montarModoLibre } from "./modoLibre.js?v=202612172250";
import { htmlSegmentos, activarSegmentos } from "./segmentos.js?v=202612172250";
import { descargarPersonaje, htmlImportar, montarImportar } from "./importar.js?v=202612172250";
import { htmlCombateDM, activarCombateDM } from "./combate.js?v=202612172250";
import { estado } from "../estado.js?v=202612172250";
import {
  misCampanasDM, crearCampana, leerCampana, editarCampana, editarReglas, nuevoCodigo, desactivarCodigo,
  enlaceInvitacion, solicitudesPendientes, responderSolicitud, quitarDeCampana, sesionesDe, momentosDe, crearMomento, marcarCaido, borrarCampana
} from "../datos.js?v=202612172250";
import { crearPersonaje, misPersonajes, leerPersonaje, guardarPersonaje, copiarPersonaje, eliminarPersonaje, anadirPnjACampana, hojasDeCampana, leerHojaCampana, responderPersonaje, ponerColor, guardarHojaCampana, historialHoja, crearPuntoControl, puntosDeControl,
  controlDe, quienElige, textoAsignacion, asignarHoja, liberarHoja, ofrecerEntrega, entregasDeCampana, retirarEntrega, limpiarEntregados } from "../personajes.js?v=202612172250";
import { cargarSrd } from "../srd.js?v=202612172250";
import { calcular, conSigno, CARS, especieDe } from "../reglas.js?v=202612172250";
import { montarHojaJugable, descansar } from "./hoja.js?v=202612172250";
import { esc, toast, conCarga, cargando, fecha, mensajeError } from "../ui.js?v=202612172250";
import { db, doc, collection } from "../firebase.js?v=202612172250";
import { escuchar, refrescarVista } from "../vivo.js?v=202612172250";
import { misAvisos, sinLeer, enviarAviso } from "../avisos.js?v=202612172250";
import { htmlBarra, pestanasDM, vigilarAvisos, vigilarConvoy, htmlAvisos, htmlTarjetasGrupo, aprobables, activarAprobar, htmlSelectorPj, htmlCabeceraCampana, htmlSelectorColor } from "./campana.js?v=202612172250";
import { htmlNav, NOMBRE_SECCION, cambiarCampanaDM, cambiarPersonaje, htmlBarraSecciones, recordarVisita } from "./navegacion.js?v=202612172250";
import { htmlCronica, activarCronica, firmaSesiones, sesionActual } from "./cronica.js?v=202612172250";
import { momentoDeNivel } from "../momentos.js?v=202612172250";
import { prepararBibliotecas, objetosDeCampana, revelarObjetos, montarAjustesBibliotecas, elementosDeCampana } from "./bibliotecaCampana.js?v=202612172250";
import { montarDesdeBiblioteca } from "./misBibliotecas.js?v=202612172250";
import { aplicarElementoAHoja } from "../homebrew.js?v=202612172250";
import { porExperiencia, listaParaSubir, subenConElGrupo, companerosQueSiguen, umbral, PROGRESIONES, limiteNivel, difNivel, progresionDe, nivelGrupo, opcionesProgresion } from "../experiencia.js?v=202612172250";
import { htmlExperienciaGrupo, htmlProgresionPj, grupoListo, darExperiencia, infoXp } from "./experiencia.js?v=202612172250";
import { montarConvoy, montarAjustesAlmacenes } from "./convoy.js?v=202612172250";
import { configurarAlmacen, leerConvoy, cambiarModo, almacenes as listaAlmacenes, consumirProvisiones } from "../convoy.js?v=202612172250";
import { generarPregenerado } from "../pregenerado.js?v=202612172250";
import { sugerir, aplicarNivel } from "../subida.js?v=202612172250";

// Campaign rules form fields (creation and the Campaña tab): carrying weight, coin weight, convoy capacities.
const CARGA = [["libre", "Sin límite (casual): no se cuenta el peso"], ["srd", "Reglas del SRD: capacidad FUE × 15; si te pasas, velocidad 5 pies"],
  ["detallada", "Detallada (opcional): cargado −10 pies, muy cargado −20 pies y desventaja"]];
function camposReglas(reglas = {}, convoy = { capacidadObjetos: null, capacidadOro: 1000 }) {
  return `<fieldset class="reglas-campana"><legend>Reglas de la campaña</legend>
    <label>Subida de nivel <select name="nivelacion">
      <option value="hitos" ${(reglas.nivelacion || "hitos") === "hitos" ? "selected" : ""}>Hitos: el DM decide cuándo suben</option>
      <option value="experiencia" ${reglas.nivelacion === "experiencia" ? "selected" : ""}>Experiencia: PX del grupo (tabla del SRD)</option></select>
      <small>Con experiencia, el grupo comparte sus PX y sube junto; puedes marcar excepciones por personaje en Grupo.</small></label>
    <label>Diferencia máxima de nivel con el grupo <input name="difNivel" type="number" min="0" max="19" inputmode="numeric" value="${reglas.difNivel === undefined ? 3 : (reglas.difNivel ?? 0)}">
      <small>Para que nadie se despegue: un personaje con experiencia propia no pasa de este número de niveles sobre el grupo, y se avisa si alguien queda más atrás. 0 = sin límite.</small></label>
    <label>Peso y carga <select name="carga">${CARGA.map(([v, t]) => `<option value="${v}" ${(reglas.carga || "libre") === v ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>
    <label class="opcion"><input type="checkbox" name="pesoMonedas" ${reglas.pesoMonedas ? "checked" : ""}> Contar el peso de las monedas (50 = 1 lb)</label>
    <label>Capacidad de objetos del convoy (lb) <input name="capObjetos" type="number" min="0" step="1" value="${convoy.capacidadObjetos ?? ""}" placeholder="Sin límite">
      <small>0 = el convoy no guarda objetos (todo lo llevan los personajes); vacío = sin límite.</small></label>
    <label>Capacidad de oro del convoy (PO) <input name="capOro" type="number" min="0" step="1" value="${convoy.capacidadOro ?? ""}" placeholder="Sin límite">
      <small>Por defecto 1000, para guardar recompensas mientras deciden qué hacer; vacío = sin límite.</small></label>
    <label>Descanso largo <select name="descansoLargo">
      <option value="libre" ${(reglas.descansoLargo || "libre") === "libre" ? "selected" : ""}>Libre</option>
      <option value="provisiones" ${reglas.descansoLargo === "provisiones" ? "selected" : ""}>Con provisiones (100 puntos para todo el grupo)</option></select></label>
    <label>Descanso corto <select name="descansoCorto">
      <option value="libre" ${(reglas.descansoCorto || "libre") === "libre" ? "selected" : ""}>Libre</option>
      <option value="provisiones" ${reglas.descansoCorto === "provisiones" ? "selected" : ""}>Con provisiones (25 puntos para todo el grupo)</option></select>
      <small>Con provisiones, al dar el descanso eliges qué comida se gasta (de los almacenes abiertos y de los inventarios). Siempre puedes descansar sin consumir si la historia lo pide.</small></label>
    <label>Cómo se usan los almacenes <select name="modoConvoy">
      <option value="libre" ${(convoy.modo || "libre") === "libre" ? "selected" : ""}>Libre: cada quien toma y deja</option>
      <option value="aprobacion" ${convoy.modo === "aprobacion" ? "selected" : ""}>Con aprobación: alguien más del grupo aprueba</option></select></label>
  </fieldset>`;
}
function leerReglas(d) {
  const num = (v) => v === "" || v == null ? null : Math.max(0, Math.floor(Number(v)));
  const dif = d.get("difNivel");
  return { reglas: { nivelacion: d.get("nivelacion") || "hitos", difNivel: dif === "" || dif == null ? 3 : Math.max(0, Math.floor(Number(dif))), carga: d.get("carga"), pesoMonedas: !!d.get("pesoMonedas"), descansoLargo: d.get("descansoLargo") || "libre", descansoCorto: d.get("descansoCorto") || "libre" }, capacidadObjetos: num(d.get("capObjetos")), capacidadOro: num(d.get("capOro")),
    modo: d.get("modoConvoy") || "libre" };
}

// Section pages of the DM (A3): "campanas" (my campaigns, create one) and "personajes" (my PNJ: create, import,
// pregenerated). The home itself is vistaInicioPerfil.
export async function vistaInicioDM(vista, seccion = "campanas") {
  cargando(vista, "Cargando tus campañas…");
  let campanas, personajes, srd;
  try {
    [campanas, personajes, srd] = await Promise.all([misCampanasDM(), misPersonajes("dm"), cargarSrd()]);
  } catch (e) {
    vista.innerHTML = `<p class="error">${esc(mensajeError(e))}</p>`;
    return;
  }

  const campanasHtml = `
    <header class="encabezado">
      <h1 class="titulo-pagina">Campañas</h1>
      <button id="nueva" class="btn btn-primario">+ Crear campaña</button>
    </header>
    <section id="form-nueva" class="tarjeta" hidden>
      <h2>Nueva campaña</h2>
      <form class="formulario">
        <label>Nombre <input name="nombre" required maxlength="60" placeholder="Ej. Icewind Dale"></label>
        <label>Descripción <textarea name="descripcion" rows="3" maxlength="500" placeholder="De qué trata, cuándo juegan…"></textarea></label>
        ${camposReglas()}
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
  const personajesHtml = `
    <header class="encabezado">
      <h1 class="titulo-pagina">Personajes</h1>
      <div class="acciones">
        <button id="abrir-importar" class="btn">Importar</button>
        <button id="pregenerar" class="btn">Personaje pregenerado</button>
        <a href="#/dm/crear" class="btn btn-primario">+ Crear personaje</a>
      </div>
    </header>
    ${htmlImportar()}
    <section id="form-pregenerado" class="tarjeta" hidden>
      <h2>Personaje pregenerado</h2>
      <p class="sub">Eliges clase y nivel. La especie, el trasfondo, el nombre, la edad y la apariencia salen al azar;
        la clase y cada subida de nivel usan las elecciones recomendadas. Queda en tus personajes de DM,
        listo para editarlo o añadirlo a una de tus campañas como PNJ.</p>
      <form class="formulario">
        <label>Clase <select name="clase" required><option value="">Cargando…</option></select></label>
        <label>Nivel <select name="nivel">${Array.from({ length: 20 }, (_, i) => `<option value="${i + 1}"${i === 0 ? " selected" : ""}>${i + 1}</option>`).join("")}</select></label>
        <div class="acciones">
          <button type="submit" class="btn btn-primario">Generar</button>
          <button type="button" id="cancelar-pre" class="btn">Cancelar</button>
        </div>
      </form>
    </section>
    <section class="rejilla">
      ${personajes.length ? personajes.map(p => {
        const h = p.sheet; const clase = srd.clases[h.identidad.clase]; const especie = especieDe(srd, h);
        return `<a class="tarjeta campana" href="#/dm/p/${esc(p.id)}">
          <h3>${esc(p.name)}</h3>
          <p>${esc(clase?.nombre || "")} ${h.identidad.nivel || 1} · ${esc(especie?.nombre || "")}</p>
          <div class="meta"><span>${(p.campaigns || []).length ? `PNJ en ${p.campaigns.map(c => esc(c.campaignName)).join(", ")}` : "Sin campaña"}</span>${p.origin?.pregenerado ? "<span>Pregenerado</span>" : ""}${p.origin?.importado ? "<span>Importado</span>" : ""}</div>
        </a>`; }).join("") : `
        <div class="vacio"><p>Aún no tienes personajes de DM.</p>
          <p>Crea PNJ, acompañantes o personajes de reserva y añádelos a tus campañas.</p></div>`}
    </section>`;
  vista.innerHTML = `<div class="con-barra">${seccion === "personajes" ? personajesHtml : campanasHtml}</div>${htmlBarraSecciones("dm", seccion)}`;
  if (seccion === "personajes") {

  montarImportar(vista, srd, { perfil: "dm", abrir: vista.querySelector("#abrir-importar"), destino: (id) => `#/dm/p/${id}` });
  const pre = vista.querySelector("#form-pregenerado");
  const formPre = pre.querySelector("form");
  vista.querySelector("#pregenerar").onclick = async () => {
    pre.hidden = false;
    formPre.clase.innerHTML = srd.listaClases.map(c => `<option value="${esc(c.id)}">${esc(c.nombre)}</option>`).join("");
    formPre.clase.focus();
  };
  vista.querySelector("#cancelar-pre").onclick = () => { pre.hidden = true; };
  formPre.onsubmit = (ev) => {
    ev.preventDefault();
    const d = new FormData(formPre);
    conCarga(formPre.querySelector("button[type=submit]"), async () => {
      const hoja = generarPregenerado(srd, { clase: d.get("clase"), nivel: Number(d.get("nivel")) });
      const id = await crearPersonaje(hoja, { pregenerado: true }, "dm");
      toast(`${hoja.historia.nombre} está listo (${srd.clases[hoja.identidad.clase].nombre} ${hoja.identidad.nivel})`);
      location.hash = `#/dm/p/${id}`;
    });
  };

  }
  const panel = vista.querySelector("#form-nueva");
  if (!panel) return;
  vista.querySelector("#nueva").onclick = () => { panel.hidden = false; panel.querySelector("input").focus(); };
  vista.querySelector("#cancelar").onclick = () => { panel.hidden = true; };
  const form = panel.querySelector("form");
  form.onsubmit = (ev) => {
    ev.preventDefault();
    const d = new FormData(form);
    conCarga(form.querySelector("button[type=submit]"), async () => {
      const { reglas, capacidadObjetos, capacidadOro, modo } = leerReglas(d);
      const id = await crearCampana({ nombre: d.get("nombre").trim(), descripcion: d.get("descripcion").trim(), reglas });
      await configurarAlmacen(id, "estado", { capacidadObjetos, capacidadOro, modo });
      toast("Campaña creada");
      location.hash = `#/dm/c/${id}`;
    });
  };
}

export async function vistaCampanaDM(vista, id, seccion = "cronica", extra = null) {
  cargando(vista);
  let c, pendientes, hojas, srd, puntos, avisos;
  try {
    c = await leerCampana(id);
    if (!c || c.dmUid !== estado.user.uid) {
      vista.innerHTML = `<p class="error">Esta campaña no existe o no eres su DM.</p><a href="#/dm" class="btn">Volver</a>`;
      return;
    }
    [pendientes, hojas, srd, puntos, avisos] = await Promise.all([solicitudesPendientes(id), hojasDeCampana(id), cargarSrd(), puntosDeControl(id), misAvisos(id, true)]);
  } catch (e) {
    vista.innerHTML = `<p class="error">${esc(mensajeError(e))}</p><a href="#/dm" class="btn">Volver</a>`;
    return;
  }

  // Live: new requests, players joining or leaving, and every sheet change (HP, AC, level) in the party cards.
  escuchar(doc(db, "campaigns", id), () => refrescarVista(vista), (x) => x && { members: x.members, inviteCode: x.inviteCode, name: x.name, description: x.description });
  escuchar(collection(db, "campaigns", id, "requests"), () => refrescarVista(vista), (l) => l.map(s => [s.id, s.status]));
  // (not on the combat screen: it keeps its own state and redraws only its panel)
  if (seccion !== "combate") escuchar(collection(db, "campaigns", id, "sheets"), () => refrescarVista(vista), (l) => l.map(s => [s.id, s.status, s.sheet]));
  if (seccion === "avisos") escuchar(collection(db, "campaigns", id, "avisos"), () => refrescarVista(vista), (l) => l.map(a => a.id));
  else vigilarAvisos(vista, id, true);
  vigilarConvoy(vista, id, true);

  const miembros = Object.entries(c.members || {})
    .map(([uid, m]) => ({ uid, ...m }))
    .sort((a, b) => (a.name || "").localeCompare(b.name || ""));
  const enlace = c.inviteCode ? enlaceInvitacion(c.inviteCode) : "";
  const activas = hojas.filter(h => h.status === "activo");
  const solicitudesTotal = pendientes.length;
  // old routes: Jugadores and Campaña are now parts of the ⚙ settings
  if (seccion === "jugadores" || seccion === "campana") { extra = seccion === "jugadores" ? "jugadores" : "datos"; seccion = "ajustes"; }
  const barra = htmlBarra(pestanasDM(id, seccion === "avisos" ? 0 : sinLeer(avisos).length), seccion);
  const enAjustes = seccion === "ajustes";
  const cabecera = htmlCabeceraCampana({ etiqueta: "Campaña · DM", nombre: c.name, ajustes: `#/dm/c/${id}/ajustes`, cuenta: solicitudesTotal, activo: enAjustes,
    atras: enAjustes ? { href: `#/dm/c/${id}`, texto: c.name } : { href: "#/dm/campanas", texto: "Campañas" },
    ruta: [{ texto: "Campañas", href: "#/dm/campanas" }, { texto: c.name, href: `#/dm/c/${id}` }, { texto: NOMBRE_SECCION[seccion] || "Crónica" }],
    cambiar: await cambiarCampanaDM(id, enAjustes ? "ajustes" : seccion) });
  recordarVisita("dm", location.hash, `${c.name} · ${NOMBRE_SECCION[seccion] || "Crónica"}`);

  const SECCIONES = {
    combate: () => htmlCombateDM(id, extra),
    grupo: () => `
      <section class="tarjeta">
        <h2>Grupo</h2>
        ${htmlTarjetasGrupo(srd, activas, {
          enlace: (h) => `#/dm/c/${id}/h/${h.id}`,
          acciones: (h, r) => `${htmlProgresionPj(c, h, activas)}<div class="acciones"><button class="btn btn-chico ${listaParaSubir(c, h, activas) ? "btn-primario" : ""}" data-subir="${esc(h.id)}" ${r.nivel >= 20 ? "disabled" : ""}>Subir nivel</button>
            ${h.sheet.estado?.concentracion ? `<button class="btn btn-chico" data-romper="${esc(h.id)}">Romper concentración</button>` : ""}
            ${h.caido ? `<button class="btn btn-chico" data-revivir="${esc(h.id)}">Volver a la vida</button>` : ""}
            ${h.jugadorUid ? `<button class="btn btn-chico" data-recuperar="${esc(h.id)}">Recuperar</button>`
              : h.mode === "pnj" || h.disponibilidad === "cubranme" ? `<a class="btn btn-chico" href="#/dm/c/${esc(id)}/h/${esc(h.id)}#quien">${h.mode === "pnj" ? "Dar a un jugador" : "Prestar"}</a>` : ""}</div>`
        })}
        ${activas.length ? `<div class="acciones">
          <button class="btn" data-descanso-grupo="corto">Descanso corto para todos</button>
          <button class="btn" data-descanso-grupo="largo">Descanso largo para todos</button>
        </div>
        ${porExperiencia(c) ? htmlExperienciaGrupo(c, activas) : ""}
        <div class="acciones"><button id="subir-grupo" class="btn ${!porExperiencia(c) || grupoListo(c, activas) ? "btn-primario" : ""}">Subir de nivel al grupo${porExperiencia(c) ? "" : " (hito)"}</button>
          <label class="casilla"><input type="checkbox" id="momento-nivel" checked> Guardarlo en el Memorial</label></div>
        <p class="nota">Suben juntos los que van con el grupo (y sus compañeros que lo siguen); los de experiencia propia o nivel fijo, aparte. Antes se guarda un punto de control automático, y cada jugador recibe un aviso para elegir sus mejoras.</p>` : ""}
        ${hojas.some(h => h.status === "pendiente") ? `<p class="nota">Hay personajes esperando tu revisión en <a href="#/dm/c/${esc(id)}/ajustes/jugadores">⚙ Jugadores</a>.</p>` : ""}
      </section>
      <section class="tarjeta">
        <h2>Puntos de control</h2>
        <p class="nota">Una foto de todas las hojas del grupo. Si algo sale mal, puedes volver a ella.</p>
        <form id="form-punto" class="formulario en-linea">
          <input name="nombre" required maxlength="60" placeholder="Ej. Cierre de sesión 12">
          <button class="btn btn-primario" type="submit">Guardar punto</button>
        </form>
        ${puntos.length ? `<ul class="lista">${puntos.slice(0, 20).map(pc => `
          <li><div><strong>${esc(pc.name)}</strong><small>${esc(fecha(pc.at))} · ${Object.keys(pc.sheets || {}).length} hojas${pc.auto ? " · automático" : ""}</small></div>
            <button class="btn btn-chico" data-restaurar="${esc(pc.id)}">Restaurar</button></li>`).join("")}</ul>` : ""}
      </section>`,
    ajustes: async () => `
      <h2 class="titulo-ajustes">Ajustes de la campaña</h2>
      ${htmlSegmentos([["jugadores", `Jugadores${pendientes.length ? ` <span class="insignia">${pendientes.length}</span>` : ""}`], ["reglas", "Reglas"], ["bibliotecas", "Bibliotecas"], ["almacenes", "Almacenes"], ["objetos", "Objetos clave"], ["datos", "Datos"]])}
      <div data-segmento="jugadores">
      <section class="tarjeta">
        <h2>Solicitudes ${pendientes.length ? `<span class="insignia">${pendientes.length}</span>` : ""}</h2>
        ${pendientes.length ? `<ul class="lista">
          ${pendientes.map(s => `
            <li data-id="${esc(s.id)}">
              <div><strong>${esc(s.fromName)}</strong><small>${s.type === "nuevo_personaje"
                ? `Nuevo personaje: ${esc(s.characterName || "")}`
                : s.characterName ? `Quiere unirse con ${esc(s.characterName)}` : "Quiere unirse"} · ${esc(fecha(s.createdAt))}</small></div>
              <div class="acciones">
                ${s.type === "nuevo_personaje" ? `<a class="btn" href="#/dm/c/${esc(id)}/h/${esc(s.sheetId)}">Revisar hoja</a>` : `
                <button class="btn btn-primario aprobar">Aprobar${s.characterName ? " solo la entrada" : ""}</button>
                <button class="btn rechazar">Rechazar</button>`}
              </div>
            </li>`).join("")}
        </ul>` : `<p class="nota">No hay solicitudes pendientes.</p>`}
      </section>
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
        <h2>Jugadores (${miembros.length})</h2>
        ${miembros.length ? `<ul class="lista">
          ${miembros.map(m => `
            <li data-uid="${esc(m.uid)}">
              <div><strong>${esc(m.name)}</strong><small>Desde ${esc(fecha(m.joinedAt))}</small></div>
              <button class="btn btn-peligro quitar">Quitar</button>
            </li>`).join("")}
        </ul>` : `<p class="nota">Todavía no hay jugadores. Comparte el código de invitación.</p>`}
      </section>
      </div>
      <div data-segmento="reglas">
      <section class="tarjeta">
        <form id="form-reglas" class="formulario">
          ${camposReglas(c.reglas, convoyEstado)}
          <button type="submit" class="btn btn-primario">Guardar reglas</button>
        </form>
      </section>
      </div>
      <div data-segmento="bibliotecas"><div id="ajustes-bibliotecas"></div></div>
      <div data-segmento="almacenes"><div id="ajustes-almacenes"></div></div>
      <div data-segmento="objetos"><div id="ajustes-objetos"></div></div>
      <div data-segmento="datos">
      <section class="tarjeta">
        <h2>Datos de la campaña</h2>
        <form id="form-editar" class="formulario">
          <label>Nombre <input name="nombre" required maxlength="60" value="${esc(c.name)}"></label>
          <label>Descripción <textarea name="descripcion" rows="3" maxlength="500">${esc(c.description || "")}</textarea></label>
          <button type="submit" class="btn btn-primario">Guardar</button>
        </form>
      </section>
      <section class="tarjeta zona-peligro">
        <h2>Borrar campaña</h2>
        <p class="nota">Se borra para todos y no se puede deshacer: las copias de los personajes en esta campaña (con su progreso), el convoy,
          las sesiones, el Memorial, los encuentros y los avisos. Los personajes originales de cada jugador siguen en sus perfiles, como estaban
          antes de entrar. Si alguien quiere conservar su progreso, que exporte antes su hoja de campaña.</p>
        <form id="form-borrar-campana" class="formulario">
          <label>Para confirmar, escribe el nombre de la campaña <input name="confirmar" autocomplete="off" placeholder="${esc(c.name)}"></label>
          <button type="submit" class="btn btn-peligro">Borrar «${esc(c.name)}» para siempre</button>
        </form>
      </section>
      </div>`,
    avisos: async () => `
      <section class="tarjeta">
        <h2>Mensaje al grupo</h2>
        <form id="form-aviso" class="formulario">
          <label>Título <input name="titulo" required maxlength="80" placeholder="Ej. La sesión del sábado empieza a las 6"></label>
          <label>Detalle (opcional) <textarea name="texto" rows="2" maxlength="500"></textarea></label>
          <button class="btn btn-primario" type="submit">Enviar a todos</button>
        </form>
      </section>
      <section class="tarjeta"><h2>Avisos</h2>${await htmlAvisos(id, avisos, { convoyHref: `#/dm/c/${id}/convoy`, porAprobar: await aprobables(id, true) })}</section>`,
    convoy: () => `<div id="convoy"></div>`,
    comercio: () => `<div id="convoy"></div>`,
    cronica: () => htmlCronica(c, { soyDm: true, sesiones, hojas, momentos }),
  };
  const convoyEstado = seccion === "ajustes" ? await leerConvoy(id) : null;
  const [sesiones, momentos] = seccion === "cronica" ? await Promise.all([sesionesDe(id).catch(() => []), momentosDe(id, true).catch(() => [])]) : [[], []];
  vista.innerHTML = `${cabecera}<div class="con-barra">${await (SECCIONES[seccion] || SECCIONES.grupo)()}</div>${barra}`;
  if (seccion === "ajustes") {
    activarSegmentos(vista, `ajustes:${id}`, ["jugadores", "reglas", "bibliotecas", "almacenes", "objetos", "datos"].includes(extra) ? extra : null);
    montarAjustesBibliotecas(vista.querySelector("#ajustes-bibliotecas"), c);
    await montarAjustesAlmacenes(vista.querySelector("#ajustes-almacenes"), id);
    await montarObjetosClave(vista.querySelector("#ajustes-objetos"), id, hojas);
  }
  if (seccion === "convoy" || seccion === "comercio") await montarConvoy(vista, vista.querySelector("#convoy"), { cid: id, c, srd, soyDm: true, hojas: activas, comercio: seccion === "comercio" });
  if (seccion === "avisos") activarAprobar(vista, id, true);
  if (seccion === "combate") activarCombateDM(vista, id, { srd, hojas, c });
  if (seccion === "cronica") {
    activarCronica(vista, c, true, { sesiones, momentos, hojas });
    escuchar(collection(db, "campaigns", id, "sesiones"), () => refrescarVista(vista), firmaSesiones);
  }

  // Edit name and description
  const formBorrar = vista.querySelector("#form-borrar-campana");
  formBorrar?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const escrito = String(new FormData(formBorrar).get("confirmar") || "").trim();
    if (escrito.toLowerCase() !== String(c.name || "").trim().toLowerCase()) return toast("Escribe el nombre exacto de la campaña para borrarla.", "error");
    if (!confirm(`Última confirmación: ¿borrar «${c.name}» para todos? No se puede deshacer.`)) return;
    conCarga(formBorrar.querySelector("button[type=submit]"), async () => {
      await borrarCampana(c);
      iniciarCampana("dm", true).catch(e => console.warn(e)); // the bell stops listening to it
      toast(`«${c.name}» se borró`);
      location.hash = "#/dm/campanas";
    });
  });
  const formEditar = vista.querySelector("#form-editar");
  formEditar?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const d = new FormData(formEditar);
    conCarga(formEditar.querySelector("button[type=submit]"), async () => {
      await editarCampana(id, { nombre: d.get("nombre").trim(), descripcion: d.get("descripcion").trim() });
      toast("Campaña actualizada");
      estado.render();
    });
  });

  // Campaign rules (carrying weight, convoy capacities)
  const formReglas = vista.querySelector("#form-reglas");
  formReglas?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const { reglas, capacidadObjetos, capacidadOro, modo } = leerReglas(new FormData(formReglas));
    conCarga(formReglas.querySelector("button[type=submit]"), async () => {
      await editarReglas(id, reglas);
      await configurarAlmacen(id, "estado", { capacidadObjetos, capacidadOro });
      if (modo !== (convoyEstado?.modo || "libre")) await cambiarModo(id, modo);
      toast("Reglas guardadas");
      estado.render();
    });
  });

  // Message to the party
  const formAviso = vista.querySelector("#form-aviso");
  formAviso?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const d = new FormData(formAviso);
    conCarga(formAviso.querySelector("button"), async () => {
      await enviarAviso(id, { tipo: "dm", titulo: d.get("titulo").trim(), texto: d.get("texto").trim(), para: "todos" });
      toast("Aviso enviado al grupo");
      estado.render();
    });
  });

  // Invite code
  vista.querySelector("#copiar")?.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(enlace);
      toast("Enlace copiado");
    } catch {
      prompt("Copia este enlace:", enlace);
    }
  });
  vista.querySelector("#regenerar")?.addEventListener("click", (ev) => {
    if (c.inviteCode && !confirm("El código actual dejará de funcionar. ¿Generar uno nuevo?")) return;
    conCarga(ev.currentTarget, async () => {
      await nuevoCodigo(id, c.name, c.inviteCode);
      toast("Nuevo código generado");
      estado.render();
    });
  });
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
    if (!solicitud || solicitud.type === "nuevo_personaje") return;
    li.querySelector(".aprobar").onclick = (ev) => conCarga(ev.currentTarget, async () => {
      await responderSolicitud(id, solicitud, true);
      toast(`${solicitud.fromName} se unió a la campaña`);
      estado.render();
    });
    li.querySelector(".rechazar").onclick = (ev) => conCarga(ev.currentTarget, async () => {
      await responderSolicitud(id, solicitud, false);
      // the character they sent with the request goes back to them too
      for (const h of hojas.filter(x => x.status === "pendiente" && x.ownerUid === solicitud.fromUid))
        await responderPersonaje(id, { id: `pj_${h.id}`, sheetId: h.id }, false, "No se aprobó la entrada a la campaña.").catch(e => console.warn(e));
      toast("Solicitud rechazada");
      estado.render();
    });
  });

  // Milestone level-up and checkpoints
  const subirNivel = async (lista) => {
    lista = [...lista, ...companerosQueSiguen(activas, lista).filter(h => (h.sheet.identidad.nivel || 1) < 20)];
    await crearPuntoControl(id, `Antes de subir de nivel (${lista.map(h => h.name).join(", ")})`, activas, true);
    for (const h of lista) {
      const hoja = structuredClone(h.sheet);
      const antes = calcular(srd, hoja).pgMax;
      hoja.identidad.nivel = Math.min(20, (hoja.identidad.nivel || 1) + 1);
      const despues = calcular(srd, hoja).pgMax;
      hoja.estado = hoja.estado || {};
      hoja.estado.pg = Math.min(despues, (hoja.estado.pg ?? antes) + (despues - antes));
      if (!quienElige(h)) { // PNJ (or lent PNJ): the recommended picks, straight away
        const n = hoja.identidad.nivel;
        const elegido = aplicarNivel(srd, hoja, n, sugerir(srd, hoja, n));
        await guardarHojaCampana(id, h.id, elegido, h.sheet, { rol: "dm", tipo: "levelup", motivo: `Nivel ${n} (PNJ, elecciones recomendadas)` });
        continue;
      }
      await guardarHojaCampana(id, h.id, hoja, h.sheet, { rol: "dm", tipo: "levelup", motivo: `Nivel ${hoja.identidad.nivel}` });
      await enviarAviso(id, { tipo: "nivel", titulo: `¡${h.name} subió a nivel ${hoja.identidad.nivel}!`,
        texto: "Abre su hoja para elegir sus mejoras.", para: [quienElige(h)], enlace: `#/jugador/c/${id}/h/${h.id}` }).catch(e => console.warn(e));
    }
  };
  // The DM can end anyone's concentration (the player gets a notice).
  vista.querySelectorAll("[data-romper]").forEach(b => {
    b.onclick = () => conCarga(b, async () => {
      const h = activas.find(x => x.id === b.dataset.romper);
      const k = h.sheet.estado.concentracion;
      await guardarHojaCampana(id, h.id, { ...h.sheet, estado: { ...h.sheet.estado, concentracion: null } }, h.sheet,
        { rol: "dm", tipo: "edit", motivo: `El DM rompió la concentración en ${k.nombre}` });
      if (controlDe(h) !== estado.user.uid) await enviarAviso(id, { tipo: "dm", titulo: `${h.name} perdió la concentración`, texto: `El DM terminó la concentración en ${k.nombre}.`, para: [controlDe(h)] }).catch(e => console.warn(e));
      toast(`Concentración de ${h.name} terminada`);
      estado.render();
    });
  });
  // Rests are given by the DM to the whole party (players don't have the rest buttons in a campaign).
  vista.querySelectorAll("[data-descanso-grupo]").forEach(b => {
    b.onclick = () => {
      const tipo = b.dataset.descansoGrupo;
      const nombre = tipo === "largo" ? "Descanso largo" : "Descanso corto";
      const descansarGrupo = async (texto = "") => {
        for (const h of activas.filter(x => !x.caido)) { // fallen characters (Memorial) don't rest
          await guardarHojaCampana(id, h.id, { ...h.sheet, estado: descansar(srd, h.sheet, tipo) }, h.sheet, { rol: "dm", tipo: "edit", motivo: `${nombre} del grupo${texto}` });
        }
        await enviarAviso(id, { tipo: "descanso", titulo: `${nombre} para el grupo`,
          texto: (tipo === "largo" ? "Recuperaron PG, espacios de conjuro y usos." : "Recuperaron sus usos de descanso corto.") + texto }).catch(e => console.warn(e));
        toast(`${nombre} para el grupo`);
        estado.render();
      };
      // the campaign asks for provisions: the DM picks the food (open storages + inventories) until the cost is covered
      if ((c.reglas || {})[tipo === "largo" ? "descansoLargo" : "descansoCorto"] === "provisiones") {
        return abrirDescansoProvisiones({ cid: id, srd, activas, tipo, nombre, descansarGrupo });
      }
      if (!confirm(`¿${nombre} para ${activas.length} personaje(s)?`)) return;
      conCarga(b, () => descansarGrupo());
    };
  });
  vista.querySelector("#subir-grupo")?.addEventListener("click", (ev) => {
    const grupo = subenConElGrupo(activas).filter(h => (h.sheet.identidad.nivel || 1) < 20 && !h.caido);
    if (!grupo.length) return toast("Nadie va con el grupo: sube a cada uno desde su tarjeta.", "error");
    if (!confirm(`¿Subir de nivel a ${grupo.length} personaje(s) del grupo?`)) return;
    const conMomento = vista.querySelector("#momento-nivel")?.checked;
    conCarga(ev.currentTarget, async () => {
      await subirNivel(grupo);
      if (conMomento) { // C2: the level-up leaves its moment in the Memorial
        const nivel = Math.max(...grupo.map(h => (h.sheet.identidad.nivel || 1) + 1));
        const sesion = sesionActual(c, await sesionesDe(id).catch(() => []));
        const m = momentoDeNivel(grupo, nivel, sesion);
        await crearMomento(id, m);
        await enviarAviso(id, { tipo: "momento", titulo: `Memorial: ${m.titulo}`, texto: m.texto, para: "todos" }).catch(e => console.warn(e));
      }
      toast("¡El grupo subió de nivel!"); estado.render();
    });
  });
  vista.querySelectorAll("[data-revivir]").forEach(b => {
    b.onclick = () => conCarga(b, async () => {
      const h = activas.find(x => x.id === b.dataset.revivir);
      await marcarCaido(id, h.id, null);
      toast(`${h.name} vuelve con el grupo`); estado.render();
    });
  });
  // The DM takes back a loaned character or a companion.
  vista.querySelectorAll("[data-recuperar]").forEach(b => {
    b.onclick = () => conCarga(b, async () => {
      const h = activas.find(x => x.id === b.dataset.recuperar);
      await recuperar(id, h);
      toast(`${h.name} ya no lo lleva ${h.jugadorNombre || "nadie"}`);
      estado.render();
    });
  });
  // A9: how each sheet levels (group / own XP / fixed / with its companion) and giving XP
  vista.querySelectorAll("[data-progresion]").forEach(sel => {
    sel.onchange = async () => {
      const nuevo = sel.value; // read before anything touches the control
      sel.disabled = true;
      const h = activas.find(x => x.id === sel.dataset.progresion);
      const hoja = structuredClone(h.sheet);
      if (nuevo === "grupo") delete hoja.identidad.progresion; else hoja.identidad.progresion = nuevo;
      if (nuevo === "individual" && hoja.identidad.xp == null) hoja.identidad.xp = Math.max(umbral(hoja.identidad.nivel || 1), c.xpGrupo || 0);
      try {
        await guardarHojaCampana(id, h.id, hoja, h.sheet, { rol: "dm", tipo: "edit", motivo: `Progresión: ${PROGRESIONES.find(([v]) => v === nuevo)[1]}` });
      } catch (e) { sel.disabled = false; return toast(mensajeError(e), "error"); }
      toast(`${h.name}: ${PROGRESIONES.find(([v]) => v === nuevo)[1].toLowerCase()}`);
      estado.render();
    };
  });
  const formXp = vista.querySelector("#form-xp");
  if (formXp) formXp.onsubmit = (ev) => {
    ev.preventDefault();
    const d = new FormData(formXp);
    const cantidad = Math.max(1, Math.floor(Number(d.get("cantidad")) || 0));
    conCarga(formXp.querySelector("button"), async () => {
      await darExperiencia({ cid: id, c, activas, cantidad, destino: d.get("destino") || "grupo", motivo: d.get("motivo").trim() });
      toast(`+${cantidad} PX`);
      estado.render();
    });
  };
  vista.querySelectorAll("[data-subir]").forEach(b => {
    b.onclick = () => {
      const h0 = activas.find(x => x.id === b.dataset.subir);
      const lim = limiteNivel(c, activas);
      if ((h0.sheet.identidad.nivel || 1) + 1 > lim && progresionDe(h0) !== "dueno"
        && !confirm(`${h0.name} quedaría por encima del límite (nivel ${lim}: grupo + ${difNivel(c)}). ¿Subirlo igual?`)) return;
      subirUno(b);
    };
  });
  const subirUno = (b) => conCarga(b, async () => {
      const h = activas.find(x => x.id === b.dataset.subir);
      await subirNivel([h]);
      toast(`${h.name} subió de nivel`);
      estado.render();
    });
  const formP = vista.querySelector("#form-punto");
  formP?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    conCarga(formP.querySelector("button"), async () => {
      await crearPuntoControl(id, new FormData(formP).get("nombre").trim(), activas);
      toast("Punto de control guardado");
      estado.render();
    });
  });
  vista.querySelectorAll("[data-restaurar]").forEach(b => {
    b.onclick = () => {
      const pc = puntos.find(x => x.id === b.dataset.restaurar);
      if (!confirm(`¿Restaurar "${pc.name}"? Las hojas vuelven a como estaban en ese momento; los cambios posteriores quedan en el historial.`)) return;
      conCarga(b, async () => {
        for (const [sid, guardado] of Object.entries(pc.sheets || {})) {
          const actual = hojas.find(h => h.id === sid);
          if (actual) await guardarHojaCampana(id, sid, guardado.sheet, actual.sheet, { rol: "dm", tipo: "restore", motivo: pc.name });
        }
        toast("Punto de control restaurado");
        estado.render();
      });
    };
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

// Ends a loan or companionship and tells whoever had it (and the owner, for a player's character).
async function recuperar(cid, h) {
  await liberarHoja(cid, h.id);
  const para = [h.jugadorUid, ...(h.mode === "pnj" ? [] : [h.ownerUid])].filter(Boolean);
  await enviarAviso(cid, { tipo: "personaje", titulo: `${h.name} volvió con ${h.mode === "pnj" ? "el DM" : h.ownerName || "su dueño"}`, para }).catch(e => console.warn(e));
}

// "Quién lo lleva" on the DM's sheet page: lend a PNJ, give it as a companion or for good, or lend a player's
// character whose owner asked for cover. Returns the HTML; `activarQuien` wires it.
function htmlQuien(h, c, activas, entrega) {
  const pnj = h.mode === "pnj";
  // a PNJ can go to any member (the DM too, if they also play); a player's character to anyone but its owner
  const miembros = Object.entries(c.members || {}).map(([uid, m]) => ({ uid, nombre: m.name || "Jugador" }))
    .filter(m => pnj || m.uid !== h.ownerUid).sort((a, b) => a.nombre.localeCompare(b.nombre));
  let cuerpo;
  if (h.jugadorUid) {
    cuerpo = `<p><strong>${esc(textoAsignacion(h, activas))}</strong> · lo lleva ${esc(h.jugadorNombre || "un jugador")}.</p>
      <button class="btn" data-recuperar-hoja>Recuperar</button>`;
  } else if (entrega) {
    cuerpo = `<p>Le ofreciste a <strong>${esc(entrega.paraNombre)}</strong> quedarse con ${esc(h.name)} como su personaje. Falta que acepte.</p>
      <button class="btn" data-retirar-entrega>Retirar la oferta</button>`;
  } else if (!miembros.length) {
    cuerpo = `<p class="nota">Aún no hay jugadores en la campaña.</p>`;
  } else if (!pnj && h.disponibilidad !== "cubranme") {
    cuerpo = `<p class="nota">${h.disponibilidad === "bloqueado" ? `${esc(h.ownerName || "Su dueño")} falta y lo bloqueó: nadie lo usa.`
      : `Lo lleva ${esc(h.ownerName || "su dueño")}. Si va a faltar y marca "Cúbranme", podrás prestárselo a otro jugador.`}</p>`;
  } else {
    const opcion = (valor, titulo, texto, marcado = false) => `<label class="opcion"><input type="radio" name="como" value="${valor}" ${marcado ? "checked" : ""}>
      <span class="opcion-cuerpo"><strong>${titulo}</strong><small>${texto}</small></span></label>`;
    cuerpo = `${!pnj ? `<p class="nota">${esc(h.ownerName || "Su dueño")} va a faltar y pidió que alguien lo cubra.</p>` : ""}
      <form id="form-quien" class="formulario">
        <label>1. ¿Quién lo va a llevar? <select name="jugador">${miembros.map(m => `<option value="${esc(m.uid)}">${esc(m.nombre)}</option>`).join("")}</select></label>
        ${pnj ? `<fieldset class="como-quien"><legend>2. ¿Cómo?</legend>
          ${opcion("prestamo", "Préstamo", "Lo juega por un tiempo (una sesión, un arco). Lo recuperas cuando quieras.", true)}
          ${opcion("acompanante", "Acompañante", "Viaja junto a uno de sus personajes (una mascota, un escudero…). Sale a su lado en Grupo.")}
          <label data-campo="acompana" class="sub-opcion" hidden>¿De cuál de sus personajes? <select name="acompana"></select></label>
          ${opcion("principal", "Para siempre", "Se lo regalas: pasa a ser su personaje. Tiene que aceptarlo. Tu original sigue siendo tuyo.")}
        </fieldset>` : `<input type="hidden" name="como" value="prestamo">`}
        <button class="btn btn-primario" type="submit">${pnj ? "Dar" : "Prestar"}</button>
      </form>`;
  }
  return `<section class="tarjeta" id="quien"><h2>Quién lo lleva</h2>${cuerpo}</section>`;
}

function activarQuien(vista, cid, h, c, activas) {
  vista.querySelector("[data-recuperar-hoja]")?.addEventListener("click", (ev) => conCarga(ev.currentTarget, async () => {
    await recuperar(cid, h);
    toast(`${h.name} volvió`);
    estado.render();
  }));
  vista.querySelector("[data-retirar-entrega]")?.addEventListener("click", (ev) => conCarga(ev.currentTarget, async () => {
    await retirarEntrega(cid, h.id);
    toast("Oferta retirada");
    estado.render();
  }));
  const form = vista.querySelector("#form-quien");
  if (!form) return;
  const jugador = form.querySelector('[name="jugador"]');
  const campo = form.querySelector('[data-campo="acompana"]');
  const radioAcomp = form.querySelector('input[name="como"][value="acompanante"]');
  // the companion goes with one of the chosen player's own characters
  const susPj = () => activas.filter(x => x.id !== h.id && x.mode !== "pnj" && x.ownerUid === jugador.value);
  const ver = () => {
    if (!campo) return;
    const lista = susPj();
    const nombre = jugador.selectedOptions[0]?.textContent || "";
    campo.querySelector("select").innerHTML = lista.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join("");
    radioAcomp.disabled = !lista.length;
    radioAcomp.closest(".opcion").querySelector("small").textContent = lista.length
      ? "Viaja junto a uno de sus personajes (una mascota, un escudero…). Sale a su lado en Grupo."
      : `${nombre} no tiene personajes en esta campaña.`;
    if (!lista.length && radioAcomp.checked) form.querySelector('input[name="como"][value="prestamo"]').checked = true;
    campo.hidden = !radioAcomp.checked || !lista.length;
  };
  jugador.addEventListener("change", ver);
  form.querySelectorAll('input[name="como"]').forEach(r => r.addEventListener("change", ver));
  ver();
  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const d = new FormData(form);
    const tipo = d.get("como");
    const uid = d.get("jugador");
    const acompanaA = tipo === "acompanante" ? d.get("acompana") : null;
    if (tipo === "acompanante" && !acompanaA) return toast("Elige a qué personaje acompaña.", "error");
    const nombre = c.members?.[uid]?.name || "Jugador";
    conCarga(form.querySelector("button"), async () => {
      if (tipo === "principal") {
        if (!confirm(`¿Regalarle ${h.name} a ${nombre}? Si acepta, será su personaje.`)) return;
        await ofrecerEntrega(cid, h, { uid, nombre });
        await enviarAviso(cid, { tipo: "personaje", titulo: `El DM te ofrece a ${h.name}`, texto: "Acéptalo en Mis personajes para que sea tuyo.",
          para: [uid], enlace: "#/jugador" }).catch(e => console.warn(e));
        toast(`Le ofreciste ${h.name} a ${nombre}`);
      } else {
        await asignarHoja(cid, h.id, { uid, nombre, asignacion: tipo, acompanaA });
        const de = activas.find(x => x.id === acompanaA);
        await enviarAviso(cid, { tipo: "personaje",
          titulo: tipo === "acompanante" ? `${h.name} acompaña a ${de?.name || "tu personaje"}` : h.mode === "pnj" ? `El DM te prestó a ${h.name}` : `Cubres a ${h.name}`,
          texto: "Lo encuentras arriba en tu hoja de la campaña y en Mis personajes.", para: [uid], enlace: `#/jugador/c/${cid}/h/${h.id}` }).catch(e => console.warn(e));
        if (h.mode !== "pnj") await enviarAviso(cid, { tipo: "personaje", titulo: `${nombre} cubre a ${h.name}`, para: [h.ownerUid] }).catch(e => console.warn(e));
        toast(tipo === "acompanante" ? `${h.name} acompaña a ${de?.name}` : `${nombre} lleva a ${h.name}`);
      }
      estado.render();
    });
  });
}

// DM: review a character sheet in their campaign, approve or reject it, and add custom traits.
export async function vistaHojaDM(vista, cid, sid) {
  cargando(vista);
  let srd, h, c, historial, avisos, pendientes, hojas, entregas;
  try {
    [srd, h, c, avisos, pendientes] = await Promise.all([cargarSrd(), leerHojaCampana(cid, sid), leerCampana(cid), misAvisos(cid, true), solicitudesPendientes(cid)]);
    if (!h || !c || c.dmUid !== estado.user.uid) throw new Error("No encontramos esta hoja o no eres el DM de la campaña.");
    [historial, hojas, entregas] = await Promise.all([historialHoja(cid, sid), hojasDeCampana(cid), entregasDeCampana(cid).catch(() => [])]);
  } catch (e) {
    vista.innerHTML = `<p class="error">${esc(mensajeError(e))}</p><a href="#/dm/c/${esc(cid)}" class="btn">Volver</a>`;
    return;
  }
  let guardada = structuredClone(h.sheet); // exactly what is stored now
  const guardarDM = async (hoja, tipo, motivo = "") => {
    guardada = await guardarHojaCampana(cid, sid, hoja, guardada, { rol: "dm", tipo, motivo });
  };
  const pendiente = h.status === "pendiente";
  const activas = hojas.filter(x => x.status === "activo");
  // The same switch players have: the other characters this player plays here (companions, loans).
  const selector = htmlSelectorPj(activas.filter(x => controlDe(x) === controlDe(h) && controlDe(h) !== estado.user.uid), sid, (x) => `#/dm/c/${cid}/h/${x.id}`, null, coloresDeCampana(activas));
  const r = calcular(srd, h.sheet);
  const aj = h.sheet.ajustes || {};
  const TIPOS = { edit: "Edición", force: "Cambio forzado", revert: "Reversión", restore: "Restaurado desde punto de control", levelup: "Subida de nivel" };
  const alertasGestion = () => { const n = historial.filter(x => x.alert).length; return n ? `<span class="insignia">${n}</span>` : ""; };
  function htmlHistorial() {
    const alertas = historial.filter(x => x.alert).length;
    return htmlPlegable(`hoja:${cid}:${sid}`, "Historial de cambios", `
      <p class="nota">Cada cambio queda registrado y nadie puede borrarlo. Las alertas marcan oro u objetos que aumentaron sin pasar por ti, y las elecciones de subida de nivel que hizo el jugador.</p>
      ${historial.length ? `<ul class="lista historial">${historial.slice(0, 40).map(x => `
        <li class="${x.alert ? "con-alerta" : ""}">
          <div><strong>${esc(x.byName || "")}</strong> <small>${esc(TIPOS[x.kind] || x.kind)} · ${esc(fechaHora(x.at))}</small>
            <small>Cambió: ${esc((x.campos || []).join(", ") || "—")}${x.reason ? ` · Motivo: ${esc(x.reason)}` : ""}</small>
            ${x.alert ? `<span class="estado mal">Alerta</span>` : ""}</div>
          <button class="btn btn-chico" data-revertir="${esc(x.id)}">Volver a antes de esto</button>
        </li>`).join("")}</ul>` : `<p class="nota">Sin cambios todavía.</p>`}`,
      { extra: `${alertas ? `<span class="insignia">${alertas}</span>` : ""}<small class="plegable-cuenta">${historial.length > 40 ? "40+" : historial.length} ${historial.length === 1 ? "cambio" : "cambios"}</small>` });
  }

  vista.innerHTML = `
    ${htmlNav({ atras: { href: `#/dm/c/${cid}/grupo`, texto: `el grupo de ${c.name}` }, ruta: [{ texto: "Campañas", href: "#/dm/campanas" }, { texto: c.name, href: `#/dm/c/${cid}` }, { texto: h.name || "Personaje" }] })}
    ${pendiente ? `<section class="tarjeta destacada">
      <h2>Revisión de personaje</h2>
      <p><strong>${esc(h.ownerName || "Un jugador")}</strong> quiere jugar con este personaje en tu campaña. Revisa la hoja, añade rasgos por su historia si quieres, y apruébalo.</p>
      <label class="campo">Nota para el jugador (opcional) <input id="nota" maxlength="300"></label>
      ${porExperiencia(c) ? `<label class="campo">Cómo sube de nivel <select id="progresion-aprobar">${opcionesProgresion(h).map(([v, t]) => `<option value="${v}">${t}</option>`).join("")}</select>
        <small>${(h.sheet.identidad.nivel || 1) < nivelGrupo(activas) ? `Llega a nivel ${h.sheet.identidad.nivel || 1}; el grupo va en nivel ${nivelGrupo(activas)}. Puedes subirlo desde Grupo o darle experiencia propia.`
          : `El grupo va en nivel ${nivelGrupo(activas)}.`}</small></label>` : ""}
      <div class="acciones">
        <button id="aprobar" class="btn btn-primario">Aprobar personaje</button>
        <button id="rechazar" class="btn btn-peligro">Rechazar</button>
      </div>
    </section>` : ""}
    ${selector}
    ${htmlSegmentos([["hoja", "Hoja"], ["gestion", `Gestión del DM <span id="alertas-gestion">${alertasGestion()}</span>`]])}
    <div data-segmento="hoja"><div id="hoja" class="con-color color-pj-${coloresDeCampana(activas)[sid] ?? 0}"></div></div>
    <div data-segmento="gestion">
      <p class="nota">Lo que cambia toda la hoja. Los objetos se añaden en Equipo → Inventario y los rasgos propios en Rasgos.</p>
      ${pendiente ? "" : htmlQuien(h, c, activas, entregas.find(e => e.id === sid && e.estado === "ofrecida"))}
      ${pendiente ? "" : `<section class="tarjeta"><h2>Color de acento</h2>
        <p class="nota">Lo elige su jugador; tú puedes cambiarlo siempre, incluso repetir uno ocupado.</p>
        <form id="form-color">${htmlSelectorColor(coloresDeCampana(activas)[sid], ocupados(activas, sid), { forzar: true })}</form></section>`}

      <section class="tarjeta" id="historial">${htmlHistorial()}</section>
      <section class="tarjeta" id="desde-biblioteca"></section>

      <section class="tarjeta">
        <h2>Forzar valores</h2>
        <p class="nota">Como DM puedes fijar cualquier valor; reemplaza la versión del jugador y queda en el historial. Deja vacío para usar el valor calculado por las reglas.</p>
        <form id="form-forzar" class="formulario">
          <div class="formulario en-linea">
            <label>Nivel <input name="nivel" type="number" min="1" max="20" value="${h.sheet.identidad.nivel}"></label>
            <label>PG máximos <input name="pgMax" type="number" min="1" placeholder="${r.pgCalculado}" value="${aj.pgMax ?? ""}"></label>
            <label>CA <input name="ca" type="number" min="1" placeholder="${r.caCalculada}" value="${aj.ca ?? ""}"></label>
          </div>
          <div class="formulario en-linea seis">
            ${CARS.map(k => `<label>${k.toUpperCase()} <input name="car_${k}" type="number" min="1" max="30" value="${h.sheet.caracteristicas[k]}"></label>`).join("")}
          </div>
          <label>Motivo (lo verá el jugador) <input name="motivo" maxlength="200"></label>
          <button class="btn btn-primario" type="submit">Guardar cambios</button>
        </form>
      </section>
    </div>
    <div class="con-barra"></div>
    ${htmlBarra(pestanasDM(cid, sinLeer(avisos).length), "grupo")}`;
  vigilarAvisos(vista, cid, true);
  vigilarConvoy(vista, cid, true);
  await prepararBibliotecas(c).catch(e => console.warn(e)); // D2: objects of the campaign's libraries in "+ Añadir objetos"
  const jugable = montarHojaJugable(vista.querySelector("#hoja"), srd, h.sheet, async (hoja, _antes, motivo) => { await guardarDM(hoja, "edit", motivo); return guardada; }, toast, {
    modo: "dm", reglas: c.reglas || { carga: "libre" }, xp: infoXp(c, h, activas),
    extrasObjetos: () => objetosDeCampana(cid), alUsarObjetos: (objs) => revelarObjetos(c, objs),
    alPrivados: (lista) => guardarNotasObjetos(cid, lista).then(() => toast("Nota privada guardada (⚙ → Objetos clave)")).catch(e => toast(mensajeError(e), "error"))
  });
  activarQuien(vista, cid, h, c, activas);
  // D6: species, background, feat or subclass from the libraries active in this campaign
  montarDesdeBiblioteca(vista.querySelector("#desde-biblioteca"), elementosDeCampana(cid), async (el) => {
    await guardarDM(aplicarElementoAHoja(guardada, el), "edit", `${el.nombre} (de la biblioteca)`);
    toast(`${el.nombre} aplicado`); estado.render();
  }, { titulo: "Desde las bibliotecas de la campaña" });
  vista.querySelector("#form-color")?.addEventListener("change", (ev) => {
    ponerColor(cid, sid, Number(ev.target.value)).then(() => { toast("Color guardado"); estado.render(); }).catch(e => toast(mensajeError(e), "error"));
  });
  // Hoja | Gestión del DM: the DM's whole-sheet tools live apart, so they don't follow every tab of the sheet
  activarSegmentos(vista, `dm:${sid}`, location.hash.endsWith("#quien") ? "gestion" : null);
  if (location.hash.endsWith("#quien")) vista.querySelector("#quien")?.scrollIntoView();

  const solicitudId = `pj_${sid}`;
  vista.querySelector("#aprobar")?.addEventListener("click", (ev) => conCarga(ev.currentTarget, async () => {
    // a character sent together with the join request: approving it lets the player in too
    const entrada = (await solicitudesPendientes(cid)).find(x => x.type === "unirse" && x.fromUid === h.ownerUid);
    if (entrada) await responderSolicitud(cid, entrada, true);
    const { color, pendiente } = colorParaHoja(activas.filter(x => x.id !== sid), h.colorPreferido);
    await responderPersonaje(cid, { id: solicitudId, sheetId: sid }, true, vista.querySelector("#nota").value, color, pendiente);
    const prog = vista.querySelector("#progresion-aprobar")?.value || "grupo";
    if (prog !== "grupo") { // A9: approved with its own levelling rule
      const hoja = structuredClone(h.sheet);
      hoja.identidad.progresion = prog;
      if (prog === "individual") hoja.identidad.xp = umbral(hoja.identidad.nivel || 1);
      await guardarHojaCampana(cid, sid, hoja, h.sheet, { rol: "dm", tipo: "edit", motivo: `Aprobado con ${PROGRESIONES.find(([v]) => v === prog)[1].toLowerCase()}` });
    }
    await enviarAviso(cid, { tipo: "personaje", titulo: `${h.name} fue aprobado en ${c.name}`, texto: vista.querySelector("#nota").value,
      para: [h.ownerUid], enlace: `#/jugador/c/${cid}/h/${sid}` }).catch(e => console.warn(e));
    toast(`${h.name} se unió a ${c.name}`);
    location.hash = `#/dm/c/${cid}/grupo`;
  }));
  vista.querySelector("#rechazar")?.addEventListener("click", (ev) => {
    if (!confirm("¿Rechazar este personaje? El jugador podrá corregirlo y enviarlo de nuevo.")) return;
    conCarga(ev.currentTarget, async () => {
      await responderPersonaje(cid, { id: solicitudId, sheetId: sid }, false, vista.querySelector("#nota").value);
      await enviarAviso(cid, { tipo: "personaje", titulo: `${h.name} no fue aprobado`, texto: vista.querySelector("#nota").value || "Revisa la hoja y vuelve a enviarla.",
        para: [h.ownerUid] }).catch(e => console.warn(e));
      toast("Personaje rechazado");
      location.hash = `#/dm/c/${cid}/grupo`;
    });
  });

  const activarHistorial = () => vista.querySelectorAll("[data-revertir]").forEach(b => {
    b.onclick = () => {
      const x = historial.find(y => y.id === b.dataset.revertir);
      if (!confirm("La hoja volverá a como estaba antes de este cambio (y se perderán los cambios posteriores). ¿Continuar?")) return;
      conCarga(b, async () => { await guardarDM(x.antes, "revert", "Reversión del DM"); toast("Hoja restaurada"); estado.render(); });
    };
  });
  activarHistorial(); activarPlegables(vista);

  // Live: the player's changes appear in the sheet and in the history as they happen.
  escuchar(doc(db, "campaigns", cid, "sheets", sid), async (nueva) => {
    if (!nueva) return refrescarVista(vista);
    if (nueva.status !== h.status || (nueva.jugadorUid || null) !== (h.jugadorUid || null) || (nueva.disponibilidad || null) !== (h.disponibilidad || null)
      || nueva.ownerUid !== h.ownerUid) return refrescarVista(vista);
    guardada = structuredClone(nueva.sheet);
    if (jugable.recibir(nueva.sheet)) toast(`${nueva.name || "El jugador"} actualizó su hoja`);
    try {
      historial = await historialHoja(cid, sid);
      const sec = vista.querySelector("#historial");
      if (sec) { sec.innerHTML = htmlHistorial(); activarHistorial(); activarPlegables(sec); }
      const insignia = vista.querySelector("#alertas-gestion");
      if (insignia) insignia.innerHTML = alertasGestion();
    } catch (e) { console.warn(e); }
  }, (x) => x && { sheet: x.sheet, status: x.status, j: x.jugadorUid || null, d: x.disponibilidad || null, o: x.ownerUid });

  const formF = vista.querySelector("#form-forzar");
  formF.onsubmit = (ev) => {
    ev.preventDefault();
    const d = new FormData(formF);
    const hoja = structuredClone(guardada);
    hoja.identidad.nivel = Math.max(1, Math.min(20, Number(d.get("nivel")) || 1));
    hoja.ajustes = hoja.ajustes || {};
    for (const campo of ["pgMax", "ca"]) {
      const v = d.get(campo);
      if (v === "") delete hoja.ajustes[campo]; else hoja.ajustes[campo] = Number(v);
    }
    for (const k of CARS) hoja.caracteristicas[k] = Number(d.get(`car_${k}`)) || hoja.caracteristicas[k];
    conCarga(formF.querySelector("button"), async () => {
      await guardarDM(hoja, "force", d.get("motivo").trim());
      toast("Cambios guardados");
      estado.render();
    });
  };
}

function fechaHora(ts) {
  const d = ts?.toDate ? ts.toDate() : null;
  return d ? d.toLocaleString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
}

// ---------- DM's own characters (#/dm/p/{id}) ----------
export async function vistaPersonajeDM(vista, id) {
  cargando(vista);
  let srd, p, campanas;
  try {
    [srd, p, campanas] = await Promise.all([cargarSrd(), leerPersonaje(id), misCampanasDM()]);
  } catch (e) {
    vista.innerHTML = `<p class="error">${esc(mensajeError(e))}</p><a href="#/dm" class="btn">Volver</a>`;
    return;
  }
  if (!p || p.ownerUid !== estado.user.uid) {
    vista.innerHTML = `<p class="error">Este personaje no existe.</p><a href="#/dm" class="btn">Volver</a>`;
    return;
  }
  p = await limpiarEntregados(p); // campaigns where it was handed over to a player for good leave its list
  const disponibles = campanas.filter(c => !(p.campaigns || []).some(x => x.campaignId === c.id));
  vista.innerHTML = `
    ${(recordarVisita("dm", location.hash, p.name || "Personaje"), "")}${htmlNav({ atras: { href: "#/dm/personajes", texto: "Personajes" }, ruta: [{ texto: "Personajes", href: "#/dm/personajes" }, { texto: p.name || "Personaje" }], extra: await cambiarPersonaje(p.id, "dm") })}
    <header class="cabecera-campana"><span class="etiqueta etiqueta-pnj">Personaje del DM</span>
      <span class="sub">Tu original: edítalo con libertad. En cada campaña juega una copia como PNJ.</span></header>
    ${htmlSegmentos([["hoja", "Hoja"], ["editar", "Editar"], ["campanas", "Campañas"]])}
    <div data-segmento="hoja">${p.modoLibre ? `<p class="nota franja-libre">Modo libre activo: sus herramientas están en <strong>Editar</strong>.</p>` : ""}<div id="hoja"></div></div>
    <div data-segmento="campanas">
    <section class="tarjeta">
      <h2>Campañas</h2>
      ${(p.campaigns || []).length ? `<ul class="lista">${p.campaigns.map(c => `
        <li><div><strong><a href="#/dm/c/${esc(c.campaignId)}/h/${esc(c.sheetId)}">${esc(c.campaignName)}</a></strong><small>PNJ</small></div>
          <a class="btn btn-chico" href="#/dm/c/${esc(c.campaignId)}/h/${esc(c.sheetId)}#quien">Dar a un jugador</a></li>`).join("")}</ul>`
        : `<p class="nota">Aún no está en ninguna campaña.</p>`}
      ${disponibles.length ? `<form id="form-pnj" class="formulario en-linea">
        <select name="campana">${disponibles.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("")}</select>
        <button class="btn btn-primario" type="submit">Añadir como PNJ</button>
      </form><p class="nota">Entra activo al Grupo con la etiqueta PNJ. Los cambios en la campaña no tocan este original. Desde la campaña puedes prestárselo a un jugador, dárselo como acompañante o para siempre.</p>` : ""}
    </section>
    </div>
    <div data-segmento="editar">
    <section class="tarjeta">
      <h2>Editar el original</h2>
      <p class="nota">Este es tu original: aquí cambias lo que quieras. Las copias de cada campaña son aparte y no se tocan desde aquí.</p>
      <div id="modo-libre"></div>
      <div class="acciones">
        <button id="copiar" class="btn">Copiar personaje</button>
        <button id="exportar" class="btn">Exportar JSON</button>
        <button id="eliminar" class="btn btn-peligro">Eliminar</button>
      </div>
    </section>
    </div>`;
  activarSegmentos(vista, `pdm:${p.id}`);
  montarModoLibre(vista.querySelector("#modo-libre"), { personaje: p, srd, perfil: "dm" });
  montarHojaJugable(vista.querySelector("#hoja"), srd, p.sheet, (hoja) => guardarPersonaje(p.id, hoja), toast);
  vista.querySelector("#exportar").onclick = (ev) => conCarga(ev.currentTarget, async () => {
    const fresco = await leerPersonaje(p.id); // the sheet as saved now, with the latest changes
    descargarPersonaje(fresco.sheet);
  });

  vista.querySelector("#form-pnj")?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const c = disponibles.find(x => x.id === new FormData(ev.target).get("campana"));
    conCarga(ev.target.querySelector("button"), async () => {
      const sid = await anadirPnjACampana(p, c);
      toast(`${p.name} se unió a ${c.name} como PNJ`);
      location.hash = `#/dm/c/${c.id}/h/${sid}`;
    });
  });
  vista.querySelector("#copiar").onclick = (ev) => conCarga(ev.currentTarget, async () => {
    const nuevo = await copiarPersonaje(p);
    toast("Copia creada");
    location.hash = `#/dm/p/${nuevo}`;
  });
  vista.querySelector("#eliminar").onclick = (ev) => {
    if (!confirm(`¿Eliminar a ${p.name}? No se puede deshacer.`)) return;
    conCarga(ev.currentTarget, async () => {
      await eliminarPersonaje(p);
      toast("Personaje eliminado");
      location.hash = "#/dm";
    });
  };
}

// Rest with provisions: a catalog of the food the party can reach now (open storages and everyone's inventory), with a
// counter of points (long rest 100, short 25). Not enough: no rest, unless the DM rests without eating (it's noted).
async function abrirDescansoProvisiones({ cid, srd, activas, tipo, nombre, descansarGrupo }) {
  const coste = COSTE_DESCANSO[tipo];
  const almacenes = (await listaAlmacenes(cid)).filter(a => a.aid === "estado" || a.abierto);
  const elementos = [];
  for (const a of almacenes) for (const o of a.contenido.objetos) {
    const pts = puntosProvision(srd, o);
    if (pts && o.cantidad > 0) elementos.push({ ...o, clave: `a:${a.aid}:${o.id}`, nombre: srd.objetos[o.id]?.nombre || o.nombre, max: o.cantidad, pts, origen: { aid: a.aid }, donde: a.nombre, detalle: `${a.nombre} · ${pts} pts` });
  }
  for (const h of activas) for (const o of h.sheet.inventario?.objetos || []) {
    const pts = puntosProvision(srd, o);
    if (pts && o.cantidad > 0) elementos.push({ ...o, clave: `h:${h.id}:${o.id}`, nombre: srd.objetos[o.id]?.nombre || o.nombre, max: o.cantidad, pts, origen: { sid: h.id }, donde: h.name, detalle: `${h.name} · ${pts} pts` });
  }
  const puntos = (cesta) => cesta.reduce((t, x) => t + x.el.pts * x.cantidad, 0);
  const lugares = [...new Set(elementos.map(e => e.donde))];
  const catalogo = abrirCatalogo({
    titulo: `${nombre}: provisiones`, unidad: ["provisión", "provisiones"], buscar: "Buscar: pan, carne, provisiones…", vacioPermitido: true,
    elementos, max: (el) => el.max, mostrarHay: true,
    filtrosFijos: lugares.length > 1 ? [["donde", "Dónde", lugares.map(l => [l, l])]] : [],
    ordenes: [["pts", "Más puntos"], ["nombre", "Nombre"]],
    filtrar: (lista, f) => {
      const q = f.texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      return lista.filter(e => (!f.sub.donde || e.donde === f.sub.donde) && (!q || e.nombre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes(q)))
        .sort(f.orden === "nombre" ? (a, b) => a.nombre.localeCompare(b.nombre, "es") : (a, b) => b.pts - a.pts);
    },
    tarjeta: (el, lado) => htmlFichaObjeto(fichaObjeto(srd, el), { lado, cantidad: el.cantidad, compacta: true, chipsExtra: [{ t: el.donde, clase: "equipado" }] }),
    resumenCesta: (cesta) => { const p = puntos(cesta); return `<strong>${p} / ${coste} pts</strong>${p >= coste ? " · alcanza" : ` · faltan ${coste - p}`}`; },
    revisar: {
      boton: `${nombre} (consumir)`, ir: "Revisar",
      html: (items) => {
        const p = puntos(items);
        return `<p class="${p >= coste ? "estado ok" : "aviso-texto"}">${p} de ${coste} puntos${p > coste ? ` · sobran ${p - coste} (se gasta lo elegido)` : p < coste ? ` · faltan ${coste - p}` : ""}</p>
          ${elementos.length ? "" : `<p class="nota">El grupo no tiene provisiones a mano (en sus inventarios ni en almacenes abiertos).</p>`}
          <button type="button" class="btn" id="sin-consumir">Descansar sin consumir (decisión del DM)</button>`;
      },
      activar: (form) => {
        form.querySelector("#sin-consumir").onclick = (ev) => conCarga(ev.currentTarget, async () => {
          catalogo.cerrar();
          await descansarGrupo(" · sin consumir provisiones (decisión del DM)");
        });
      }
    },
    alConfirmar: async (cesta) => {
      const p = puntos(cesta);
      if (p < coste) return `Faltan ${coste - p} puntos de provisiones. Elige más comida o descansa sin consumir.`;
      const porAlmacen = {}, porHoja = {};
      for (const { el, cantidad } of cesta) {
        const o = { id: el.id, nombre: el.nombre, cantidad };
        if (el.origen.aid) (porAlmacen[el.origen.aid] ||= []).push(o); else (porHoja[el.origen.sid] ||= []).push(o);
      }
      const texto = `${nombre}: se comieron ${cesta.map(x => `${x.el.nombre}${x.cantidad > 1 ? ` ×${x.cantidad}` : ""}`).join(", ")}`;
      await consumirProvisiones(cid, { almacenes: porAlmacen, hojas: porHoja }, texto);
      // fresh sheets (the inventories just changed) before the rest itself
      const frescas = await hojasDeCampana(cid);
      for (const h of activas) { const f = frescas.find(x => x.id === h.id); if (f) h.sheet = f.sheet; }
      await descansarGrupo(` · ${p} puntos de provisiones`);
    }
  });
}

// ⚙ → Objetos clave: the custom objects with a private note or marked as key, where each one is now (who carries it, which
// storage) and its note, editable. An object that left the campaign shows as "Ya no está".
async function montarObjetosClave(caja, cid, hojas) {
  if (!caja) return;
  const [notas, alms] = await Promise.all([leerNotasObjetos(cid).catch(() => ({})), listaAlmacenes(cid).catch(() => [])]);
  const donde = (id) => [
    ...hojas.filter(h => h.status === "activo").filter(h => (h.sheet.inventario?.objetos || []).some(o => o.id === id)).map(h => `Lo lleva ${h.name}`),
    ...alms.filter(a => a.contenido.objetos.some(o => o.id === id)).map(a => `En ${a.nombre}`)];
  const lista = Object.entries(notas).sort((a, b) => (b[1].creado || 0) - (a[1].creado || 0));
  caja.innerHTML = `<section class="tarjeta"><h2>Objetos clave y notas</h2>
    <p class="nota">Los objetos propios a los que les pusiste una nota privada o marcaste como clave. Solo tú ves esto.</p>
    ${lista.length ? `<ul class="lista objetos-clave">${lista.map(([id, n]) => {
      const d = donde(id);
      return `<li data-nota="${esc(id)}"><div><strong>${esc(n.nombre || id)}</strong>
        <small>${d.length ? esc(d.join(" · ")) : "Ya no está en la campaña"}${n.clave ? " · clave" : ""}${n.oculto ? " · no se nota" : ""}</small></div>
        <form class="formulario" data-editar-nota="${esc(id)}"><textarea name="nota" rows="2" maxlength="600">${esc(n.nota || "")}</textarea>
          <div class="acciones"><button class="btn btn-chico btn-primario" type="submit">Guardar nota</button>
          <button class="btn btn-chico btn-peligro" type="button" data-borrar-nota="${esc(id)}">Olvidar</button></div></form></li>`;
    }).join("")}</ul>` : `<p class="nota">Aún no hay. Al crear un objeto propio en una recompensa, una oferta o la hoja de un personaje, usa «Solo para ti (DM)».</p>`}
  </section>`;
  caja.querySelectorAll("[data-editar-nota]").forEach(f => {
    f.onsubmit = (ev) => {
      ev.preventDefault();
      conCarga(f.querySelector("button[type=submit]"), async () => { await guardarNotasObjetos(cid, [], { [f.dataset.editarNota]: { nota: new FormData(f).get("nota").trim() } }); toast("Nota guardada"); });
    };
  });
  caja.querySelectorAll("[data-borrar-nota]").forEach(b => {
    b.onclick = () => {
      if (!confirm("¿Olvidar esta nota? El objeto sigue donde está.")) return;
      conCarga(b, async () => { await guardarNotasObjetos(cid, [], { [b.dataset.borrarNota]: null }); toast("Nota borrada"); estado.render(); });
    };
  });
}
