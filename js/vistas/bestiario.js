// SRD bestiary (Biblioteca › Bestiario, both profiles): search, filters and the stat block in Spanish.
// `htmlFichaMonstruo` is reused by encounters.
import { esc, cargando, mensajeError } from "../ui.js?v=202612100300";
import { htmlNav } from "./navegacion.js?v=202612100300";
import { cargarMonstruos } from "../srd.js?v=202612100300";

const CARS = [["fue", "FUE"], ["des", "DES"], ["con", "CON"], ["int", "INT"], ["sab", "SAB"], ["car", "CAR"]];
const HABILIDADES = { acrobacias: "Acrobacias", trato_animales: "Trato con animales", arcanos: "Arcanos", atletismo: "Atletismo", engano: "Engaño",
  historia: "Historia", perspicacia: "Perspicacia", intimidacion: "Intimidación", investigacion: "Investigación", medicina: "Medicina",
  naturaleza: "Naturaleza", percepcion: "Percepción", interpretacion: "Interpretación", persuasion: "Persuasión", religion: "Religión",
  juego_de_manos: "Juego de manos", sigilo: "Sigilo", supervivencia: "Supervivencia" };
const MOVIMIENTO = { caminar: "", volar: "volar", nadar: "nadar", trepar: "trepar", excavar: "excavar" };
const SECCIONES = [["rasgos", "Rasgos"], ["acciones", "Acciones"], ["adicionales", "Acciones adicionales"], ["reacciones", "Reacciones"], ["legendarias", "Acciones legendarias"]];
export const VD_NUM = (vd) => ({ "1/8": 0.125, "1/4": 0.25, "1/2": 0.5 }[vd] ?? Number(vd));

const signo = (n) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);
const mod = (v) => Math.floor((v - 10) / 2);
export const velocidadTexto = (v) => Object.entries(v).filter(([k]) => k !== "levitar")
  .map(([k, p]) => `${MOVIMIENTO[k] ? MOVIMIENTO[k] + " " : ""}${p} pies${k === "volar" && v.levitar ? " (levitar)" : ""}`).join(", ");

function lineaAtaque(a) {
  if (!a) return "";
  const dano = a.dano?.length ? a.dano.map((d, i) => `${i ? "y " : ""}${d.media}${d.dados ? ` (${d.dados})` : ""} ${d.tipo}`).join(" ") : "";
  if (a.salvacion) return `<span class="ataque-linea">Salvación de ${a.salvacion.toUpperCase()} CD ${a.cd}${dano ? ` · ${dano}` : ""}</span>`;
  const distancia = [a.alcance ? `alcance ${a.alcance} pies` : "", a.rango ? `rango ${a.rango.join("/")} pies` : ""].filter(Boolean).join(" o ");
  return `<span class="ataque-linea">Ataque ${a.tipo} ${signo(a.bono)} · ${distancia}${dano ? ` · ${dano}` : ""}</span>`;
}

function htmlEntrada(e) {
  return `<div class="entrada-monstruo"><strong>${esc(e.nombre)}.</strong> ${lineaAtaque(e.ataque)}
    ${e.propio ? (e.resumen ? `<p>${esc(e.resumen)}</p>` : "") : e.resumen ? `<p>${esc(e.resumen)}</p><details><summary>Texto original</summary><p class="texto-original" lang="en">${esc(e.texto)}</p></details>`
      : `<p class="texto-original" lang="en">${esc(e.texto)}</p>`}</div>`;
}

export function htmlFichaMonstruo(m) {
  const defensa = [
    m.vulnerabilidades.length ? `<p><strong>Vulnerable a</strong> ${esc(m.vulnerabilidades.join(", "))}</p>` : "",
    m.resistencias.length ? `<p><strong>Resistente a</strong> ${esc(m.resistencias.join(", "))}</p>` : "",
    m.inmunidades.length || m.inmunidadesCondicion.length ? `<p><strong>Inmune a</strong> ${esc([...m.inmunidades, ...m.inmunidadesCondicion].join(", "))}</p>` : "",
    m.notasDefensa ? `<p class="nota">${esc(m.notasDefensa.join("; "))}</p>` : ""
  ].join("");
  const habilidades = Object.entries(m.habilidades || {}).map(([k, v]) => `${HABILIDADES[k] || k} ${signo(v)}`).join(", ");
  const sentidos = [...m.sentidos.map(s => `${s.tipo} ${s.pies} pies`), `Percepción pasiva ${m.percepcionPasiva}`].join(", ");
  return `<article class="ficha-monstruo">
    <header><h3>${esc(m.nombre)}</h3><small>${esc(m.tamano)} · ${esc(m.tipo)} · ${esc(m.alineamiento)}</small></header>
    <div class="ficha-cifras">
      <span><b>CA</b> ${m.ca}</span><span><b>PG</b> ${m.pg}${m.pgDados ? ` (${esc(m.pgDados)})` : ""}</span>
      <span><b>Iniciativa</b> ${signo(m.iniciativa)}</span><span><b>Velocidad</b> ${esc(velocidadTexto(m.velocidad))}</span>
    </div>
    <div class="ficha-car">${CARS.map(([k, n]) => `<div><b>${n}</b><span>${m.car[k] ?? "—"}</span><small>${m.car[k] != null ? signo(mod(m.car[k])) : ""} · salv. ${signo(m.salvaciones[k] ?? 0)}</small></div>`).join("")}</div>
    ${habilidades ? `<p><strong>Habilidades</strong> ${esc(habilidades)}</p>` : ""}
    ${defensa}
    <p><strong>Sentidos</strong> ${esc(sentidos)}</p>
    <p><strong>Idiomas</strong> ${esc(m.idiomas)}</p>
    <p><strong>VD</strong> ${esc(m.vd)} (${m.px.toLocaleString("es-MX")} PX${m.pxGuarida ? `, ${m.pxGuarida.toLocaleString("es-MX")} en su guarida` : ""}; competencia ${signo(m.bonoComp)})</p>
    ${m.equipoEn ? `<p><strong>Equipo</strong> <span lang="en">${esc(m.equipoEn)}</span></p>` : ""}
    ${SECCIONES.filter(([k]) => m[k]?.length).map(([k, t]) => `<h4>${t}</h4>${k === "legendarias" && m.legendariasIntro ? `<p class="nota">${esc(m.legendariasIntro)}</p>` : ""}${m[k].map(htmlEntrada).join("")}`).join("")}
    ${m.propio ? `${m.descripcion ? `<p class="nota">${esc(m.descripcion)}</p>` : ""}<p class="nota">Monstruo propio (homebrew).</p>`
      : `<p class="nota fuente-srd">SRD 5.2.1 (CC-BY-4.0). Los textos de rasgos y acciones están en el original mientras se traducen.</p>`}
  </article>`;
}

