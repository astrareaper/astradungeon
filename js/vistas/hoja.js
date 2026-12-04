// Character sheet rendering (read-only view used by players and DMs).
import { calcular, conSigno, CARS } from "../reglas.js";
import { esc } from "../ui.js";

const PESTANAS = [
  ["estadisticas", "Estadísticas"], ["combate", "Combate"], ["conjuros", "Conjuros"],
  ["rasgos", "Rasgos"], ["inventario", "Inventario"], ["historia", "Historia"]
];

export function htmlHoja(srd, hoja) {
  const r = calcular(srd, hoja);
  const clase = srd.clases[hoja.identidad.clase];
  const especie = srd.especies[hoja.identidad.especie];
  const trasfondo = srd.trasfondos[hoja.identidad.trasfondo];
  const pg = hoja.estado?.pg ?? r.pgMax;
  const pct = Math.max(0, Math.min(100, Math.round((pg / r.pgMax) * 100)));
  const tieneMagia = !!r.magia.clase || r.magia.otros.length > 0;

  return `
  <div class="hoja">
    <header class="hoja-cabecera">
      <div class="hoja-titulo">
        <h1>${esc(hoja.historia.nombre || "Sin nombre")}</h1>
        <p class="sub">${esc(especie.nombre)} · ${esc(clase.nombre)} ${r.nivel} · ${esc(trasfondo.nombre)}</p>
      </div>
      <div class="hoja-vida">
        <div class="barra-pg"><span style="--pct:${pct}%"></span></div>
        <small>PG ${pg} / ${r.pgMax}${hoja.estado?.pgTemp ? ` (+${hoja.estado.pgTemp} temp.)` : ""}</small>
      </div>
      <div class="hoja-resumen">
        ${dato("CA", r.ca, r.caDetalle)}
        ${dato("Iniciativa", conSigno(r.iniciativa))}
        ${dato("Velocidad", `${r.velocidad} pies`)}
        ${dato("Competencia", conSigno(r.competencia))}
        ${dato("Percepción pasiva", r.percepcionPasiva)}
      </div>
    </header>

    <nav class="pestanas" role="tablist">
      ${PESTANAS.filter(([id]) => id !== "conjuros" || tieneMagia).map(([id, nombre], i) =>
        `<button role="tab" data-pestana="${id}" class="${i === 0 ? "activa" : ""}">${nombre}</button>`).join("")}
    </nav>

    <section class="panel-pestana" data-panel="estadisticas">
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

    <section class="panel-pestana" data-panel="combate" hidden>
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

    ${tieneMagia ? `<section class="panel-pestana" data-panel="conjuros" hidden>
      ${r.magia.clase ? `
        <div class="hoja-resumen">
          ${dato("CD de salvación", r.magia.clase.cd)}
          ${dato("Ataque de conjuro", conSigno(r.magia.clase.ataque))}
          ${dato(r.magia.clase.pacto ? "Espacios de pacto" : "Espacios", espaciosTexto(r.magia.clase.espacios))}
        </div>
        ${listaConjuros(srd, "Trucos", r.magia.clase.trucos)}
        ${listaConjuros(srd, "Siempre preparados", r.magia.clase.siempre)}
        ${listaConjuros(srd, "Conjuros preparados", r.magia.clase.preparados)}
        ${r.magia.clase.libro.length ? listaConjuros(srd, "Libro de conjuros", r.magia.clase.libro) : ""}` : ""}
      ${r.magia.otros.map(o => `
        <h3>${esc(o.fuente)}</h3>
        <p class="nota">CD ${o.cd} · ataque ${conSigno(o.ataque)} · ${esc(o.nota)}</p>
        ${listaConjuros(srd, "Trucos", o.trucos)}${listaConjuros(srd, "Conjuros", o.conjuros)}`).join("")}
    </section>` : ""}

    <section class="panel-pestana" data-panel="rasgos" hidden>
      ${r.rasgos.map(x => `<details class="rasgo">
        <summary><strong>${esc(x.nombre)}</strong> <small>${esc(x.fuente)}</small>
          ${x.usos ? `<span class="usos">${x.usos} uso${x.usos === 1 ? "" : "s"}</span>` : ""}
          ${x.reserva ? `<span class="usos">${x.reserva} PG</span>` : ""}</summary>
        <p>${esc(x.texto)}</p></details>`).join("")}
    </section>

    <section class="panel-pestana" data-panel="inventario" hidden>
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

    <section class="panel-pestana" data-panel="historia" hidden>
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
