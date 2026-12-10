// Playground for personal characters ("Editar" section of the character page): level up or down, force values, start
// again at level 1 or rebuild in the builder, up to 5 named checkpoints. Turning it on saves a checkpoint; turning it off
// keeps the result, goes back to that checkpoint or saves the result as a copy (the original returns to the checkpoint).
// Campaign copies are never touched from here.
import { misElementosParaHoja, montarDesdeBiblioteca } from "./misBibliotecas.js?v=202612100300";
import { aplicarElementoAHoja } from "../homebrew.js?v=202612100300";
import { esc, toast, conCarga } from "../ui.js?v=202612100300";
import { calcular, CARS } from "../reglas.js?v=202612100300";
import { bajarNivel } from "../subida.js?v=202612100300";
import { guardarPersonaje, guardarModoLibre, crearPersonaje } from "../personajes.js?v=202612100300";
import { estado } from "../estado.js?v=202612100300";

const MAX_PUNTOS = 5;
const ahora = () => Date.now();
const nuevoPunto = (nombre, sheet, auto = false) => ({ id: Math.random().toString(36).slice(2, 10), nombre, fecha: ahora(), sheet: structuredClone(sheet), ...(auto ? { auto: true } : {}) });
const fechaPunto = (ms) => new Date(ms).toLocaleString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

