// Character builder: survey (or manual) → class → species → background → review → details → save.
import { htmlFiltros, activarFiltros, atributosFiltro } from "./filtros.js?v=202612180009";
import { cargarSrd } from "../srd.js?v=202612180009";
import { PREGUNTAS, puntuar, trasfondoSugerido, especieSugerida } from "../encuesta.js?v=202612180009";
import {
  construirAutomatico, calcular, cambiarPaquete, conjurosDeLista, tirarCaracteristicas, costoCompraPuntos,
  conSigno, CARS, bonosAutomaticos, equiparAutomatico
} from "../reglas.js?v=202612180009";
import { crearPersonaje, enviarACampana, leerPersonaje, guardarPersonaje } from "../personajes.js?v=202612180009";
import { tarjetaConjuro } from "./hoja.js?v=202612180009";
import { esc, toast, conCarga, cargando, mensajeError } from "../ui.js?v=202612180009";

// perfil "dm": the DM creating one of their own characters (separate draft, saved to the DM's Personajes).
let perfil = "player";
const CLAVE_BASE = "astradungeon.borrador";
let CLAVE = CLAVE_BASE;
const inicio = () => (perfil === "dm" ? "#/dm/personajes" : "#/jugador/personajes");
let srd, b, vista;

function guardarBorrador() {
  try { localStorage.setItem(CLAVE, JSON.stringify(b)); } catch { /* storage unavailable */ }
}
function leerBorrador() {
  try { return JSON.parse(localStorage.getItem(CLAVE)); } catch { return null; }
}
function borrarBorrador() {
  try { localStorage.removeItem(CLAVE); } catch { /* ignore */ }
}

const ESTRELLAS = (n) => "⭐".repeat(n);
const DIFICULTAD = { 1: "Fácil", 2: "Media", 3: "Compleja" };

export async function vistaCreador(v, { perfil: p = "player" } = {}) {
  vista = v;
  perfil = p;
  CLAVE = perfil === "dm" ? `${CLAVE_BASE}.dm` : CLAVE_BASE;
  cargando(vista, "Abriendo el creador de personajes…");
  try {
    srd = await cargarSrd();
  } catch (e) {
    vista.innerHTML = `<p class="error">${esc(mensajeError(e))}</p>`;
    return;
  }
  const previo = leerBorrador();
  if (previo?.editando) { b = previo; dibujar(); return; }
  if (previo?.paso && previo.paso !== "inicio") {
    b = previo;
    vista.innerHTML = `
      <section class="tarjeta angosta">
        <h1>Tienes un personaje a medias</h1>
        <p>¿Quieres seguir donde te quedaste o empezar de nuevo?</p>
        <div class="acciones">
          <button id="seguir" class="btn btn-primario">Seguir</button>
          <button id="nuevo" class="btn">Empezar de nuevo</button>
        </div>
      </section>`;
    vista.querySelector("#seguir").onclick = () => dibujar();
    vista.querySelector("#nuevo").onclick = () => { reiniciar(); dibujar(); };
    return;
  }
  reiniciar();
  dibujar();
}

function reiniciar() {
  b = { paso: "inicio", modo: null, respuestas: [], pregunta: 0, clase: null, especie: null, trasfondo: null, eleccionesEspecie: {}, hoja: null };
  borrarBorrador();
}

function ir(paso) {
  b.paso = paso;
  guardarBorrador();
  dibujar();
  window.scrollTo({ top: 0 });
}

function dibujar() {
  const pasos = { inicio: pasoInicio, encuesta: pasoEncuesta, resultados: pasoResultados, clase: pasoClase, especie: pasoEspecie, trasfondo: pasoTrasfondo, revision: pasoRevision, detalles: pasoDetalles };
  (pasos[b.paso] || pasoInicio)();
}

function progreso(actual) {
  const nombres = ["Clase", "Especie", "Trasfondo", "Ajustes", "Detalles"];
  return `<ol class="progreso">${nombres.map((n, i) => `<li class="${i < actual ? "hecho" : i === actual ? "actual" : ""}">${n}</li>`).join("")}</ol>`;
}

// ---------- Step: start ----------
function pasoInicio() {
  vista.innerHTML = `
    <a href="${inicio()}" class="migas">← Volver</a>
    <h1>Nuevo personaje</h1>
    <div class="rejilla">
      <button class="tarjeta opcion-grande" id="con-encuesta">
                <h3>Ayúdame a elegir</h3>
        <p>Responde 8 preguntas rápidas y te recomendamos las clases que mejor encajan contigo. Ideal si es tu primera vez.</p>
      </button>
      <button class="tarjeta opcion-grande" id="manual">
                <h3>Ya sé lo que quiero</h3>
        <p>Elige tú la clase, la especie y el trasfondo. Puedes ajustar todo o escribir tus propios valores.</p>
      </button>
    </div>`;
  vista.querySelector("#con-encuesta").onclick = () => { b.modo = "encuesta"; b.respuestas = []; b.pregunta = 0; ir("encuesta"); };
  vista.querySelector("#manual").onclick = () => { b.modo = "manual"; ir("clase"); };
}

// ---------- Step: survey ----------
function pasoEncuesta() {
  const i = b.pregunta;
  const p = PREGUNTAS[i];
  vista.innerHTML = `
    <div class="encuesta">
      <p class="sub">Pregunta ${i + 1} de ${PREGUNTAS.length}</p>
      <div class="barra-progreso"><span style="--pct:${Math.round((i / PREGUNTAS.length) * 100)}%"></span></div>
      <h1>${esc(p.texto)}</h1>
      <div class="respuestas">
        ${p.respuestas.map((r, j) => `<button class="respuesta ${b.respuestas[i] === j ? "elegida" : ""}" data-j="${j}">${esc(r.texto)}</button>`).join("")}
      </div>
      <div class="acciones">
        <button id="atras" class="btn">← Atrás</button>
      </div>
    </div>`;
  vista.querySelectorAll(".respuesta").forEach(boton => {
    boton.onclick = () => {
      b.respuestas[i] = Number(boton.dataset.j);
      if (i + 1 < PREGUNTAS.length) { b.pregunta = i + 1; ir("encuesta"); }
      else ir("resultados");
    };
  });
  vista.querySelector("#atras").onclick = () => {
    if (i === 0) ir("inicio"); else { b.pregunta = i - 1; ir("encuesta"); }
  };
}

