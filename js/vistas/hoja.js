// Character sheet rendering (read-only view used by players and DMs).
import { calcular, conSigno, CARS } from "../reglas.js";
import { esc } from "../ui.js";

const PESTANAS = [
  ["estadisticas", "Estadísticas"], ["combate", "Combate"], ["conjuros", "Conjuros"],
  ["rasgos", "Rasgos"], ["inventario", "Inventario"], ["historia", "Historia"]
];

export function htmlHoja(srd, hoja, { jugable = false, pestana = "estadisticas" } = {}) {
  const r = calcular(srd, hoja);
  const clase = srd.clases[hoja.identidad.clase];
  const especie = srd.especies[hoja.identidad.especie];
  const trasfondo = srd.trasfondos[hoja.identidad.trasfondo];
  const pg = hoja.estado?.pg ?? r.pgMax;
  const pct = Math.max(0, Math.min(100, Math.round((pg / r.pgMax) * 100)));
  const tieneMagia = !!r.magia.clase || r.magia.otros.length > 0;
  const est = hoja.estado || {};
  const usados = est.usos || {};

  return `
  <div class="hoja">
    <header class="hoja-cabecera">
      <div class="hoja-titulo">
        <h1>${esc(hoja.historia.nombre || "Sin nombre")}</h1>
        <p class="sub">${esc(especie.nombre)} · ${esc(clase.nombre)} ${r.nivel} · ${esc(trasfondo.nombre)}</p>
      </div>
      <div class="hoja-vida">
        ${jugable ? `<button class="btn ajuste-pg" data-pg="-1" aria-label="Recibir daño">−</button>` : ""}
        <div class="vida-centro">
          <div class="vida-texto"><span>Puntos de golpe</span><strong>${pg} / ${r.pgMax}${est.pgTemp ? ` <small>+${est.pgTemp} temp.</small>` : ""}</strong></div>
          <div class="barra-pg"><span style="--pct:${pct}%"></span></div>
        </div>
        ${jugable ? `<button class="btn ajuste-pg" data-pg="1" aria-label="Curar">+</button>` : ""}
      </div>
      ${jugable ? `<div class="vida-cantidad">
        <label>Cantidad <input type="number" id="cantidad-pg" min="1" max="999" value="1" inputmode="numeric"></label>
        <button class="btn btn-chico" id="pg-temp">Dar PG temporales</button>
        <label class="casilla"><input type="checkbox" id="inspiracion" ${est.inspiracion ? "checked" : ""}> Inspiración heroica</label>
      </div>` : ""}
      <div class="hoja-resumen">
        ${dato("CA", r.ca, r.caDetalle)}
        ${dato("Iniciativa", conSigno(r.iniciativa))}
        ${dato("Velocidad", `${r.velocidad} pies`)}
        ${dato("Competencia", conSigno(r.competencia))}
        ${dato("Percepción pasiva", r.percepcionPasiva)}
      </div>
      ${jugable ? `<div class="acciones descansos">
        <button class="btn" id="descanso-corto">Descanso corto</button>
        <button class="btn btn-primario" id="descanso-largo">Descanso largo</button>
      </div>` : ""}
    </header>

    <nav class="pestanas" role="tablist">
      ${PESTANAS.filter(([id]) => id !== "conjuros" || tieneMagia).map(([id, nombre]) =>
        `<button role="tab" data-pestana="${id}" class="${id === pestana ? "activa" : ""}">${nombre}</button>`).join("")}
    </nav>

    <section class="panel-pestana" data-panel="estadisticas" ${pestana === "estadisticas" ? "" : "hidden"}>
      <div class="caracteristicas">
        ${CARS.map(c => {
          const v = r.caracteristicas[c];
          const nombre = srd.caracteristicas.find(x => x.id === c).abrev;
          return `<div class="car ${v.ajustado ? "ajustado" : ""}">
            <span class="car-nombre">${nombre}</span>
            <span class="car-mod">${conSigno(v.mod)}</span>
            <span class="car-valor">${v.valor}</span>
            <span class="car-salv ${r.salvaciones[c].competente ? "comp" : ""}" title="Tirada de salvación">Salv. ${conSigno(r.salvaciones[c].bono)}</span>
          </div>`;
        }).join("")}
      </div>
      <h3>Habilidades</h3>
      <ul class="habilidades">
        ${r.habilidades.map(h => `<li class="${h.competente ? "comp" : ""}">
          <span class="punto">${h.pericia ? "◆" : h.competente ? "●" : "○"}</span>
          <span class="hab-nombre">${esc(h.nombre)} <small>(${srd.caracteristicas.find(x => x.id === h.caracteristica).abrev})</small></span>
          <span class="hab-bono">${conSigno(h.bono)}</span></li>`).join("")}
      </ul>
      <p class="nota">● competencia · ◆ pericia</p>
    </section>

    <section class="panel-pestana" data-panel="combate" ${pestana === "combate" ? "" : "hidden"}>
      <div class="hoja-resumen">
        ${dato("Dado de golpe", `1${r.dadoGolpe}`)}
        ${dato("Visión en la oscuridad", r.vision ? `${r.vision} pies` : "—")}
        ${dato("Tamaño", r.tamano)}
      </div>
      <h3>Ataques</h3>
      ${r.ataques.length ? `<table class="tabla">
        <thead><tr><th>Arma</th><th>Ataque</th><th>Daño</th></tr></thead>
        <tbody>${r.ataques.map(a => `<tr>
          <td>${esc(a.nombre)}${a.maestria ? `<br><small>Maestría: ${esc(a.maestria)}</small>` : ""}${!a.competente ? `<br><small class="aviso-texto">sin competencia</small>` : ""}</td>
          <td>${conSigno(a.bono)}</td><td>${esc(a.dano)} ${esc(a.tipoDano)}</td></tr>`).join("")}</tbody>
      </table>` : `<p class="nota">Sin armas.</p>`}
      ${r.resistencias.length ? `<p><strong>Resistencias:</strong> ${esc(r.resistencias.join(", "))}</p>` : ""}
      <h3>Competencias</h3>
      <p><strong>Armas:</strong> ${esc(nombresArmas(r.competencias.armas))}</p>
      <p><strong>Armaduras:</strong> ${esc(r.competencias.armaduras.join(", ") || "ninguna")}</p>
      <p><strong>Herramientas:</strong> ${esc(r.competencias.herramientas.map(h => srd.objetos[h]?.nombre || h).join(", ") || "ninguna")}</p>
      <p><strong>Idiomas:</strong> ${esc(r.competencias.idiomas.join(", "))}</p>
    </section>

    ${tieneMagia ? `<section class="panel-pestana" data-panel="conjuros" ${pestana === "conjuros" ? "" : "hidden"}>
      ${r.magia.clase ? `
        <div class="hoja-resumen">
          ${dato("CD de salvación", r.magia.clase.cd)}
          ${dato("Ataque de conjuro", conSigno(r.magia.clase.ataque))}
          ${dato(r.magia.clase.pacto ? "Espacios de pacto" : "Espacios", espaciosTexto(r.magia.clase.espacios))}
        </div>
        ${filasEspacios(r.magia.clase.espacios, est.espaciosUsados || [], jugable)}
        ${listaConjuros(srd, "Trucos", r.magia.clase.trucos)}
        ${listaConjuros(srd, "Siempre preparados", r.magia.clase.siempre)}
        ${listaConjuros(srd, "Conjuros preparados", r.magia.clase.preparados)}
        ${r.magia.clase.libro.length ? listaConjuros(srd, "Libro de conjuros", r.magia.clase.libro) : ""}` : ""}
      ${r.magia.otros.map(o => `
        <h3>${esc(o.fuente)}</h3>
        <p class="nota">CD ${o.cd} · ataque ${conSigno(o.ataque)} · ${esc(o.nota)}</p>
        ${listaConjuros(srd, "Trucos", o.trucos)}${listaConjuros(srd, "Conjuros", o.conjuros)}`).join("")}
    </section>` : ""}

    <section class="panel-pestana" data-panel="rasgos" ${pestana === "rasgos" ? "" : "hidden"}>
      ${r.rasgos.map(x => `<details class="rasgo">
        <summary><strong>${esc(x.nombre)}</strong> <small>${esc(x.fuente)}</small>
          ${x.usos ? `<span class="pentagramas en-resumen">${pentagramas(x.usos, usados[claveRasgo(x)] || 0, jugable, `uso:${claveRasgo(x)}`)}</span>` : ""}
          ${x.reserva ? `<span class="usos">${x.reserva} PG</span>` : ""}</summary>
        <p>${esc(x.texto)}</p>
        ${x.usos ? `<p class="nota">${esc(textoRecarga(x.recarga))}</p>` : ""}
        </details>`).join("")}
    </section>

    <section class="panel-pestana" data-panel="inventario" ${pestana === "inventario" ? "" : "hidden"}>
      <p><strong>Oro:</strong> ${hoja.inventario.oro} PO</p>
      <ul class="lista">
        ${hoja.inventario.objetos.map(o => {
          const d = srd.objetos[o.id];
          return `<li><div><strong>${esc(d?.nombre || o.nombre || o.id)}</strong>${o.cantidad > 1 ? ` × ${o.cantidad}` : ""}
            ${d?.contenido ? `<small>${esc(d.contenido)}</small>` : ""}</div>
            ${o.equipado ? `<span class="estado ok">Equipado</span>` : ""}</li>`;
        }).join("")}
      </ul>
    </section>

    <section class="panel-pestana" data-panel="historia" ${pestana === "historia" ? "" : "hidden"}>
      ${bloque("Trasfondo", trasfondo.nombre + ". " + trasfondo.resumen)}
      ${bloque("Historia", hoja.historia.trasfondo)}
      ${bloque("Personalidad", hoja.historia.personalidad)}
      ${bloque("Apariencia", hoja.historia.apariencia)}
      ${bloque("Notas", hoja.historia.notas)}
    </section>
  </div>`;
}

