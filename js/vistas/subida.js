// Level-up assistant screen: shown over the playable sheet when a level still has choices to make.
import { pasosNivel, pasoCompleto, rasgosNuevos, sugerir, aplicarNivel, nivelesPendientes, NOMBRE_CAR } from "../subida.js?v=202612091831";
import { caracteristicasFinales, calcular, CARS } from "../reglas.js?v=202612091831";
import { esc } from "../ui.js?v=202612091831";
import { tarjetaConjuro } from "./conjuros.js?v=202612091831";

// Banner at the top of the sheet when some level has pending choices.
export function htmlAvisoSubida(srd, hoja) {
  const pend = nivelesPendientes(srd, hoja);
  if (!pend.length) return "";
  return `<section class="tarjeta aviso-subida">
    <p><strong>¡Subiste de nivel!</strong> Tienes elecciones pendientes del nivel ${pend.join(", ")}.</p>
    <button class="btn btn-primario" data-abrir-subida="${pend[0]}">Elegir mejoras de nivel ${pend[0]}</button>
  </section>`;
}

const hojaEnNivel = (hoja, n) => ({ ...hoja, identidad: { ...hoja.identidad, nivel: n } });

export function htmlSubida(srd, hoja, n, valores) {
  const h = hojaEnNivel(hoja, n);
  const pasos = pasosNivel(srd, h, n, valores);
  const nuevos = rasgosNuevos(srd, h, n, valores);
  const listos = pasos.every(p => pasoCompleto(p, valores[p.clave]));
  return `<section class="tarjeta subida">
    <h2>Nivel ${n}</h2>
    <p class="nota">Tus PG máximos y los valores de la tabla de clase (usos, dados, espacios) suben solos. Aquí eliges lo que depende de ti.</p>
    ${nuevos.length ? `<h3>Lo que ganas</h3>${nuevos.map(r => `<details class="rasgo"><summary><strong>${esc(r.nombre)}</strong> <small>${esc(r.fuente)}</small></summary><p>${esc(r.texto)}</p></details>`).join("")}` : ""}
    ${pasos.map((p, i) => htmlPaso(srd, h, p, valores[p.clave], i)).join("")}
    <div class="acciones subida-acciones">
      <button class="btn" data-subida="cancelar">Ahora no</button>
      <button class="btn" data-subida="sugerir">Sugerir lo que falta</button>
      <button class="btn btn-primario" data-subida="guardar" ${listos ? "" : "disabled"}>Guardar nivel ${n}</button>
    </div>
  </section>`;
}

function htmlPaso(srd, hoja, p, valor, i) {
  if (!p.clave) return p.nota ? `<p class="nota">${esc(p.nota)}</p>` : "";
  const completo = pasoCompleto(p, valor);
  const cab = `<h3>${esc(p.titulo)} ${completo ? `<span class="estado ok">Listo</span>` : ""}</h3>${p.nota ? `<p class="nota">${esc(p.nota)}</p>` : ""}`;
  if (!p.opciones.length) return `<div class="paso">${cab}<p class="nota">No queda nada que elegir aquí.</p></div>`;
  const nombre = `paso-${i}`;
  if (["subclase", "opcion", "dote", "dote_epica", "dote_estilo"].includes(p.tipo)) {
    const sel = typeof valor === "string" ? valor : valor?.id;
    let grupo = null;
    const opciones = p.opciones.map(o => {
      const titulo = o.grupo && o.grupo !== grupo ? `<p class="grupo-opciones">${esc(grupo = o.grupo)}</p>` : "";
      return `${titulo}<label class="opcion-subida ${sel === o.id ? "elegida" : ""}">
        <input type="radio" name="${nombre}" data-paso="${esc(p.clave)}" value="${esc(o.id)}" ${sel === o.id ? "checked" : ""}>
        <span><strong>${esc(o.nombre)}</strong>${o.id === p.recomendada ? ` <small>(recomendada)</small>` : ""}${o.texto ? `<small class="bloque">${esc(o.texto)}</small>` : ""}</span></label>
        ${sel === o.id ? detalleOpcion(srd, hoja, p, o, valor) : ""}`;
    }).join("");
    return `<div class="paso">${cab}${opciones}</div>`;
  }
  return `<div class="paso">${cab}${listaMultiple(p, Array.isArray(valor) ? valor : [], p.clave, srd)}</div>`;
}