// ---------- Step: survey results ----------
function pasoResultados() {
  const ranking = puntuar(srd.listaClases, b.respuestas);
  const top = ranking.slice(0, 3);
  vista.innerHTML = `
    ${progreso(0)}
    <h1>Tus clases recomendadas</h1>
    <p class="sub">Según tus respuestas, estas son las que mejor encajan contigo. Elige una.</p>
    <div class="rejilla-3">
      ${top.map((x, i) => tarjetaClase(x.clase, i === 0 ? "Mejor opción" : null, x.razones)).join("")}
    </div>
    <details class="mas-opciones">
      <summary>Ver todas las clases</summary>
      <div class="rejilla-3">${ranking.slice(3).map(x => tarjetaClase(x.clase)).join("")}</div>
    </details>
    <div class="acciones">
      <button id="repetir" class="btn">Repetir la encuesta</button>
    </div>`;
  activarTarjetasClase();
  vista.querySelector("#repetir").onclick = () => { b.respuestas = []; b.pregunta = 0; ir("encuesta"); };
}

// ---------- Step: class (manual) ----------
function pasoClase() {
  vista.innerHTML = `
    ${progreso(0)}
    <a href="#" class="migas" id="volver">← Atrás</a>
    <h1>Elige tu clase</h1>
    <div class="rejilla-3">${srd.listaClases.map(c => tarjetaClase(c)).join("")}</div>`;
  vista.querySelector("#volver").onclick = (ev) => { ev.preventDefault(); ir("inicio"); };
  activarTarjetasClase();
}

function tarjetaClase(c, insignia = null, razones = []) {
  return `<button class="tarjeta elegible ${b.clase === c.id ? "elegida" : ""}" data-clase="${c.id}">
    ${insignia ? `<span class="insignia-texto">${esc(insignia)}</span>` : ""}
    <h3>${esc(c.nombre)}</h3>
    <p>${esc(c.resumen)}</p>
    <p class="meta"><span>${esc(c.rol)}</span></p>
    <p class="meta"><span>Dificultad: ${ESTRELLAS(c.dificultad)} ${DIFICULTAD[c.dificultad]}</span></p>
    ${razones.length ? `<p class="razon">Porque ${esc(razones.join(" y "))}.</p>` : ""}
  </button>`;
}

function activarTarjetasClase() {
  vista.querySelectorAll("[data-clase]").forEach(t => {
    t.onclick = () => {
      if (b.clase !== t.dataset.clase) { b.hoja = null; b.especie = null; b.trasfondo = null; b.eleccionesEspecie = {}; }
      b.clase = t.dataset.clase;
      ir("especie");
    };
  });
}

// ---------- Step: species ----------
function pasoEspecie() {
  const sugerida = especieSugerida(b.clase);
  const sel = b.especie ? srd.especies[b.especie] : null;
  vista.innerHTML = `
    ${progreso(1)}
    <a href="#" class="migas" id="volver">← Atrás</a>
    <h1>Elige tu especie</h1>
    <p class="sub">Tu especie da rasgos especiales. No cambia tus puntuaciones de característica (eso lo hace el trasfondo).</p>
    <div class="rejilla-3">
      ${srd.listaEspecies.map(e => `<button class="tarjeta elegible ${b.especie === e.id ? "elegida" : ""}" data-especie="${e.id}">
        ${e.id === sugerida ? `<span class="insignia-texto">Sugerida</span>` : ""}
        <h3>${esc(e.nombre)}</h3><p>${esc(e.resumen)}</p>
        <p class="meta"><span>${esc(e.tamano.join(" o "))}</span><span>${e.velocidad} pies</span>${e.vision ? `<span>Visión ${e.vision} pies</span>` : ""}</p>
      </button>`).join("")}
    </div>
    ${sel ? `<section class="tarjeta" id="elecciones-especie">
      <h2>${esc(sel.nombre)}</h2>
      <ul class="rasgos-lista">${sel.rasgos.map(r => `<li><strong>${esc(r.nombre)}.</strong> ${esc(r.texto)}</li>`).join("")}</ul>
      ${(sel.elecciones || []).filter(el => el.tipo !== "habilidad" && el.tipo !== "dote_origen").map(el => campoEleccion(el, b.eleccionesEspecie[el.id])).join("")}
      ${sel.tamano.length > 1 ? `<label class="campo">Tamaño <select data-tamano>${sel.tamano.map(t => `<option ${b.eleccionesEspecie.tamano === t ? "selected" : ""}>${t}</option>`).join("")}</select></label>` : ""}
      <p class="nota">Las habilidades y dotes que da tu especie se eligen automáticamente; podrás cambiarlas en el paso de ajustes.</p>
      <div class="acciones"><button id="seguir" class="btn btn-primario">Continuar</button></div>
    </section>` : ""}`;
  vista.querySelector("#volver").onclick = (ev) => { ev.preventDefault(); ir(b.modo === "encuesta" ? "resultados" : "clase"); };
  vista.querySelectorAll("[data-especie]").forEach(t => {
    t.onclick = () => {
      if (b.especie !== t.dataset.especie) { b.eleccionesEspecie = {}; b.hoja = null; }
      b.especie = t.dataset.especie;
      const e = srd.especies[b.especie];
      for (const el of e.elecciones || []) {
        if (el.tipo === "caracteristica") {
          const clase = srd.clases[b.clase];
          const propia = clase.conjuros?.caracteristica;
          b.eleccionesEspecie[el.id] ??= el.opciones.includes(propia) ? propia : el.opciones.reduce((x, y) => clase.matriz[y] > clase.matriz[x] ? y : x);
        }
        else if (el.tipo !== "habilidad" && el.tipo !== "dote_origen") b.eleccionesEspecie[el.id] ??= el.recomendada || el.opciones[0].id;
      }
      guardarBorrador();
      pasoEspecie();
      vista.querySelector("#elecciones-especie")?.scrollIntoView({ behavior: "smooth" });
    };
  });
  vista.querySelectorAll("[data-eleccion]").forEach(s => {
    s.onchange = () => { b.eleccionesEspecie[s.dataset.eleccion] = s.value; b.hoja = null; guardarBorrador(); };
  });
  vista.querySelector("[data-tamano]")?.addEventListener("change", (ev) => { b.eleccionesEspecie.tamano = ev.target.value; b.hoja = null; guardarBorrador(); });
  vista.querySelector("#seguir")?.addEventListener("click", () => ir("trasfondo"));
}

