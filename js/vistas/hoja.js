// Character sheet rendering (read-only view used by players and DMs).
import { calcular, conSigno, CARS } from "../reglas.js";
import { esc, mensajeError } from "../ui.js";
import { firmaDe } from "../vivo.js";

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
      ${!jugable && est.inspiracion ? `<p class="nota">Tiene inspiración heroica.</p>` : ""}
      ${jugable ? `<div class="vida-cantidad">
        <label>Cantidad <input type="number" id="cantidad-pg" min="1" max="999" value="1" inputmode="numeric"></label>
        <button class="btn btn-chico" id="pg-temp">Dar PG temporales</button>
        <span class="inspiracion">Inspiración heroica ${pentagramas(1, est.inspiracion ? 0 : 1, true, "inspiracion")}</span>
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
      ${jugable ? `<label class="campo oro">Oro (PO) <input type="number" id="oro" min="0" step="1" value="${hoja.inventario.oro}"></label>`
        : `<p><strong>Oro:</strong> ${hoja.inventario.oro} PO</p>`}
      <ul class="lista inventario">
        ${hoja.inventario.objetos.map((o, i) => {
          const d = srd.objetos[o.id];
          const equipable = d && (d.tipo === "arma" || d.tipo === "armadura");
          return `<li>
            <div><strong>${esc(d?.nombre || o.nombre || o.id)}</strong>${!jugable && o.cantidad > 1 ? ` × ${o.cantidad}` : ""}
              ${d?.contenido ? `<small>${esc(d.contenido)}</small>` : ""}${!d ? `<small>Objeto personalizado</small>` : ""}</div>
            ${jugable ? `<div class="acciones">
              <button class="btn btn-chico" data-cantidad="${i}" data-delta="-1" aria-label="Uno menos">−</button>
              <span class="cantidad">${o.cantidad}</span>
              <button class="btn btn-chico" data-cantidad="${i}" data-delta="1" aria-label="Uno más">+</button>
              ${equipable ? `<button class="btn btn-chico ${o.equipado ? "btn-activo" : ""}" data-equipar="${i}">${o.equipado ? "Equipado" : "Equipar"}</button>` : ""}
              <button class="btn btn-chico btn-peligro" data-quitar="${i}" aria-label="Quitar ${esc(d?.nombre || o.nombre || "")}">Quitar</button>
            </div>` : o.equipado ? `<span class="estado ok">Equipado</span>` : ""}
          </li>`;
        }).join("")}
      </ul>
      ${jugable ? `<form id="agregar-objeto" class="formulario agregar">
        <label>Añadir objeto
          <select name="id">
            <option value="">— Elige del equipo del SRD —</option>
            ${[["armas", "Armas"], ["armaduras", "Armaduras"], ["paquetes", "Paquetes"], ["herramientas", "Herramientas"], ["objetos", "Otros"]].map(([g, t]) =>
              `<optgroup label="${t}">${srd.equipo[g].map(x => `<option value="${x.id}">${esc(x.nombre)}${x.costo ? ` (${esc(x.costo)})` : ""}</option>`).join("")}</optgroup>`).join("")}
          </select></label>
        <label>…o escribe uno propio <input name="nombre" maxlength="60" placeholder="Ej. Poción de curación"></label>
        <div class="formulario en-linea"><input name="cantidad" type="number" min="1" value="1" aria-label="Cantidad"><button class="btn btn-primario" type="submit">Añadir</button></div>
      </form>` : ""}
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

// Wires up the in-play controls. `aplicar(fn, mensaje)` runs fn on the sheet, then saves and re-renders.
export function activarJuego(raiz, srd, hoja, aplicar) {
  const r = calcular(srd, hoja);
  const cantidad = () => Math.max(1, Number(raiz.querySelector("#cantidad-pg")?.value) || 1);
  const conEstado = (fn, mensaje) => aplicar((h) => { h.estado = h.estado || {}; fn(h.estado); }, mensaje);

  raiz.querySelectorAll(".ajuste-pg").forEach(b => {
    b.onclick = () => conEstado(e => {
      let pg = e.pg ?? r.pgMax;
      const n = cantidad();
      if (b.dataset.pg === "-1") {
        const temp = e.pgTemp || 0;
        const deTemp = Math.min(temp, n);
        e.pgTemp = temp - deTemp;
        pg = Math.max(0, pg - (n - deTemp));
      } else {
        pg = Math.min(r.pgMax, pg + n);
      }
      e.pg = pg;
    });
  });
  raiz.querySelector("#pg-temp")?.addEventListener("click", () => conEstado(e => {
    e.pgTemp = Math.max(e.pgTemp || 0, cantidad()); // temporary HP don't stack: keep the higher
  }));
  raiz.querySelectorAll("[data-gastar]").forEach(b => {
    b.onclick = (ev) => {
      ev.preventDefault();
      const [tipo, ...resto] = b.dataset.gastar.split(":");
      const delta = b.dataset.disponible === "true" ? 1 : -1;
      conEstado(e => {
        if (tipo === "inspiracion") {
          e.inspiracion = delta < 0;
        } else if (tipo === "espacio") {
          const i = Number(resto[0]);
          e.espaciosUsados = e.espaciosUsados || [];
          e.espaciosUsados[i] = Math.max(0, Math.min(r.magia.clase.espacios[i], (e.espaciosUsados[i] || 0) + delta));
        } else {
          const k = resto.join(":");
          const rasgo = r.rasgos.find(x => claveRasgo(x) === k);
          e.usos = e.usos || {};
          e.usos[k] = Math.max(0, Math.min(rasgo?.usos || 0, (e.usos[k] || 0) + delta));
        }
      });
    };
  });
  raiz.querySelector("#descanso-corto")?.addEventListener("click", () =>
    aplicar(h => { h.estado = descansar(srd, h, "corto"); }, "Descanso corto: recuperaste tus usos de descanso corto."));
  raiz.querySelector("#descanso-largo")?.addEventListener("click", () =>
    aplicar(h => { h.estado = descansar(srd, h, "largo"); }, "Descanso largo: PG, espacios y usos recuperados."));

  // Inventory
  raiz.querySelector("#oro")?.addEventListener("change", (ev) =>
    aplicar(h => { h.inventario.oro = Math.max(0, Math.floor(Number(ev.target.value) || 0)); }));
  raiz.querySelectorAll("[data-cantidad]").forEach(b => {
    b.onclick = () => aplicar(h => {
      const o = h.inventario.objetos[Number(b.dataset.cantidad)];
      o.cantidad = Math.max(0, o.cantidad + Number(b.dataset.delta));
    });
  });
  raiz.querySelectorAll("[data-equipar]").forEach(b => {
    b.onclick = () => aplicar(h => {
      const o = h.inventario.objetos[Number(b.dataset.equipar)];
      const d = srd.objetos[o.id];
      const ponerse = !o.equipado;
      // only one body armor and one shield at a time
      if (ponerse && d?.tipo === "armadura") {
        for (const x of h.inventario.objetos) {
          const dx = srd.objetos[x.id];
          if (dx?.tipo === "armadura" && (dx.categoria === "escudo") === (d.categoria === "escudo")) x.equipado = false;
        }
      }
      o.equipado = ponerse;
    });
  });
  raiz.querySelectorAll("[data-quitar]").forEach(b => {
    b.onclick = () => {
      if (!confirm("¿Quitar este objeto del inventario?")) return;
      aplicar(h => { h.inventario.objetos.splice(Number(b.dataset.quitar), 1); });
    };
  });
  raiz.querySelector("#agregar-objeto")?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const d = new FormData(ev.target);
    const id = d.get("id");
    const nombre = d.get("nombre").trim();
    const n = Math.max(1, Number(d.get("cantidad")) || 1);
    if (!id && !nombre) return;
    aplicar(h => {
      if (id) {
        const ya = h.inventario.objetos.find(o => o.id === id);
        if (ya) ya.cantidad += n; else h.inventario.objetos.push({ id, cantidad: n, equipado: false });
      } else {
        h.inventario.objetos.push({ id: `propio_${Date.now().toString(36)}`, nombre, cantidad: n, equipado: false });
      }
    }, "Objeto añadido");
  });
}

export function pestanaActiva(raiz) {
  return raiz.querySelector("[data-pestana].activa")?.dataset.pestana || "estadisticas";
}

// Mounts a playable sheet in `contenedor`: re-renders on every change and saves with a short delay.
// `guardar(hoja, antes)` receives the sheet and the last saved version (needed for the campaign history).
export function montarHojaJugable(contenedor, srd, hoja, guardar, avisar = () => {}) {
  let pestana = "estadisticas";
  let temporizador = null;
  let guardada = structuredClone(hoja);
  let guardando = Promise.resolve();
  let enCurso = 0; // saves scheduled or running
  const dibujar = () => {
    contenedor.innerHTML = htmlHoja(srd, hoja, { jugable: true, pestana });
    activarPestanas(contenedor);
    contenedor.querySelectorAll("[data-pestana]").forEach(b => b.addEventListener("click", () => { pestana = b.dataset.pestana; }));
    activarJuego(contenedor, srd, hoja, (fn, mensaje) => {
      fn(hoja);
      dibujar();
      if (mensaje) avisar(mensaje);
      if (!temporizador) enCurso++;
      clearTimeout(temporizador);
      temporizador = setTimeout(() => {
        temporizador = null;
        const copia = structuredClone(hoja);
        guardando = guardando.then(async () => {
          try {
            const res = await guardar(copia, guardada);
            guardada = res ? structuredClone(res) : copia;
            // If the stored sheet brought in changes made elsewhere and nothing new was clicked meanwhile, show them.
            if (res && firmaDe(hoja) === firmaDe(copia) && firmaDe(res) !== firmaDe(copia)) {
              hoja = structuredClone(res);
              dibujar();
            }
          } catch (e) {
            console.error("Error al guardar la hoja", e);
            avisar(`No se pudo guardar: ${mensajeError(e)}`, "error");
          } finally {
            enCurso--;
          }
        });
      }, 600);
    });
  };
  dibujar();
  return {
    // A newer version arrived from elsewhere (live update). Shown right away unless a save of ours is
    // pending; in that case that save merges it and redraws. Returns true if the sheet changed.
    recibir(nueva) {
      if (!nueva || enCurso > 0 || firmaDe(nueva) === firmaDe(guardada)) return false;
      hoja = structuredClone(nueva);
      guardada = structuredClone(nueva);
      dibujar();
      return true;
    }
  };
}