// Extra controls under the chosen feat: ability increases, skills for Skilled, cantrips for Blessed/Druidic Warrior.
function detalleOpcion(srd, hoja, p, o, valor) {
  if (o.mejora) {
    const car = caracteristicasFinales(hoja, srd);
    const m = valor?.mejoras || {};
    const usados = Object.values(m).reduce((s, x) => s + x, 0);
    const permitidas = o.mejora.de || CARS;
    return `<div class="mejoras">
      <p class="nota">Reparte ${o.mejora.puntos} punto${o.mejora.puntos > 1 ? "s" : ""} (${usados} usado${usados === 1 ? "" : "s"}). Máximo ${o.mejora.maximo}.</p>
      ${permitidas.map(c => `<div class="fila-mejora"><span>${NOMBRE_CAR[c]} <small>${car[c].valor}${m[c] ? ` → ${Math.min(o.mejora.maximo, car[c].valor + m[c])}` : ""}</small></span>
        <span><button class="btn-mini" data-mejora="${c}" data-delta="-1" ${m[c] ? "" : "disabled"} aria-label="Quitar a ${NOMBRE_CAR[c]}">−</button>
        <strong>${m[c] ? `+${m[c]}` : "0"}</strong>
        <button class="btn-mini" data-mejora="${c}" data-delta="1" ${usados < o.mejora.puntos && (m[c] || 0) < (o.mejora.maxPorCar || o.mejora.puntos) && car[c].valor + (m[c] || 0) < o.mejora.maximo ? "" : "disabled"} aria-label="Sumar a ${NOMBRE_CAR[c]}">+</button></span></div>`).join("")}
    </div>`;
  }
  if (o.id === "habilidoso") {
    const opciones = calcular(srd, hoja).habilidades.filter(h => !h.competente).map(h => ({ id: h.id, nombre: h.nombre }));
    return `<div class="mejoras">${listaMultiple({ cantidad: 3, opciones }, valor?.habilidades || [], `${p.clave}.habilidades`)}</div>`;
  }
  if (o.extra) {
    return `<div class="mejoras">${listaMultiple({ cantidad: o.extra.trucos, opciones: o.trucos.map(t => ({ id: t.id, nombre: t.nombre, texto: t.texto })), recomendadas: o.extra.recomendados }, valor?.trucos || [], `${p.clave}.trucos`, srd)}</div>`;
  }
  return "";
}