function campoEleccion(el, valor) {
  const nombresCar = { int: "Inteligencia", sab: "Sabiduría", car: "Carisma" };
  const opciones = el.tipo === "caracteristica"
    ? el.opciones.map(o => ({ id: o, nombre: nombresCar[o] || o }))
    : el.opciones;
  const op = opciones.find(o => o.id === valor);
  return `<label class="campo">${esc(el.nombre)}
    <select data-eleccion="${el.id}">${opciones.map(o => `<option value="${o.id}" ${o.id === valor ? "selected" : ""}>${esc(o.nombre)}</option>`).join("")}</select>
    ${op?.texto ? `<small>${esc(op.texto)}</small>` : ""}</label>`;
}

// ---------- Step: background ----------
function pasoTrasfondo() {
  const clase = srd.clases[b.clase];
  const sugerido = trasfondoSugerido(clase, srd.listaTrasfondos);
  vista.innerHTML = `
    ${progreso(2)}
    <a href="#" class="migas" id="volver">← Atrás</a>
    <h1>Elige tu trasfondo</h1>
    <p class="sub">Tu trasfondo es lo que hacías antes de ser aventurero. Te da bonos a tres características, una dote, dos habilidades y equipo.</p>
    <div class="rejilla-2">
      ${srd.listaTrasfondos.map(t => `<button class="tarjeta elegible ${b.trasfondo === t.id ? "elegida" : ""}" data-trasfondo="${t.id}">
        ${t.id === sugerido.id ? `<span class="insignia-texto">Encaja con tu ${esc(clase.nombre.toLowerCase())}</span>` : ""}
        <h3>${esc(t.nombre)}</h3><p>${esc(t.resumen)}</p>
        <p class="meta"><span>Características: ${t.caracteristicas.map(c => c.toUpperCase()).join(", ")}</span></p>
        <p class="meta"><span>Dote: ${esc(srd.dotes[t.dote.id].nombre)}${t.dote.lista ? ` (${t.dote.lista === "Cleric" ? "clérigo" : "mago"})` : ""}</span></p>
        <p class="meta"><span>Habilidades: ${t.habilidades.map(h => srd.habilidades[h].nombre).join(", ")}</span></p>
      </button>`).join("")}
    </div>`;
  vista.querySelector("#volver").onclick = (ev) => { ev.preventDefault(); ir("especie"); };
  vista.querySelectorAll("[data-trasfondo]").forEach(t => {
    t.onclick = () => {
      if (b.trasfondo !== t.dataset.trasfondo) b.hoja = null;
      b.trasfondo = t.dataset.trasfondo;
      ir("revision");
    };
  });
}

// ---------- Step: review and adjust ----------
function construir() {
  b.hoja = construirAutomatico(srd, { clase: b.clase, especie: b.especie, trasfondo: b.trasfondo, eleccionesEspecie: b.eleccionesEspecie });
  if (b.eleccionesEspecie.tamano) b.hoja.identidad.tamano = b.eleccionesEspecie.tamano;
}