// `personaje`: the characters doc; `srd`; `perfil`: "player" | "dm" (where the builder and the page live).
export function montarModoLibre(contenedor, { personaje: p, srd, perfil = "player" }) {
  if (!contenedor) return;
  const puntos = p.respaldos || [];
  const hoja = p.sheet;
  const r = calcular(srd, hoja);
  const aj = hoja.ajustes || {};
  const inicio = puntos.find(x => x.auto);
  const recargar = (mensaje) => { if (mensaje) toast(mensaje); estado.render(); };
  // saves the sheet and/or the playground fields in one write
  const guardar = (campos) => guardarModoLibre(p.id, campos);

  if (!p.modoLibre) {
    contenedor.innerHTML = `<div class="modo-libre apagado">
      <p><strong>Modo libre</strong> · un patio de pruebas: subir y bajar de nivel, forzar valores, rehacer al personaje en el creador.
      Al activarlo se guarda un punto de control para poder volver.</p>
      <button class="btn btn-primario" id="activar-libre">Activar modo libre</button>
      ${puntos.length ? htmlPuntos(puntos) : ""}</div>`;
    contenedor.querySelector("#activar-libre").onclick = (ev) => conCarga(ev.currentTarget, async () => {
      const lista = [nuevoPunto("Antes del modo libre", hoja, true), ...puntos.filter(x => !x.auto)].slice(0, MAX_PUNTOS);
      await guardar({ modoLibre: true, respaldos: lista });
      recargar("Modo libre activo. Guardamos un punto de control.");
    });
    activarPuntos();
    return;
  }

  contenedor.innerHTML = `<div class="modo-libre">
    <p class="estado ok">Modo libre activo</p>
    <section class="bloque-libre"><h3>Nivel ${r.nivel}</h3>
      <div class="acciones">
        <button class="btn" data-nivel="-1" ${r.nivel <= 1 ? "disabled" : ""}>− Bajar a nivel ${r.nivel - 1}</button>
        <button class="btn btn-primario" data-nivel="1" ${r.nivel >= 20 ? "disabled" : ""}>+ Subir a nivel ${r.nivel + 1}</button>
      </div>
      <p class="nota">Al subir, el asistente de la pestaña Hoja te pide las mejoras. Al bajar se quitan las elecciones de los niveles que pierdes.</p>
      <div class="acciones">
        <button class="btn" id="nivel-1">Empezar de nuevo en nivel 1</button>
        <button class="btn" id="rehacer">Rehacer en el creador</button>
      </div>
      <p class="nota">"Rehacer en el creador" vuelve a nivel 1 con la clase, especie y trasfondo que elijas; conserva el nombre y la historia.</p>
    </section>
    <section class="bloque-libre"><h3>Forzar valores</h3>
      <form id="form-forzar-libre" class="formulario">
        <div class="formulario en-linea">
          <label>PG máximos <input name="pgMax" type="number" min="1" placeholder="${r.pgCalculado}" value="${aj.pgMax ?? ""}"></label>
          <label>CA <input name="ca" type="number" min="1" placeholder="${r.caCalculada}" value="${aj.ca ?? ""}"></label>
        </div>
        <div class="formulario en-linea seis">${CARS.map(k => `<label>${k.toUpperCase()} <input name="car_${k}" type="number" min="1" max="30" value="${hoja.caracteristicas[k]}"></label>`).join("")}</div>
        <p class="nota">Vacío = el valor de las reglas.</p>
        <button class="btn btn-primario" type="submit">Aplicar</button>
      </form>
    </section>
    <section class="bloque-libre" id="desde-biblioteca"></section>
    <section class="bloque-libre"><h3>Puntos de control</h3>
      <form id="form-punto-libre" class="formulario en-linea">
        <input name="nombre" maxlength="60" required placeholder="Ej. Nivel 5 con dote de Alerta" aria-label="Nombre del punto">
        <button class="btn" type="submit">Guardar punto</button>
      </form>
      ${htmlPuntos(puntos)}
    </section>
    <section class="bloque-libre"><h3>Salir del modo libre</h3>
      <div class="acciones columna">
        <button class="btn btn-primario" data-salir="guardar">Guardar como está</button>
        ${inicio ? `<button class="btn" data-salir="volver">Volver a «${esc(inicio.nombre)}»</button>
        <button class="btn" data-salir="copia">Guardar como copia (el original vuelve a como estaba)</button>` : ""}
      </div>
    </section></div>`;

  // D6: a species, background, feat or subclass from my libraries
  misElementosParaHoja().then(els => montarDesdeBiblioteca(contenedor.querySelector("#desde-biblioteca"), els, async (el) => {
    await guardarPersonaje(p.id, aplicarElementoAHoja(hoja, el));
    recargar(`${el.nombre} aplicado`);
  })).catch(e => console.warn(e));
  // level up: +1 level, HP grow by what the rules add; the Hoja tab's assistant asks for the picks
  contenedor.querySelectorAll("[data-nivel]").forEach(b => {
    b.onclick = () => conCarga(b, async () => {
      let h;
      if (Number(b.dataset.nivel) > 0) {
        h = structuredClone(hoja);
        const antes = calcular(srd, h).pgMax;
        h.identidad.nivel = Math.min(20, r.nivel + 1);
        const despues = calcular(srd, h).pgMax;
        h.estado = h.estado || {};
        h.estado.pg = Math.min(despues, (h.estado.pg ?? antes) + (despues - antes));
      } else h = conPgValidos(bajarNivel(srd, hoja, r.nivel - 1));
      await guardarPersonaje(p.id, h);
      recargar(Number(b.dataset.nivel) > 0 ? `Nivel ${h.identidad.nivel}: elige sus mejoras en la pestaña Hoja.` : `Ahora es nivel ${h.identidad.nivel}.`);
    });
  });
  const conPgValidos = (h) => { const max = calcular(srd, h).pgMax; h.estado = h.estado || {}; h.estado.pg = Math.min(h.estado.pg ?? max, max); return h; };
  contenedor.querySelector("#nivel-1").onclick = (ev) => {
    if (!confirm("Volverá a nivel 1 sin las elecciones de los niveles siguientes. ¿Seguir?")) return;
    conCarga(ev.currentTarget, async () => {
      const h = bajarNivel(srd, hoja, 1);
      h.estado = { pg: calcular(srd, h).pgMax };
      await guardarPersonaje(p.id, h);
      recargar("De vuelta en nivel 1.");
    });
  };
  // rebuild in the builder: the builder opens on the class step with this character's choices; saving replaces it
  contenedor.querySelector("#rehacer").onclick = () => {
    const borrador = { paso: "clase", modo: "manual", respuestas: [], pregunta: 0, clase: hoja.identidad.clase, especie: null, trasfondo: null,
      eleccionesEspecie: {}, hoja: null, editando: p.id, historia: hoja.historia };
    try { localStorage.setItem(perfil === "dm" ? "astradungeon.borrador.dm" : "astradungeon.borrador", JSON.stringify(borrador)); } catch { /* ignore */ }
    location.hash = perfil === "dm" ? "#/dm/crear" : "#/jugador/crear";
  };
  const formF = contenedor.querySelector("#form-forzar-libre");
  formF.onsubmit = (ev) => {
    ev.preventDefault();
    const d = new FormData(formF);
    const h = structuredClone(hoja);
    h.ajustes = h.ajustes || {};
    for (const campo of ["pgMax", "ca"]) { const v = d.get(campo); if (v === "") delete h.ajustes[campo]; else h.ajustes[campo] = Number(v); }
    for (const k of CARS) h.caracteristicas[k] = Math.max(1, Math.min(30, Number(d.get(`car_${k}`)) || h.caracteristicas[k]));
    conCarga(formF.querySelector("button"), async () => { await guardarPersonaje(p.id, conPgValidos(h)); recargar("Valores aplicados"); });
  };
  const formP = contenedor.querySelector("#form-punto-libre");
  formP.onsubmit = (ev) => {
    ev.preventDefault();
    const nombre = new FormData(formP).get("nombre").trim();
    // the automatic "Antes del modo libre" always stays; the oldest of the others goes when there are 5
    const otros = puntos.filter(x => !x.auto);
    const lista = [nuevoPunto(nombre, hoja), ...otros].slice(0, MAX_PUNTOS - (inicio ? 1 : 0));
    conCarga(formP.querySelector("button"), async () => { await guardar({ respaldos: [...(inicio ? [inicio] : []), ...lista] }); recargar("Punto de control guardado"); });
  };
  contenedor.querySelectorAll("[data-salir]").forEach(b => {
    b.onclick = () => {
      const como = b.dataset.salir;
      if (como !== "guardar" && !confirm(como === "volver" ? "La hoja vuelve a como estaba antes del modo libre. ¿Seguir?" : "Se crea una copia con la hoja actual y el original vuelve a como estaba. ¿Seguir?")) return;
      conCarga(b, async () => {
        if (como === "copia") {
          const h = structuredClone(hoja);
          h.historia.nombre = `${h.historia.nombre || "Sin nombre"} (modo libre)`;
          await crearPersonaje(h, { clonedFrom: p.id, modoLibre: true }, perfil);
        }
        await guardar({ modoLibre: false, ...(como === "guardar" ? {} : { sheet: inicio.sheet }) });
        recargar(como === "guardar" ? "Cambios guardados. Modo libre desactivado." : como === "volver" ? "Volviste a como estaba." : "Copia creada; el original volvió a como estaba.");
      });
    };
  });
  activarPuntos();

  function activarPuntos() {
    contenedor.querySelectorAll("[data-restaurar-punto]").forEach(b => {
      b.onclick = () => {
        const x = puntos.find(y => y.id === b.dataset.restaurarPunto);
        if (!confirm(`La hoja vuelve a «${x.nombre}». ¿Seguir?`)) return;
        conCarga(b, async () => { await guardar({ sheet: x.sheet }); recargar(`Volviste a «${x.nombre}»`); });
      };
    });
    contenedor.querySelectorAll("[data-borrar-punto]").forEach(b => {
      b.onclick = () => conCarga(b, async () => { await guardar({ respaldos: puntos.filter(y => y.id !== b.dataset.borrarPunto) }); recargar("Punto borrado"); });
    });
  }
}

function htmlPuntos(puntos) {
  if (!puntos.length) return `<p class="nota">Aún no hay puntos de control.</p>`;
  return `<ul class="lista puntos-libre">${puntos.map(x => `<li><div><strong>${esc(x.nombre)}</strong>
    <small>${esc(fechaPunto(x.fecha))} · nivel ${x.sheet?.identidad?.nivel || 1}${x.auto ? " · automático" : ""}</small></div>
    <div class="acciones"><button class="btn btn-chico" data-restaurar-punto="${esc(x.id)}">Restaurar</button>
    ${x.auto ? "" : `<button class="btn btn-chico btn-peligro" data-borrar-punto="${esc(x.id)}">Borrar</button>`}</div></li>`).join("")}</ul>`;
}