// Multiple choice. Spells show as spell cards (school, time, range, concentration, ritual, summary) with the checkbox
// outside the fold; long lists get a search box that hides what doesn't match.
const busquedas = {}; // search text per list, kept while picking (each pick redraws the assistant)
function listaMultiple(p, elegidos, clave, srd = null) {
  const n = Math.min(p.cantidad, p.opciones.length);
  const marcar = (o) => {
    const c = srd?.conjuros[o.id];
    const reco = (p.recomendadas || []).includes(o.id);
    const texto = esc(`${o.nombre} ${c ? `${c.escuela} ${c.en || ""}` : ""} ${o.texto || ""}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase());
    if (c) return `<div class="casilla-conjuro ${elegidos.includes(o.id) ? "marcada" : ""}" data-texto="${texto}">
      <input type="checkbox" data-multi="${esc(clave)}" data-limite="${n}" value="${esc(o.id)}" ${elegidos.includes(o.id) ? "checked" : ""} aria-label="Elegir ${esc(o.nombre)}">
      ${tarjetaConjuro(srd, o.id, reco ? ` <span class="insignia-texto chica">Recomendado</span>` : "")}</div>`;
    return `<label class="casilla ${o.texto ? "con-texto" : ""}" data-texto="${texto}"><input type="checkbox" data-multi="${esc(clave)}" data-limite="${n}" value="${esc(o.id)}" ${elegidos.includes(o.id) ? "checked" : ""}>
    <span>${esc(o.nombre)}${reco ? " <small>(recomendada)</small>" : ""}${o.texto ? `<small class="bloque">${esc(o.texto)}</small>` : ""}</span></label>`;
  };
  const cuenta = `<p class="nota">Elige ${n}: ${elegidos.length} de ${n}.</p>`;
  const buscador = p.opciones.length > 12 ? `<input type="search" class="buscar-opciones" data-buscar-opciones="${esc(clave)}" value="${esc(busquedas[clave] || "")}" placeholder="Buscar por nombre, escuela o efecto…" aria-label="Buscar">` : "";
  const porNivel = p.opciones.some(o => o.nivel != null);
  const lista = srd && p.opciones.some(o => srd.conjuros[o.id]) ? "lista-conjuros" : "casillas";
  if (!porNivel) return `${cuenta}${buscador}<div class="${lista}">${p.opciones.map(marcar).join("")}</div>`;
  const niveles = [...new Set(p.opciones.map(o => o.nivel))].sort((a, b) => b - a);
  return cuenta + buscador + niveles.map((nv, i) => `<details class="nivel-conjuros" ${i === 0 || p.opciones.some(o => o.nivel === nv && elegidos.includes(o.id)) ? "open" : ""}>
    <summary>${nv === 0 ? "Trucos" : `Nivel ${nv}`}</summary><div class="${lista}">${p.opciones.filter(o => o.nivel === nv).map(marcar).join("")}</div></details>`).join("");
}

// Wires the assistant. `cambiar(valores)` redraws with new picks; `guardar(hojaNueva)` saves; `cerrar()` goes back.
export function activarSubida(raiz, srd, hoja, n, valores, { cambiar, guardar, cerrar, avisar }) {
  const h = hojaEnNivel(hoja, n);
  const pasos = () => pasosNivel(srd, h, n, valores);
  raiz.querySelectorAll("[data-paso]").forEach(inp => inp.addEventListener("change", () => {
    const p = pasos().find(x => x.clave === inp.dataset.paso);
    const v = { ...valores };
    if (p.tipo === "dote" || p.tipo === "dote_epica") v[p.clave] = { id: inp.value, mejoras: {} };
    else if (p.tipo === "dote_estilo") v[p.clave] = p.opciones.find(o => o.id === inp.value)?.extra ? { id: inp.value, trucos: [] } : inp.value;
    else v[p.clave] = inp.value;
    if (p.tipo === "subclase") for (const k of Object.keys(v)) if (!pasosNivel(srd, h, n, v).some(x => x.clave === k)) delete v[k];
    cambiar(v);
  }));
  raiz.querySelectorAll("[data-multi]").forEach(inp => inp.addEventListener("change", () => {
    const [clave, sub] = inp.dataset.multi.split(".");
    const v = structuredClone(valores);
    const actual = sub ? (v[clave]?.[sub] || []) : (v[clave] || []);
    let lista = inp.checked ? [...actual, inp.value] : actual.filter(x => x !== inp.value);
    if (lista.length > Number(inp.dataset.limite)) { inp.checked = false; avisar(`Solo puedes elegir ${inp.dataset.limite}.`, "error"); return; }
    if (sub) v[clave] = { ...v[clave], [sub]: lista }; else v[clave] = lista;
    cambiar(v);
  }));
  raiz.querySelectorAll("[data-mejora]").forEach(b => b.addEventListener("click", () => {
    const radio = b.closest(".paso").querySelector("[data-paso]");
    const clave = radio.dataset.paso;
    const v = structuredClone(valores);
    const m = v[clave].mejoras = v[clave].mejoras || {};
    m[b.dataset.mejora] = Math.max(0, (m[b.dataset.mejora] || 0) + Number(b.dataset.delta));
    if (!m[b.dataset.mejora]) delete m[b.dataset.mejora];
    cambiar(v);
  }));
  // search inside a long list: hides what doesn't match and opens the levels that have matches
  raiz.querySelectorAll("[data-buscar-opciones]").forEach(campo => {
    const filtrar = () => {
    busquedas[campo.dataset.buscarOpciones] = campo.value;
    const q = campo.value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().split(/\s+/).filter(Boolean);
    const paso = campo.closest(".paso, .mejoras");
    paso.querySelectorAll("[data-texto]").forEach(x => { x.hidden = !q.every(w => x.dataset.texto.includes(w)); });
    paso.querySelectorAll("details.nivel-conjuros").forEach(d => { if (q.length) d.open = !!d.querySelector("[data-texto]:not([hidden])"); });
    };
    campo.addEventListener("input", filtrar);
    if (campo.value) filtrar();
  });
  raiz.querySelector('[data-subida="sugerir"]')?.addEventListener("click", () => cambiar(sugerir(srd, h, n, valores)));
  raiz.querySelector('[data-subida="cancelar"]')?.addEventListener("click", cerrar);
  raiz.querySelector('[data-subida="guardar"]')?.addEventListener("click", () => guardar(aplicarNivel(srd, hoja, n, valores)));
}