function pasoRevision() {
  if (!b.hoja) construir();
  const h = b.hoja;
  const clase = srd.clases[h.identidad.clase];
  const especie = srd.especies[h.identidad.especie];
  const trasfondo = srd.trasfondos[h.identidad.trasfondo];
  const r = calcular(srd, h);
  const scroll = window.scrollY;

  const listaHab = clase.habilidades.de === "todas" ? srd.listaHabilidades.map(x => x.id) : clase.habilidades.de;
  const fijas = new Set(trasfondo.habilidades);
  const costo = costoCompraPuntos(srd, h.caracteristicas);
  const bonos = h.identidad.bonosTrasfondo;
  const modoBonos = Object.values(bonos).includes(2) ? "21" : "111";

  vista.innerHTML = `
    ${progreso(3)}
    <a href="#" class="migas" id="volver">← Atrás</a>
    <h1>Tu ${esc(clase.nombre.toLowerCase())} ${esc(especie.nombre.toLowerCase())}</h1>
    <p class="sub">Ya armamos todo automáticamente con las opciones recomendadas. Si quieres, ajusta lo que gustes; si no, sigue al último paso.</p>

    <div class="resumen-vivo">
      <div class="dato"><span>CA</span><strong>${r.ca}</strong></div>
      <div class="dato"><span>PG</span><strong>${r.pgMax}</strong></div>
      <div class="dato"><span>Iniciativa</span><strong>${conSigno(r.iniciativa)}</strong></div>
      <div class="dato"><span>Velocidad</span><strong>${r.velocidad}</strong></div>
      ${r.magia.clase ? `<div class="dato"><span>CD conjuros</span><strong>${r.magia.clase.cd}</strong></div>` : ""}
    </div>

    <section class="tarjeta">
      <h2>Características</h2>
      <p class="nota">Valores base sugeridos para un ${esc(clase.nombre.toLowerCase())}. Puedes tirar dados aquí, escribir tu tirada física o tus propios valores; las reglas sugieren, no bloquean.</p>
      <div class="caracteristicas editar">
        ${CARS.map(c => `<label class="car">
          <span class="car-nombre">${c.toUpperCase()}</span>
          <input type="number" min="1" max="20" value="${h.caracteristicas[c]}" data-car="${c}">
          <span class="car-bono">${bonos[c] ? `+${bonos[c]} trasfondo` : "&nbsp;"}</span>
          <span class="car-valor-final">= ${r.caracteristicas[c].valor} (${conSigno(r.caracteristicas[c].mod)})</span>
        </label>`).join("")}
      </div>
      <div class="acciones">
        <button class="btn" id="usar-matriz">Usar los sugeridos</button>
        <button class="btn" id="tirar">Tirar dados (4d6)</button>
      </div>
      <details class="editar-cronica" id="tirada-fisica"><summary>Usar mi tirada (dados físicos)</summary>
        <p class="nota">Tira 4d6 seis veces, descarta el dado más bajo de cada tirada y escribe los seis totales. Los acomodamos según tu clase; luego puedes moverlos a mano.</p>
        <div class="formulario en-linea seis">${[0, 1, 2, 3, 4, 5].map(i => `<label>Tirada ${i + 1} <input type="number" min="3" max="18" inputmode="numeric" data-tirada="${i}"></label>`).join("")}</div>
        <button class="btn" id="usar-tirada" type="button">Acomodar mis tiradas</button>
      </details>
      <p class="nota">${costo != null ? `Compra de puntos: ${costo} de 27.` : "Valores personalizados (fuera de la compra de puntos)."}</p>
      <h3>Bonos del trasfondo (${esc(trasfondo.nombre)})</h3>
      <div class="formulario en-linea">
        <select id="modo-bonos"><option value="21" ${modoBonos === "21" ? "selected" : ""}>+2 a una y +1 a otra</option><option value="111" ${modoBonos === "111" ? "selected" : ""}>+1 a las tres</option></select>
        ${modoBonos === "21" ? `
          <select id="bono2">${trasfondo.caracteristicas.map(c => `<option value="${c}" ${bonos[c] === 2 ? "selected" : ""}>+2 ${c.toUpperCase()}</option>`).join("")}</select>
          <select id="bono1">${trasfondo.caracteristicas.map(c => `<option value="${c}" ${bonos[c] === 1 ? "selected" : ""}>+1 ${c.toUpperCase()}</option>`).join("")}</select>` : ""}
      </div>
    </section>

    <section class="tarjeta">
      <h2>Habilidades</h2>
      <p class="nota">Elige ${clase.habilidades.elegir} de tu clase. Las de tu trasfondo (${trasfondo.habilidades.map(x => srd.habilidades[x].nombre).join(", ")}) ya están incluidas.</p>
      <div class="casillas">
        ${listaHab.map(id => `<label class="casilla ${fijas.has(id) ? "fija" : ""}">
          <input type="checkbox" data-hab="${id}" ${h.elecciones.habilidadesClase.includes(id) || fijas.has(id) ? "checked" : ""} ${fijas.has(id) ? "disabled" : ""}>
          ${esc(srd.habilidades[id].nombre)}</label>`).join("")}
      </div>
      ${(especie.elecciones || []).filter(el => el.tipo === "habilidad").map(el => {
        const ops = el.opciones === "todas" ? srd.listaHabilidades.map(x => x.id) : el.opciones;
        return `<label class="campo">${esc(el.nombre)} (${esc(especie.nombre)})
          <select data-hab-especie="${el.id}">${ops.map(o => `<option value="${o}" ${h.identidad.eleccionesEspecie[el.id] === o ? "selected" : ""}>${esc(srd.habilidades[o].nombre)}</option>`).join("")}</select></label>`;
      }).join("")}
    </section>

    ${seccionEleccionesClase(h, clase, r)}
    ${seccionDotes(h)}
    ${seccionConjuros(h, clase)}
    ${seccionMaestrias(h, clase)}
    ${seccionEquipo(h, clase, trasfondo)}

    <div class="acciones fin">
      <button id="rehacer" class="btn">Volver a lo recomendado</button>
      <button id="seguir" class="btn btn-primario">Continuar</button>
    </div>`;
  window.scrollTo({ top: scroll });

  const rehacer = () => { guardarBorrador(); pasoRevision(); };
  vista.querySelector("#volver").onclick = (ev) => { ev.preventDefault(); ir("trasfondo"); };
  vista.querySelector("#rehacer").onclick = () => { construir(); rehacer(); toast("Restauramos las opciones recomendadas"); };
  vista.querySelector("#seguir").onclick = () => {
    const faltan = validar(h, clase);
    if (faltan.length && !confirm(`Te falta:\n• ${faltan.join("\n• ")}\n\n¿Continuar de todos modos?`)) return;
    ir("detalles");
  };

  // abilities
  vista.querySelectorAll("[data-car]").forEach(inp => {
    inp.onchange = () => { h.caracteristicas[inp.dataset.car] = Math.max(1, Math.min(20, Number(inp.value) || 10)); h.metodoCaracteristicas = "personalizado"; ajustarPg(); rehacer(); };
  });
  vista.querySelector("#usar-matriz").onclick = () => { h.caracteristicas = { ...clase.matriz }; h.metodoCaracteristicas = "matriz"; ajustarPg(); rehacer(); };
  const acomodar = (tiradas, aviso) => {
    tiradas = [...tiradas].sort((a, b) => b - a);
    const orden = [...CARS].sort((a, c) => clase.matriz[c] - clase.matriz[a]);
    orden.forEach((c, i) => { h.caracteristicas[c] = tiradas[i]; });
    h.metodoCaracteristicas = "tirada";
    toast(aviso(tiradas));
    ajustarPg(); rehacer();
  };
  vista.querySelector("#tirar").onclick = () => acomodar(tirarCaracteristicas().map(t => t.total), t => `Sacaste ${t.join(", ")}. Los acomodamos según tu clase.`);
  // or the six totals rolled with physical dice
  vista.querySelector("#usar-tirada").onclick = () => {
    const tiradas = [...vista.querySelectorAll("[data-tirada]")].map(i => Number(i.value)).filter(n => n >= 3 && n <= 18);
    if (tiradas.length !== 6) return toast("Escribe las seis tiradas (de 3 a 18).", "error");
    acomodar(tiradas, t => `Tiradas ${t.join(", ")}: acomodadas según tu clase.`);
  };
  vista.querySelector("#modo-bonos").onchange = (ev) => {
    h.identidad.bonosTrasfondo = ev.target.value === "111"
      ? Object.fromEntries(trasfondo.caracteristicas.map(c => [c, 1]))
      : bonosAutomaticos(clase, trasfondo);
    ajustarPg(); rehacer();
  };
  const cambioBono = () => {
    const dos = vista.querySelector("#bono2").value, uno = vista.querySelector("#bono1").value;
    if (dos === uno) { toast("Elige dos características distintas.", "error"); rehacer(); return; }
    h.identidad.bonosTrasfondo = { [dos]: 2, [uno]: 1 };
    ajustarPg(); rehacer();
  };
  vista.querySelector("#bono2")?.addEventListener("change", cambioBono);
  vista.querySelector("#bono1")?.addEventListener("change", cambioBono);

  // skills
  vista.querySelectorAll("[data-hab]").forEach(cb => {
    cb.onchange = () => {
      const lista = h.elecciones.habilidadesClase;
      if (cb.checked) {
        if (lista.length >= clase.habilidades.elegir) { cb.checked = false; toast(`Solo puedes elegir ${clase.habilidades.elegir}. Quita otra primero.`, "error"); return; }
        lista.push(cb.dataset.hab);
      } else {
        h.elecciones.habilidadesClase = lista.filter(x => x !== cb.dataset.hab);
        if (h.elecciones.clase.pericia) h.elecciones.clase.pericia = h.elecciones.clase.pericia.filter(x => x !== cb.dataset.hab);
      }
      rehacer();
    };
  });
  vista.querySelectorAll("[data-hab-especie]").forEach(s => {
    s.onchange = () => { h.identidad.eleccionesEspecie[s.dataset.habEspecie] = s.value; rehacer(); };
  });

  activarEleccionesClase(h, clase, rehacer);
  activarDotes(h, rehacer);
  activarConjuros(h, clase, rehacer);
  activarMaestrias(h, clase, rehacer);
  activarEquipo(h, rehacer);
}