export function activarPestanas(raiz) {
  raiz.querySelectorAll("[data-pestana]").forEach(boton => {
    boton.onclick = () => {
      raiz.querySelectorAll("[data-pestana]").forEach(b => b.classList.toggle("activa", b === boton));
      raiz.querySelectorAll("[data-panel]").forEach(p => { p.hidden = p.dataset.panel !== boton.dataset.pestana; });
    };
  });
}

function dato(etiqueta, valor, titulo = "") {
  return `<div class="dato" ${titulo ? `title="${esc(titulo)}"` : ""}><span>${esc(etiqueta)}</span><strong>${esc(valor)}</strong></div>`;
}

function bloque(titulo, texto) {
  return texto ? `<h3>${esc(titulo)}</h3><p class="texto-largo">${esc(texto)}</p>` : "";
}

function espaciosTexto(espacios) {
  const partes = [];
  espacios.forEach((n, i) => { if (n) partes.push(`${n}× nv ${i + 1}`); });
  return partes.join(", ") || "—";
}

function nombresArmas(lista) {
  const n = { sencillas: "sencillas", marciales: "marciales", marciales_ligeras: "marciales ligeras", marciales_sutiles_o_ligeras: "marciales sutiles o ligeras" };
  return lista.map(x => n[x] || x).join(", ");
}