export async function vistaBestiario(vista, perfil = "dm") {
  const base = perfil === "dm" ? "#/dm" : "#/jugador";
  cargando(vista, "Abriendo el bestiario…");
  let b;
  try { b = await cargarMonstruos(); } catch (e) {
    vista.innerHTML = `<p class="error">${esc(mensajeError(e))}</p><a href="${base}/biblioteca" class="btn">Volver</a>`;
    return;
  }
  const tipos = [...new Set(b.lista.map(m => m.tipo.replace(/ \(.*\)/, "")))].sort();
  const vds = [...new Set(b.lista.map(m => m.vd))].sort((x, y) => VD_NUM(x) - VD_NUM(y));
  vista.innerHTML = `${htmlNav({ atras: { href: `${base}/biblioteca`, texto: "Biblioteca" }, ruta: [{ texto: "Biblioteca", href: `${base}/biblioteca` }, { texto: "Bestiario" }] })}
    <section class="tarjeta">
      <header class="encabezado"><h1>Bestiario</h1><small class="nota">${b.lista.length} criaturas del SRD</small></header>
      <div class="filtros-bestiario formulario">
        <input type="search" id="buscar-monstruo" placeholder="Buscar por nombre (también en inglés)" aria-label="Buscar">
        <div class="fila-filtros">
          <label>Tipo <select id="filtro-tipo"><option value="">Todos</option>${tipos.map(t => `<option>${esc(t)}</option>`).join("")}</select></label>
          <label>VD desde <select id="vd-min">${vds.map(v => `<option>${v}</option>`).join("")}</select></label>
          <label>hasta <select id="vd-max">${vds.map((v, i) => `<option ${i === vds.length - 1 ? "selected" : ""}>${v}</option>`).join("")}</select></label>
        </div>
      </div>
      <ul class="lista-monstruos" id="lista-monstruos"></ul>
      <div class="acciones centro"><button class="btn" id="mas-monstruos" hidden>Mostrar más</button></div>
    </section>`;
  const lista = vista.querySelector("#lista-monstruos");
  let limite = 40;
  const sinAcentos = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const dibujar = () => {
    const q = sinAcentos(vista.querySelector("#buscar-monstruo").value.trim());
    const tipo = vista.querySelector("#filtro-tipo").value;
    const min = VD_NUM(vista.querySelector("#vd-min").value), max = VD_NUM(vista.querySelector("#vd-max").value);
    const hallados = b.lista.filter(m => (!q || sinAcentos(m.nombre).includes(q) || m.en.toLowerCase().includes(q))
      && (!tipo || m.tipo.startsWith(tipo)) && VD_NUM(m.vd) >= min && VD_NUM(m.vd) <= max);
    lista.innerHTML = hallados.slice(0, limite).map(m => `<li>
      <button class="fila-monstruo" data-monstruo="${esc(m.id)}" aria-expanded="false">
        <span><strong>${esc(m.nombre)}</strong><small>${esc(m.tipo)}</small></span>
        <span class="cifras-monstruo"><span>VD ${esc(m.vd)}</span><span>CA ${m.ca}</span><span>PG ${m.pg}</span></span>
      </button><div class="ficha-hueco" hidden></div></li>`).join("") || `<li class="nota">Nada coincide con esa búsqueda.</li>`;
    const mas = vista.querySelector("#mas-monstruos");
    mas.hidden = hallados.length <= limite;
    mas.textContent = `Mostrar más (${hallados.length - limite})`;
  };
  lista.addEventListener("click", (ev) => {
    const b2 = ev.target.closest("[data-monstruo]");
    if (!b2) return;
    const hueco = b2.nextElementSibling;
    const abierto = !hueco.hidden;
    hueco.hidden = abierto;
    b2.setAttribute("aria-expanded", String(!abierto));
    if (!abierto && !hueco.innerHTML) hueco.innerHTML = htmlFichaMonstruo(b.porId[b2.dataset.monstruo]);
  });
  vista.querySelector("#mas-monstruos").onclick = () => { limite += 40; dibujar(); };
  for (const id of ["#buscar-monstruo", "#filtro-tipo", "#vd-min", "#vd-max"]) vista.querySelector(id).addEventListener("input", () => { limite = 40; dibujar(); });
  dibujar();
}