function ajustarPg() {
  b.hoja.estado.pg = calcular(srd, b.hoja).pgMax;
}

function validar(h, clase) {
  const faltan = [];
  if (h.elecciones.habilidadesClase.length < clase.habilidades.elegir) faltan.push(`habilidades de clase (${h.elecciones.habilidadesClase.length} de ${clase.habilidades.elegir})`);
  if (clase.conjuros) {
    const nt = (clase.progresion.trucos?.[0] || 0) + (extraTrucos(h, clase));
    if (h.elecciones.trucos.length < nt) faltan.push(`trucos (${h.elecciones.trucos.length} de ${nt})`);
    const np = clase.progresion.preparados[0];
    if (h.elecciones.conjuros.length < np) faltan.push(`conjuros preparados (${h.elecciones.conjuros.length} de ${np})`);
  }
  const pericia = clase.elecciones?.find(e => e.tipo === "pericia");
  if (pericia && (h.elecciones.clase.pericia || []).length < pericia.cantidad) faltan.push("pericia");
  return faltan;
}

function extraTrucos(h, clase) {
  for (const el of clase.elecciones || []) {
    const op = el.opciones?.find(o => o.id === h.elecciones.clase[el.id]);
    if (op?.efectos?.some(e => e.tipo === "trucos_extra")) return 1;
  }
  return 0;
}

// --- class choices (divine/primal order, fighting style, expertise, invocation)
function seccionEleccionesClase(h, clase, r) {
  const els = clase.elecciones || [];
  if (!els.length) return "";
  return `<section class="tarjeta"><h2>Elecciones de ${esc(clase.nombre.toLowerCase())}</h2>
    ${els.map(el => {
      if (el.tipo === "dote_estilo") {
        const estilos = srd.listaDotes.filter(d => d.categoria === "estilo");
        return `<label class="campo">${esc(el.nombre)}<select data-elec-clase="${el.id}">${estilos.map(d => `<option value="${d.id}" ${h.elecciones.clase[el.id] === d.id ? "selected" : ""}>${esc(d.nombre)}</option>`).join("")}</select>
          <small>${esc(srd.dotes[h.elecciones.clase[el.id]]?.texto || "")}</small></label>`;
      }
      if (el.tipo === "pericia") {
        const comp = r.habilidades.filter(x => x.competente);
        return `<div class="campo"><span>${esc(el.nombre)}: elige ${el.cantidad} habilidades con competencia (bonificador doble)</span>
          <div class="casillas">${comp.map(x => `<label class="casilla"><input type="checkbox" data-pericia="${x.id}" ${(h.elecciones.clase.pericia || []).includes(x.id) ? "checked" : ""}> ${esc(x.nombre)}</label>`).join("")}</div></div>`;
      }
      if (el.tipo === "invocacion") {
        return `<p><strong>${esc(el.nombre)}:</strong> Pacto del tomo (recomendada). ${esc(el.nota || "")}</p>`;
      }
      return `<label class="campo">${esc(el.nombre)}<select data-elec-clase="${el.id}">${el.opciones.map(o => `<option value="${o.id}" ${h.elecciones.clase[el.id] === o.id ? "selected" : ""}>${esc(o.nombre)}</option>`).join("")}</select>
        <small>${esc(el.opciones.find(o => o.id === h.elecciones.clase[el.id])?.texto || "")}</small></label>`;
    }).join("")}</section>`;
}