export function tarjetaConjuro(srd, id, extra = "") {
  const c = srd.conjuros[id];
  if (!c) return "";
  return `<details class="conjuro">
    <summary><strong>${esc(c.nombre)}</strong> <small>${c.nivel === 0 ? "Truco" : `Nivel ${c.nivel}`} · ${esc(c.escuela)}${c.concentracion ? " · C" : ""}${c.ritual ? " · R" : ""}</small>${extra}</summary>
    <p class="meta-conjuro">${esc(c.tiempo)} · ${esc(c.alcance)} · ${esc(c.componentes)} · ${esc(c.duracion)}</p>
    ${c.resumen ? `<p>${esc(c.resumen)}</p>` : ""}
    <details class="original"><summary>Ver texto original (SRD, inglés)</summary><p>${esc(c.textoOriginal).replaceAll("\n", "<br>")}</p></details>
  </details>`;
}

function listaConjuros(srd, titulo, ids) {
  if (!ids?.length) return "";
  return `<h3>${esc(titulo)}</h3>${ids.map(id => tarjetaConjuro(srd, id)).join("")}`;
}

// ---------- In-play helpers ----------

const PENTAGRAMA = `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 4.5 L29.11 32.5 L5.26 15.2 L34.74 15.2 L10.89 32.5 Z"/></svg>`;

export const claveRasgo = (x) => `${x.fuente}:${x.nombre}`;

function textoRecarga(r) {
  return { largo: "Se recupera con un descanso largo.", corto: "Se recupera con un descanso corto o largo.",
    corto1_largo: "Recuperas 1 con un descanso corto y todos con uno largo." }[r] || "";
}

function pentagramas(total, gastados, jugable, clave) {
  return Array.from({ length: total }, (_, i) => {
    const disponible = i < total - gastados;
    const etiqueta = `${disponible ? "Disponible" : "Gastado"} (${i + 1} de ${total})`;
    return jugable
      ? `<button class="pentagrama ${disponible ? "disponible" : ""}" data-gastar="${esc(clave)}" data-disponible="${disponible}" aria-label="${etiqueta}">${PENTAGRAMA}</button>`
      : `<span class="pentagrama ${disponible ? "disponible" : ""}" role="img" aria-label="${etiqueta}">${PENTAGRAMA}</span>`;
  }).join("");
}

function filasEspacios(espacios, usados, jugable) {
  return espacios.map((n, i) => n ? `<div class="fila-espacios"><span>Nivel ${i + 1}</span>
    <div class="pentagramas">${pentagramas(n, usados[i] || 0, jugable, `espacio:${i}`)}</div></div>` : "").join("");
}