function activarEleccionesClase(h, clase, rehacer) {
  vista.querySelectorAll("[data-elec-clase]").forEach(s => {
    s.onchange = () => {
      const id = s.dataset.elecClase;
      const el = clase.elecciones.find(e => e.id === id);
      h.elecciones.clase[id] = s.value;
      if (el.tipo === "dote_estilo") {
        h.elecciones.dotes = h.elecciones.dotes.filter(d => d.origen !== "clase");
        h.elecciones.dotes.push({ id: s.value, origen: "clase" });
      }
      const max = (clase.progresion.trucos?.[0] || 0) + extraTrucos(h, clase);
      if (h.elecciones.trucos.length > max) h.elecciones.trucos = h.elecciones.trucos.slice(0, max);
      equiparAutomatico(srd, h);
      ajustarPg();
      rehacer();
    };
  });
  vista.querySelectorAll("[data-pericia]").forEach(cb => {
    cb.onchange = () => {
      const el = clase.elecciones.find(e => e.tipo === "pericia");
      let lista = h.elecciones.clase.pericia || [];
      if (cb.checked) {
        if (lista.length >= el.cantidad) { cb.checked = false; toast(`Solo puedes elegir ${el.cantidad}.`, "error"); return; }
        lista.push(cb.dataset.pericia);
      } else lista = lista.filter(x => x !== cb.dataset.pericia);
      h.elecciones.clase.pericia = lista;
      rehacer();
    };
  });
}

// --- feats with choices (Magic Initiate, Skilled) and the Human's origin feat
function seccionDotes(h) {
  const especie = srd.especies[h.identidad.especie];
  const elDote = (especie.elecciones || []).find(el => el.tipo === "dote_origen");
  const conOpciones = h.elecciones.dotes.filter(d => d.id === "iniciado_en_la_magia" || d.id === "habilidoso");
  if (!conOpciones.length && !elDote) return "";
  const origenes = srd.listaDotes.filter(d => d.categoria === "origen");
  return `<section class="tarjeta"><h2>Dotes</h2>
    ${elDote ? `<label class="campo">Dote de origen de tu especie (${esc(especie.nombre)})
      <select id="dote-especie">${origenes.map(d => `<option value="${d.id}" ${h.identidad.eleccionesEspecie[elDote.id] === d.id ? "selected" : ""}>${esc(d.nombre)}</option>`).join("")}</select></label>` : ""}
    ${h.elecciones.dotes.map((d, i) => {
      if (d.id === "habilidoso") {
        return `<div class="campo"><span>${esc(srd.dotes[d.id].nombre)}: elige 3 habilidades</span>
          <div class="casillas">${srd.listaHabilidades.map(x => `<label class="casilla"><input type="checkbox" data-hab-dote="${i}" value="${x.id}" ${d.habilidades.includes(x.id) ? "checked" : ""}> ${esc(x.nombre)}</label>`).join("")}</div></div>`;
      }
      if (d.id === "iniciado_en_la_magia") {
        const trucos = conjurosDeLista(srd, d.lista, 0);
        const nivel1 = conjurosDeLista(srd, d.lista, 1);
        return `<div class="campo"><span>${esc(srd.dotes[d.id].nombre)} (lista de ${d.lista === "Cleric" ? "clérigo" : d.lista === "Druid" ? "druida" : "mago"}): 2 trucos y 1 conjuro de nivel 1</span>
          <div class="lista-conjuros">${trucos.map(c => casillaConjuro(c.id, `truco-dote-${i}`, d.trucos.includes(c.id))).join("")}</div>
          <div class="lista-conjuros">${nivel1.map(c => casillaConjuro(c.id, `conjuro-dote-${i}`, d.conjuro === c.id, "radio")).join("")}</div></div>`;
      }
      return "";
    }).join("")}
  </section>`;
}

function activarDotes(h, rehacer) {
  const especie = srd.especies[h.identidad.especie];
  vista.querySelector("#dote-especie")?.addEventListener("change", (ev) => {
    const el = especie.elecciones.find(x => x.tipo === "dote_origen");
    h.identidad.eleccionesEspecie[el.id] = ev.target.value;
    h.elecciones.dotes = h.elecciones.dotes.filter(d => d.origen !== "especie");
    const nueva = { id: ev.target.value, origen: "especie" };
    if (nueva.id === "habilidoso") nueva.habilidades = [];
    if (nueva.id === "iniciado_en_la_magia") { nueva.lista = "Wizard"; nueva.caracteristica = "int"; nueva.trucos = []; nueva.conjuro = null; }
    h.elecciones.dotes.push(nueva);
    rehacer();
  });
  vista.querySelectorAll("[data-hab-dote]").forEach(cb => {
    cb.onchange = () => {
      const d = h.elecciones.dotes[Number(cb.dataset.habDote)];
      if (cb.checked) {
        if (d.habilidades.length >= 3) { cb.checked = false; toast("Solo 3 habilidades.", "error"); return; }
        d.habilidades.push(cb.value);
      } else d.habilidades = d.habilidades.filter(x => x !== cb.value);
      rehacer();
    };
  });
  vista.querySelectorAll("input[name^='truco-dote-']").forEach(cb => {
    cb.onchange = () => {
      const d = h.elecciones.dotes[Number(cb.name.split("-").pop())];
      if (cb.checked) {
        if (d.trucos.length >= 2) { cb.checked = false; toast("Solo 2 trucos.", "error"); return; }
        d.trucos.push(cb.value);
      } else d.trucos = d.trucos.filter(x => x !== cb.value);
      rehacer();
    };
  });
  vista.querySelectorAll("input[name^='conjuro-dote-']").forEach(cb => {
    cb.onchange = () => { h.elecciones.dotes[Number(cb.name.split("-").pop())].conjuro = cb.value; rehacer(); };
  });
}

// --- class spells
function seccionConjuros(h, clase) {
  if (!clase.conjuros) return "";
  const cj = clase.conjuros;
  const nTrucos = (clase.progresion.trucos?.[0] || 0) + extraTrucos(h, clase);
  const nPrep = clase.progresion.preparados[0];
  const trucos = conjurosDeLista(srd, cj.lista, 0);
  const nivel1 = conjurosDeLista(srd, cj.lista, 1);
  const recomendados = new Set([...(cj.recomendados.trucos || []), ...(cj.recomendados.nivel1 || []), ...(cj.recomendados.libro || [])]);
  const libro = cj.tipo === "libro";
  return `<section class="tarjeta"><h2>Conjuros</h2>
    ${nTrucos ? `<h3>Trucos: ${h.elecciones.trucos.length} de ${nTrucos}</h3>
      <p class="nota">Los trucos se lanzan sin gastar espacios, tantas veces como quieras.</p>
      ${buscadorConjuros("cr-truco", trucos.length)}
      <div class="lista-conjuros">${trucos.map(c => casillaConjuro(c.id, "truco", h.elecciones.trucos.includes(c.id), "checkbox", recomendados.has(c.id), "cr-truco")).join("")}</div>` : ""}
    ${libro ? `<h3>Libro de conjuros: ${h.elecciones.libro.length} de ${cj.libroInicial}</h3>
      ${buscadorConjuros("cr-libro", nivel1.length)}
      <div class="lista-conjuros">${nivel1.map(c => casillaConjuro(c.id, "libro", h.elecciones.libro.includes(c.id), "checkbox", recomendados.has(c.id), "cr-libro")).join("")}</div>
      <h3>Preparados hoy (de tu libro): ${h.elecciones.conjuros.length} de ${nPrep}</h3>
      <div class="lista-conjuros">${h.elecciones.libro.map(id => casillaConjuro(id, "preparado", h.elecciones.conjuros.includes(id))).join("")}</div>`
    : `<h3>Conjuros de nivel 1 preparados: ${h.elecciones.conjuros.length} de ${nPrep}</h3>
      ${buscadorConjuros("cr-n1", nivel1.length)}
      <div class="lista-conjuros">${nivel1.map(c => casillaConjuro(c.id, "preparado", h.elecciones.conjuros.includes(c.id), "checkbox", recomendados.has(c.id), "cr-n1")).join("")}</div>`}
    ${cj.siemprePreparados?.length ? `<p class="nota">Siempre preparado: ${cj.siemprePreparados.map(id => esc(srd.conjuros[id].nombre)).join(", ")}.</p>` : ""}
  </section>`;
}

// Long spell lists get a search box (by name, English name, school); the text survives the redraw after each pick.
const filtrosCreador = {};
const buscadorConjuros = (grupo, n) => n > 12 ? htmlFiltros(grupo, [], { buscar: "Buscar por nombre o escuela…" }) : "";

function casillaConjuro(id, grupo, marcado, tipo = "checkbox", recomendado = false, filtro = "") {
  // The checkbox sits outside <details> so opening a spell's description doesn't toggle the selection.
  const c = srd.conjuros[id];
  return `<div class="casilla-conjuro ${marcado ? "marcada" : ""}" ${filtro ? atributosFiltro(filtro, ["todo"], `${c?.nombre} ${c?.en || ""} ${c?.escuela || ""}`) : ""}>
    <input type="${tipo}" name="${grupo}" value="${id}" ${marcado ? "checked" : ""} aria-label="Elegir ${esc(c?.nombre || id)}">
    ${tarjetaConjuro(srd, id, recomendado ? ` <span class="insignia-texto chica">Recomendado</span>` : "")}
  </div>`;
}

function activarConjuros(h, clase, rehacer) {
  if (!clase.conjuros) return;
  activarFiltros(vista, filtrosCreador);
  const limite = { truco: () => (clase.progresion.trucos?.[0] || 0) + extraTrucos(h, clase), preparado: () => clase.progresion.preparados[0], libro: () => clase.conjuros.libroInicial };
  const campo = { truco: "trucos", preparado: "conjuros", libro: "libro" };
  for (const grupo of ["truco", "preparado", "libro"]) {
    vista.querySelectorAll(`input[name='${grupo}']`).forEach(cb => {
      cb.onchange = () => {
        let lista = h.elecciones[campo[grupo]];
        if (cb.checked) {
          if (lista.length >= limite[grupo]()) { cb.checked = false; toast(`Ya elegiste ${limite[grupo]()}. Quita otro primero.`, "error"); return; }
          lista.push(cb.value);
        } else {
          lista = lista.filter(x => x !== cb.value);
          if (grupo === "libro") h.elecciones.conjuros = h.elecciones.conjuros.filter(x => x !== cb.value);
        }
        h.elecciones[campo[grupo]] = lista;
        rehacer();
      };
    });
  }
}

// --- weapon masteries
function seccionMaestrias(h, clase) {
  if (!clase.maestrias) return "";
  const armas = srd.equipo.armas.filter(a => a.categoria === "sencilla" || clase.armas.includes("marciales"));
  return `<section class="tarjeta"><h2>Maestría con armas: ${h.elecciones.maestrias.length} de ${clase.maestrias}</h2>
    <p class="nota">Con estas armas puedes usar su propiedad de maestría.</p>
    <div class="casillas">${armas.map(a => `<label class="casilla" title="${esc(srd.equipo.maestrias[a.maestria] || "")}"><input type="checkbox" data-maestria="${a.id}" ${h.elecciones.maestrias.includes(a.id) ? "checked" : ""}> ${esc(a.nombre)} <small>(${esc(a.maestria)})</small></label>`).join("")}</div>
  </section>`;
}