// Applies a rest to a sheet's state. Returns the new state.
export function descansar(srd, hoja, tipo) {
  const r = calcular(srd, hoja);
  const est = structuredClone(hoja.estado || {});
  est.usos = est.usos || {};
  const pacto = r.magia.clase?.pacto;
  if (tipo === "largo") {
    est.pg = r.pgMax;
    est.pgTemp = 0;
    est.espaciosUsados = [];
    est.usos = {};
    if (hoja.identidad.especie === "humano") est.inspiracion = true;
  } else {
    if (pacto) est.espaciosUsados = [];
    for (const x of r.rasgos) {
      const k = claveRasgo(x);
      if (!est.usos[k]) continue;
      if (x.recarga === "corto") est.usos[k] = 0;
      if (x.recarga === "corto1_largo") est.usos[k] = Math.max(0, est.usos[k] - 1);
    }
  }
  return est;
}

// Wires up the in-play controls. `cambiar(nuevoEstado)` must save and re-render.
export function activarJuego(raiz, srd, hoja, cambiar) {
  const r = calcular(srd, hoja);
  const est = () => structuredClone(hoja.estado || {});
  const cantidad = () => Math.max(1, Number(raiz.querySelector("#cantidad-pg")?.value) || 1);

  raiz.querySelectorAll(".ajuste-pg").forEach(b => {
    b.onclick = () => {
      const e = est();
      let pg = e.pg ?? r.pgMax;
      let n = cantidad();
      if (b.dataset.pg === "-1") {
        const temp = e.pgTemp || 0;
        const deTemp = Math.min(temp, n);
        e.pgTemp = temp - deTemp;
        pg = Math.max(0, pg - (n - deTemp));
      } else {
        pg = Math.min(r.pgMax, pg + n);
      }
      e.pg = pg;
      cambiar(e);
    };
  });
  raiz.querySelector("#pg-temp")?.addEventListener("click", () => {
    const e = est();
    e.pgTemp = Math.max(e.pgTemp || 0, cantidad()); // temporary HP don't stack: keep the higher
    cambiar(e);
  });
  raiz.querySelector("#inspiracion")?.addEventListener("change", (ev) => {
    const e = est(); e.inspiracion = ev.target.checked; cambiar(e);
  });
  raiz.querySelectorAll("[data-gastar]").forEach(b => {
    b.onclick = (ev) => {
      ev.preventDefault();
      const e = est();
      const [tipo, ...resto] = b.dataset.gastar.split(":");
      const delta = b.dataset.disponible === "true" ? 1 : -1;
      if (tipo === "espacio") {
        const i = Number(resto[0]);
        e.espaciosUsados = e.espaciosUsados || [];
        e.espaciosUsados[i] = Math.max(0, Math.min(r.magia.clase.espacios[i], (e.espaciosUsados[i] || 0) + delta));
      } else {
        const k = resto.join(":");
        const rasgo = r.rasgos.find(x => claveRasgo(x) === k);
        e.usos = e.usos || {};
        e.usos[k] = Math.max(0, Math.min(rasgo?.usos || 0, (e.usos[k] || 0) + delta));
      }
      cambiar(e);
    };
  });
  raiz.querySelector("#descanso-corto")?.addEventListener("click", () => cambiar(descansar(srd, hoja, "corto"), "Descanso corto: recuperaste tus usos de descanso corto."));
  raiz.querySelector("#descanso-largo")?.addEventListener("click", () => cambiar(descansar(srd, hoja, "largo"), "Descanso largo: PG, espacios y usos recuperados."));
}

export function pestanaActiva(raiz) {
  return raiz.querySelector("[data-pestana].activa")?.dataset.pestana || "estadisticas";
}

// Mounts a playable sheet in `contenedor`: re-renders on every change and saves with a short delay.
export function montarHojaJugable(contenedor, srd, hoja, guardar, avisar = () => {}) {
  let pestana = "estadisticas";
  let temporizador = null;
  const dibujar = () => {
    contenedor.innerHTML = htmlHoja(srd, hoja, { jugable: true, pestana });
    activarPestanas(contenedor);
    contenedor.querySelectorAll("[data-pestana]").forEach(b => b.addEventListener("click", () => { pestana = b.dataset.pestana; }));
    activarJuego(contenedor, srd, hoja, (nuevo, mensaje) => {
      hoja.estado = nuevo;
      dibujar();
      if (mensaje) avisar(mensaje);
      clearTimeout(temporizador);
      temporizador = setTimeout(() => guardar(hoja).catch(e => avisar(`No se pudo guardar: ${e.message}`, "error")), 600);
    });
  };
  dibujar();
}