function activarMaestrias(h, clase, rehacer) {
  vista.querySelectorAll("[data-maestria]").forEach(cb => {
    cb.onchange = () => {
      if (cb.checked) {
        if (h.elecciones.maestrias.length >= clase.maestrias) { cb.checked = false; toast(`Solo ${clase.maestrias}.`, "error"); return; }
        h.elecciones.maestrias.push(cb.dataset.maestria);
      } else h.elecciones.maestrias = h.elecciones.maestrias.filter(x => x !== cb.dataset.maestria);
      rehacer();
    };
  });
}

// --- starting equipment
function seccionEquipo(h, clase, trasfondo) {
  const paquete = (eq) => `${eq.objetos.map(([id, n]) => `${n > 1 ? n + " × " : ""}${srd.objetos[id]?.nombre || id}`).join(", ")}${eq.objetos.length ? " y " : ""}${eq.oro} PO`;
  const opciones = (eqs, cual, actual) => Object.entries(eqs).map(([k, eq]) => `<label class="opcion">
    <input type="radio" name="equipo-${cual}" value="${k}" ${actual === k ? "checked" : ""}>
    <span class="opcion-cuerpo"><strong>Opción ${k}</strong><small>${esc(paquete(eq))}</small>${eq.nota ? `<small>${esc(eq.nota)}</small>` : ""}</span></label>`).join("");
  return `<section class="tarjeta"><h2>Equipo inicial</h2>
    <h3>De tu clase</h3><div class="opciones-perfil">${opciones(clase.equipo, "clase", h.elecciones.equipoClase)}</div>
    <h3>De tu trasfondo</h3><div class="opciones-perfil">${opciones(trasfondo.equipo, "trasfondo", h.elecciones.equipoTrasfondo)}</div>
    <p class="nota">Total: ${h.inventario.oro} PO. Si eliges oro, podrás comprar tu equipo con tu DM.</p>
  </section>`;
}

function activarEquipo(h, rehacer) {
  for (const cual of ["clase", "trasfondo"]) {
    vista.querySelectorAll(`input[name='equipo-${cual}']`).forEach(rb => {
      rb.onchange = () => { cambiarPaquete(srd, h, cual, rb.value); ajustarPg(); rehacer(); };
    });
  }
}

// ---------- Step: name, story and save ----------
function pasoDetalles() {
  const h = b.hoja;
  // rebuilding a character: its name and story come back the first time
  if (b.editando && b.historia && !b.historiaPuesta) { h.historia = { ...h.historia, ...b.historia }; b.historiaPuesta = true; guardarBorrador(); }
  vista.innerHTML = `
    ${progreso(4)}
    <a href="#" class="migas" id="volver">← Atrás</a>
    <h1>Dale vida a tu personaje</h1>
    <form id="form-detalles" class="tarjeta formulario">
      <label>Nombre <input name="nombre" required maxlength="60" value="${esc(h.historia.nombre)}" placeholder="¿Cómo se llama?"></label>
      <label>Historia <textarea name="trasfondo" rows="5" maxlength="4000" placeholder="¿De dónde viene? ¿Qué lo llevó a la aventura?">${esc(h.historia.trasfondo)}</textarea>
        <small>Tu DM puede leerla y sugerirte rasgos especiales basados en tu historia.</small></label>
      <label>Personalidad <textarea name="personalidad" rows="2" maxlength="1000" placeholder="Rasgos, ideales, defectos…">${esc(h.historia.personalidad)}</textarea></label>
      <label>Apariencia <textarea name="apariencia" rows="2" maxlength="1000">${esc(h.historia.apariencia)}</textarea></label>
      <label>Alineamiento (opcional) <input name="alineamiento" maxlength="40" value="${esc(h.identidad.alineamiento || "")}" placeholder="Ej. Neutral bueno"></label>
      <div class="acciones"><button type="submit" class="btn btn-primario btn-grande">Guardar personaje</button></div>
    </form>`;
  const form = vista.querySelector("#form-detalles");
  vista.querySelector("#volver").onclick = (ev) => { ev.preventDefault(); guardarCampos(form); ir("revision"); };
  form.oninput = () => guardarCampos(form);
  form.onsubmit = (ev) => {
    ev.preventDefault();
    guardarCampos(form);
    conCarga(form.querySelector("button[type=submit]"), async () => {
      // "Rehacer en el creador" (playground): the rebuilt sheet replaces the character it came from
      if (b.editando) {
        const id = b.editando;
        await guardarPersonaje(id, b.hoja);
        borrarBorrador();
        toast(`${b.hoja.historia.nombre} rehecho en nivel 1`);
        location.hash = perfil === "dm" ? `#/dm/p/${id}` : `#/jugador/p/${id}`;
        return;
      }
      const id = await crearPersonaje(b.hoja, {}, perfil);
      borrarBorrador();
      // made while joining a campaign ("Crear uno nuevo"): it goes to that campaign for the DM to review
      const para = perfil !== "dm" ? JSON.parse(sessionStorage.getItem("astra:crearPara") || "null") : null;
      if (para) {
        sessionStorage.removeItem("astra:crearPara");
        try {
          await enviarACampana(await leerPersonaje(id), para);
          toast(`${b.hoja.historia.nombre} se envió a ${para.name}. Tu DM lo revisará.`);
        } catch (e) { toast(mensajeError(e), "error"); }
      } else toast(`¡${b.hoja.historia.nombre} está listo para la aventura!`);
      location.hash = perfil === "dm" ? `#/dm/p/${id}` : `#/jugador/p/${id}`;
    });
  };
}

function guardarCampos(form) {
  const d = new FormData(form);
  const h = b.hoja;
  h.historia.nombre = d.get("nombre").trim();
  h.historia.trasfondo = d.get("trasfondo");
  h.historia.personalidad = d.get("personalidad");
  h.historia.apariencia = d.get("apariencia");
  h.identidad.alineamiento = d.get("alineamiento").trim();
  guardarBorrador();
}
