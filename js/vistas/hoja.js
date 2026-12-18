// Character sheet rendering (read-only view used by players and DMs).
import { htmlEfectosRasgo, leerEfectosRasgo, activarEfectosRasgo, textoEfectos } from "./efectos.js?v=202612180009";
import { espaciosLibres, nivelParaLanzar, nivelesPotenciar, efectoPotenciado, valorTruco, componenteConsumido, cdConcentracion, puedeRitual, RECUPERACIONES, recuperaPacto, usosParaEspacio } from "../lanzar.js?v=202612180009";
import { RANURAS, NOMBRE_RANURA, MAX_SINTONIZADOS, ranurasPara, equipar, desequipar, reacomodar, defDe, necesitaBase, dadoVersatil, esDosManos } from "../equipo.js?v=202612180009";
import { calcular, pesoObjeto, conSigno, CARS, especieDe, trasfondoDe } from "../reglas.js?v=202612180009";
import { esc, mensajeError } from "../ui.js?v=202612180009";
import { fichaObjeto, lineaDe } from "../objetos.js?v=202612180009";
import { tarjetaConjuro } from "./conjuros.js?v=202612180009";
import { htmlFiltros, activarFiltros, atributosFiltro } from "./filtros.js?v=202612180009";
import { htmlFichaObjeto, activarFichas, abrirCatalogoObjetos, objetoDeCesta } from "./objetos.js?v=202612180009";
import { firmaDe } from "../vivo.js?v=202612180009";
import { htmlAvisoSubida, htmlSubida, activarSubida } from "./subida.js?v=202612180009";
import { nivelesPendientes } from "../subida.js?v=202612180009";
import { claseDeClase, claseRareza, claseEscuela, ESCUELAS } from "../colores.js?v=202612180009";
import { svgClase } from "./iconosClase.js?v=202612180009";
import { htmlBarraXp } from "./experiencia.js?v=202612180009";

const PESTANAS = [
  ["estadisticas", "Estadísticas"], ["combate", "Combate"], ["equipo", "Equipo"], ["conjuros", "Conjuros"],
  ["rasgos", "Rasgos"], ["inventario", "Inventario"], ["historia", "Historia"]
];

// SRD equipment groups, in the order the pickers show them.
export const GRUPOS_EQUIPO = [["armas", "Armas"], ["armaduras", "Armaduras"], ["aventura", "Equipo de aventurero"], ["paquetes", "Paquetes"],
  ["herramientas", "Herramientas"], ["objetos", "Otros"], ["magicos", "Objetos mágicos"]];
export const opcionesEquipo = (srd, conCosto = true) => GRUPOS_EQUIPO.filter(([g]) => srd.equipo[g]?.length).map(([g, t]) =>
  `<optgroup label="${t}">${srd.equipo[g].map(x => `<option value="${x.id}">${esc(x.nombre)}${conCosto && x.costo ? ` (${esc(x.costo)})` : ""}</option>`).join("")}</optgroup>`).join("");
// Consumables only go down for players: SRD data (`consumible`) or the object's own flag (custom items, DM override).
export const esConsumible = (srd, o) => o.consumible ?? srd.objetos[o.id]?.consumible ?? false;
export const nombreDeObjeto = (srd, o) => srd.objetos[o.id]?.nombre || o.nombre || o.id;

// `modo` (playable sheets only): "personal" (the player's own original, free), "jugador" (campaign copy: items and gold
// only go down freely, gold up needs a reason, no rests, inspiration can only be spent) or "dm" (everything).
// `enVenta`: ids of items with an open sale (campaign player), or null when selling isn't available.
// `reglas`: the campaign rules ({ carga, pesoMonedas }); personal sheets use the SRD carrying rule as a guide.
export function htmlHoja(srd, hoja, { jugable = false, pestana = "estadisticas", enlaceConvoy = "", modo = "personal", enVenta = null, reglas = { carga: "srd" }, xp = null } = {}) {
  const restringido = jugable && modo === "jugador";
  const r = calcular(srd, hoja, reglas);
  const clase = srd.clases[hoja.identidad.clase];
  const especie = especieDe(srd, hoja);
  const trasfondo = trasfondoDe(srd, hoja);
  const pg = hoja.estado?.pg ?? r.pgMax;
  const pct = Math.max(0, Math.min(100, Math.round((pg / r.pgMax) * 100)));
  const tieneMagia = !!r.magia.clase || r.magia.otros.length > 0;
  const est = hoja.estado || {};
  const usados = est.usos || {};

  return `
  <div class="hoja">
    <header class="hoja-cabecera ${claseDeClase(hoja.identidad.clase)}">
      <span class="marca-clase">${svgClase(hoja.identidad.clase)}</span>
      ${xp ? htmlBarraXp(xp.p, xp.etiqueta) : ""}
      <div class="hoja-titulo">
        <p class="linea-clase"><span class="icono-clase-mini">${svgClase(hoja.identidad.clase)}</span>${esc(clase.nombre)} ${r.nivel}${r.subclase ? ` · ${esc(r.subclase.nombre)}` : ""}</p>
        <h1>${esc(hoja.historia.nombre || "Sin nombre")}</h1>
        <p class="sub">${esc(especie.nombre)} · ${esc(trasfondo.nombre)}</p>
      </div>
      <div class="hoja-vida">
        <div class="anillo-pg ${pct > 50 ? "" : pct > 25 ? "medio" : "bajo"}" role="img" aria-label="Puntos de golpe: ${pg} de ${r.pgMax}${est.pgTemp ? `, más ${est.pgTemp} temporales` : ""}">
          <svg viewBox="0 0 132 132" aria-hidden="true"><circle class="fondo-anillo" cx="66" cy="66" r="54"/>
            <circle class="valor-anillo" cx="66" cy="66" r="54" stroke-dasharray="${(pct * 3.3929).toFixed(1)} 339.3" transform="rotate(-90 66 66)"/></svg>
          <span class="anillo-centro"><strong>${pg}</strong><small>de ${r.pgMax} PG</small>${est.pgTemp ? `<em>+${est.pgTemp} temp.</em>` : ""}</span>
        </div>
        ${jugable ? `<div class="vida-controles">
          <label class="vida-cant">Cantidad <input type="number" id="cantidad-pg" min="1" max="999" value="1" inputmode="numeric"></label>
          <div class="vida-botones">
            <button class="btn ajuste-pg dano" data-pg="-1" aria-label="Recibir daño">− Daño</button>
            <button class="btn ajuste-pg cura" data-pg="1" aria-label="Curar">+ Curar</button>
          </div>
          <button class="btn btn-chico" id="pg-temp">PG temporales</button>
          <span class="inspiracion">${pentagramas(1, est.inspiracion ? 0 : 1, !restringido || !!est.inspiracion, "inspiracion")} Inspiración heroica</span>
        </div>` : est.inspiracion ? `<p class="nota">Tiene inspiración heroica.</p>` : ""}
      </div>
      ${htmlConcentracion(est, jugable)}
      <div class="hoja-numeros">
        ${numero(r.ca, "CA", r.caDetalle)}
        ${numero(conSigno(r.iniciativa), "Iniciativa")}
        ${numero(r.velocidad, "Pies")}
        ${r.magia.clase ? numero(r.magia.clase.cd, "CD conjuros", "", true) + numero(conSigno(r.magia.clase.ataque), "Ataque mágico", "", true) : ""}
        ${numero(conSigno(r.competencia), "Competencia")}
        ${numero(r.percepcionPasiva, "Perc. pasiva")}
      </div>
      ${jugable && !restringido ? `<div class="acciones descansos">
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
      ${htmlAtaques(srd, hoja, r, jugable)}
      ${r.resistencias.length ? `<p><strong>Resistencias:</strong> ${esc(r.resistencias.join(", "))}</p>` : ""}
      <h3>Competencias</h3>
      <dl class="competencias">
        ${[["Armas", r.competencias.armas.map(x => NOMBRE_ARMAS[x] || x)],
          ["Armaduras", ["ligera", "media", "pesada", "escudo"].filter(x => r.competencias.armaduras.includes(x)).map(x => NOMBRE_ARMADURAS[x])],
          ["Herramientas", r.competencias.herramientas.map(h => srd.objetos[h]?.nombre || h)],
          ["Idiomas", r.competencias.idiomas]].map(([t, l]) => `<div class="fila-competencia"><dt>${t}</dt>
          <dd>${l.length ? l.map(x => `<span class="chip">${esc(x.charAt(0).toUpperCase() + x.slice(1))}</span>`).join("") : `<span class="tenue">Ninguna</span>`}</dd></div>`).join("")}
      </dl>
    </section>

    <section class="panel-pestana" data-panel="equipo" ${pestana === "equipo" ? "" : "hidden"}>
      ${htmlEquipo(srd, hoja, r, jugable)}
    </section>

    ${tieneMagia ? `<section class="panel-pestana" data-panel="conjuros" ${pestana === "conjuros" ? "" : "hidden"}>
      ${htmlConjuros(srd, hoja, r, est, jugable, modo)}
    </section>` : ""}

    <section class="panel-pestana" data-panel="rasgos" ${pestana === "rasgos" ? "" : "hidden"}>
      ${r.rasgos.map(x => `<details class="rasgo">
        <summary><strong>${esc(x.nombre)}</strong> <small>${esc(x.fuente)}</small>
          ${x.usos ? `<span class="pentagramas en-resumen">${pentagramas(x.usos, usados[claveRasgo(x)] || 0, jugable, `uso:${claveRasgo(x)}`, x.icono)}</span>` : ""}
          ${x.reserva ? `<span class="usos reserva">${x.icono ? `<span class="pentagrama recurso icono-${x.icono} disponible" aria-hidden="true">${svgIcono(x.icono)}</span>` : ""}${x.reserva} PG</span>` : ""}</summary>
        <p>${esc(x.texto)}</p>
        ${x.efectos?.length ? `<p class="efectos-calculados"><span class="chip-ficha">calculado</span> ${esc(textoEfectos(x.efectos))}</p>` : ""}
        ${x.usos ? `<p class="nota">${esc(textoRecarga(x.recarga))}</p>` : ""}
        </details>`).join("")}
      ${jugable && modo === "dm" ? `<details class="anadir-rasgo"><summary>+ Añadir rasgo personalizado</summary>
        <p class="nota">Por ejemplo, algo que nace de su historia. Aparece aquí con la fuente «Rasgo del DM».</p>
        <form id="form-rasgo" class="formulario">
          <label>Nombre <input name="nombre" required maxlength="60"></label>
          <label>Descripción <textarea name="texto" rows="3" required maxlength="1000"></textarea></label>
          <div class="formulario en-linea">
            <label>Usos <input name="usos" type="number" min="0" max="20" placeholder="Sin límite"></label>
            <label>Se recupera con
              <select name="recarga"><option value="">—</option><option value="corto">Descanso corto</option><option value="largo">Descanso largo</option></select></label>
          </div>
          ${htmlEfectosRasgo(srd)}
          <button class="btn btn-primario" type="submit">Añadir rasgo</button>
        </form></details>` : ""}
    </section>

    <section class="panel-pestana" data-panel="inventario" ${pestana === "inventario" ? "" : "hidden"}>
      ${htmlOro(hoja.inventario.oro || 0, jugable, restringido)}
      ${htmlCarga(r.carga, hoja, jugable && modo !== "jugador")}
      ${htmlFiltrosInventario(srd, hoja.inventario.objetos)}
      <ul class="lista inventario">
        ${hoja.inventario.objetos.map((o, i) => {
          const d = srd.objetos[o.id];
          const equipable = ranurasPara(srd, o).length > 0;
          const consumible = esConsumible(srd, o);
          const nombre = nombreDeObjeto(srd, o);
          const equipar = equipable ? `<button class="btn btn-chico ${o.equipado ? "btn-activo" : ""}" data-equipar="${i}" title="${o.equipado && o.ranura ? esc(NOMBRE_RANURA[o.ranura]) : "Se pone en la primera ranura libre"}">${o.equipado ? "Equipado" : "Equipar"}</button>` : "";
          // fixed action bar: quantity on the left, the buttons always in the same order, Quitar always last
          const cantidadHtml = !jugable ? (o.cantidad > 1 ? `<span class="cantidad">×${o.cantidad}</span>` : "")
            : restringido ? (consumible ? `<span class="cantidad">${o.cantidad}</span><button class="btn btn-chico" data-usar="${i}" ${o.cantidad ? "" : "disabled"}>${d?.conjuro ? "Leer" : "Usar"}</button>`
              : o.cantidad > 1 ? `<span class="cantidad">×${o.cantidad}</span>` : "")
            : `<span class="contador"><button class="btn-mini" data-cantidad="${i}" data-delta="-1" aria-label="Uno menos">−</button>
              <span class="cantidad">${o.cantidad}</span>
              <button class="btn-mini" data-cantidad="${i}" data-delta="1" aria-label="Uno más">+</button></span>`;
          // three fixed slots (Equipar · Vender · Quitar); an empty slot keeps its place so the buttons line up on every card
          const hueco = (clase, html) => `<span class="hueco ${clase}">${html}</span>`;
          const botones = !jugable ? hueco("hueco-equipar", o.equipado ? `<span class="estado ok">Equipado</span>` : "")
            : hueco("hueco-equipar", equipar)
              + hueco("hueco-medio", restringido && enVenta ? (enVenta.has(o.id) ? `<span class="estado pendiente">En venta</span>` : `<button class="btn btn-chico" data-vender="${i}">Vender</button>`) : "")
              + hueco("hueco-quitar", restringido ? `<button class="btn btn-chico btn-peligro" data-quitar-motivo="${i}" aria-label="Quitar ${esc(nombre)}">Quitar</button>`
                : `<button class="btn btn-chico btn-peligro" data-quitar="${i}" aria-label="Quitar ${esc(nombre)}">Quitar</button>`);
          const acciones = `<div class="barra-objeto"><div class="barra-cantidad">${cantidadHtml}</div><div class="barra-botones">${botones}</div></div>
            ${restringido ? `<div class="panel-quitar" data-panel-quitar="${i}" hidden></div>` : ""}`;
          // DM: marking something consumable lives in the card's details (never on weapons or armour)
          const marcar = modo === "dm" && jugable && !["arma", "armadura"].includes(d ? defDe(srd, o)?.tipo : "")
            ? `<label class="opcion marcar-consumible"><input type="checkbox" data-marcar-consumible="${i}" ${consumible ? "checked" : ""}> Marcar como consumible (se gasta con «Usar»)</label>` : "";
          const gastadas = Math.min(d?.cargas?.max || 0, est.cargas?.[o.id] || 0);
          const cuerpo = `${jugable && r.carga.contenedores.length && !r.carga.contenedores.some(k => k.id === o.id) ? `<select class="guardar-en" data-contenedor="${i}" aria-label="Dónde lo llevas">
                <option value="">En la mochila</option>${r.carga.contenedores.map(k => `<option value="${k.id}" ${o.contenedor === k.id ? "selected" : ""}>En ${esc(k.nombre)}</option>`).join("")}</select>` : ""}
              ${d?.cargas && o.cantidad > 0 ? `<div class="cargas-objeto"><span class="pentagramas">${pentagramas(d.cargas.max, gastadas, jugable, `carga:${o.id}`, "chispa", { soloGastar: restringido })}</span>
                <small>${d.cargas.max > 8 ? "" : `${d.cargas.max - gastadas} / ${d.cargas.max} ${o.id === "botiquin" ? "usos" : "cargas"} · `}${esc(textoCargas(d.cargas))}${o.cantidad > 1 ? ` · ${o.cantidad} unidades: al agotarse una, empieza la siguiente` : ""}${!restringido && jugable ? " · + corrige" : ""}</small>
                ${jugable && gastadas && hoja.estado?.recargaPendiente?.[o.id] ? `<div class="recarga-fisica">Al amanecer: tira ${esc(d.cargas.recupera)} y escribe el resultado
                  <input type="number" min="0" max="${maximoDados(d.cargas.recupera)}" inputmode="numeric" class="cantidad-corta" data-recarga-valor="${esc(o.id)}" aria-label="Resultado de ${esc(d.cargas.recupera)}">
                  <button type="button" class="btn btn-chico" data-recargar="${esc(o.id)}">Recargar</button>
                  <button type="button" class="btn btn-chico" data-recargar-auto="${esc(o.id)}">Tirar por mí</button></div>` : ""}</div>` : ""}`;
          const f = fichaObjeto(srd, o, { hoja, r, indice: i, reglas });
          const extra = [
            ...(o.equipado && o.ranura ? [{ t: `equipado · ${NOMBRE_RANURA[o.ranura].toLowerCase()}`, clase: "equipado" }] : []),
            ...(o.sintonizado ? [{ t: "sintonizado", clase: "equipado" }] : []),
            ...(r.carga.modo !== "libre" && o.cantidad > 1 ? [{ t: `${Math.round(pesoObjeto(srd, o) * o.cantidad * 10) / 10} lb en total` }] : [])
          ];
          return `<li class="objeto-inv ${f.rareza ? `con-rareza brilla-rareza ${claseRareza(f.rareza)}` : ""}" ${atributosFiltro("inv", categoriasInventario(srd, o, consumible), `${f.nombre} ${f.tipo}`)}>
            ${htmlFichaObjeto(f, { clave: `inv:${o.id}:${i}`, cuerpo, chipsExtra: extra, mas: marcar })}
            ${acciones}
          </li>`;
        }).join("")}
      </ul>
      ${enlaceConvoy ? `<p class="acciones"><a class="btn btn-chico" href="${esc(enlaceConvoy)}">Enviar a un compañero o dejar en el convoy</a></p>` : ""}
      ${restringido ? `<p class="nota">Los objetos nuevos llegan por recompensas, el convoy o tu DM. Los consumibles se gastan con «Usar».</p>` : ""}
      ${jugable && !restringido ? `<div class="acciones agregar"><button class="btn btn-primario" id="abrir-catalogo">+ Añadir objetos</button>
        <small class="nota">Catálogo del SRD con buscador y filtros, o un objeto propio.</small></div>` : ""}
    </section>

    <section class="panel-pestana" data-panel="historia" ${pestana === "historia" ? "" : "hidden"}>
      ${bloque("Trasfondo", trasfondo.nombre + ". " + trasfondo.resumen)}
      ${bloque("Historia", hoja.historia.trasfondo)}
      ${bloque("Personalidad", hoja.historia.personalidad)}
      ${bloque("Apariencia", hoja.historia.apariencia)}
      ${htmlCuaderno(hoja, { jugable, modo })}
    </section>
  </div>`;
}

export function activarPestanas(raiz, abiertos = null, filtros = {}) {
  activarFichas(raiz, abiertos);
  activarFiltros(raiz, filtros);
  raiz.querySelectorAll("[data-pestana]").forEach(boton => {
    boton.onclick = () => {
      raiz.querySelectorAll("[data-pestana]").forEach(b => b.classList.toggle("activa", b === boton));
      raiz.querySelectorAll("[data-panel]").forEach(p => { p.hidden = p.dataset.panel !== boton.dataset.pestana; });
    };
  });
}

// Gold: −10 −5 −1 · amount · +1 +5 +10. The buttons only move a counter; "Sumar"/"Restar" applies it at once.
// Free modes can also type the amount; in a campaign the player adds gold with a reason (asked once), which the DM sees.
function htmlOro(oro, jugable, restringido) {
  const valor = jugable && !restringido
    ? `<input type="number" id="oro" min="0" step="1" value="${oro}" inputmode="numeric" aria-label="Oro en PO">`
    : `<strong>${oro}</strong>`;
  const boton = (n) => `<button class="btn btn-oro" data-oro="${n}" aria-label="${n > 0 ? "Sumar" : "Restar"} ${Math.abs(n)} PO al contador">${n > 0 ? "+" : "−"}${Math.abs(n)}</button>`;
  return `<div class="oro-control ${jugable ? "" : "solo"}">
      ${jugable ? `<div class="oro-botones">${[-10, -5, -1].map(boton).join("")}</div>` : ""}
      <div class="oro-valor"><span>Oro</span>${valor}<small>PO</small></div>
      ${jugable ? `<div class="oro-botones">${[1, 5, 10].map(boton).join("")}</div>` : ""}
    </div>
    ${jugable ? `<div class="oro-contador" id="oro-contador" hidden>
      <span id="oro-delta" class="oro-delta"></span>
      <button class="btn btn-chico btn-primario" type="button" id="oro-aplicar"></button>
      <button class="btn btn-chico" type="button" id="oro-limpiar">Cancelar</button>
    </div>` : ""}
    ${restringido ? `<form id="oro-razon" class="tarjeta oro-razon" hidden>
      <p><strong id="oro-pendiente"></strong></p>
      <label>¿De dónde sale? <select name="motivo"><option>Venta</option><option>Recompensa</option><option>Otro</option></select></label>
      <label>Detalle (opcional) <input name="detalle" maxlength="120" placeholder="Ej. Vendí la daga en la herrería"></label>
      <p class="nota">Tu DM verá este cambio y su motivo.</p>
      <div class="acciones"><button class="btn btn-primario" type="submit">Sumar</button><button class="btn" type="button" id="oro-cancelar">Cancelar</button></div>
    </form>` : ""}`;
}

// Big number of the sheet's header (A6): value on top, small label under it; class numbers take the class colour.
function numero(valor, etiqueta, titulo = "", deClase = false) {
  return `<div class="numero ${deClase ? "texto-clase" : ""}" ${titulo ? `title="${esc(titulo)}"` : ""}><strong class="numero-grande">${esc(valor)}</strong><span class="etiqueta-num">${esc(etiqueta)}</span></div>`;
}

function dato(etiqueta, valor, titulo = "") {
  return `<div class="dato" ${titulo ? `title="${esc(titulo)}"` : ""}><span>${esc(etiqueta)}</span><strong>${esc(valor)}</strong></div>`;
}

function bloque(titulo, texto) {
  return texto ? `<h3>${esc(titulo)}</h3><p class="texto-largo">${esc(texto)}</p>` : "";
}

const NOMBRE_ARMAS = { sencillas: "sencillas", marciales: "marciales", marciales_ligeras: "marciales ligeras", marciales_sutiles_o_ligeras: "marciales sutiles o ligeras" };
const NOMBRE_ARMADURAS = { ligera: "ligeras", media: "medias", pesada: "pesadas", escudo: "escudos" };
const listaY = (l) => (l.length <= 1 ? l.join("") : `${l.slice(0, -1).join(", ")} y ${l[l.length - 1]}`);
function nombresArmas(lista) {
  return lista.map(x => NOMBRE_ARMAS[x] || x).join(", ");
}
// Proficiency line under the hand and armor slots of the Equipo tab; warns when the item there isn't covered.
function competenciaRanura(srd, r, k, d, i) {
  const arm = r.competencias.armaduras;
  const armas = `armas ${listaY(r.competencias.armas.map(x => NOMBRE_ARMAS[x] || x))}`;
  let texto, falta = false;
  if (k === "cuerpo") {
    const t = ["ligera", "media", "pesada"].filter(x => arm.includes(x)).map(x => NOMBRE_ARMADURAS[x]);
    texto = t.length ? `Competente con armaduras ${listaY(t)}` : "Sin competencia con armaduras";
    falta = d?.tipo === "armadura" && d.categoria !== "escudo" && !arm.includes(d.categoria);
  } else if (k === "mano_principal" || k === "mano_secundaria") {
    texto = `Competente con ${armas}`;
    if (k === "mano_secundaria") texto += arm.includes("escudo") ? " y escudos" : " · sin escudos";
    falta = d?.categoria === "escudo" ? !arm.includes("escudo")
      : d?.tipo === "arma" && r.ataques.find(a => a.indice === i)?.competente === false;
  } else return "";
  return `<small class="ranura-comp ${falta ? "aviso-texto" : ""}">${falta ? "⚠ No eres competente con lo equipado. " : ""}${esc(texto)}</small>`;
}

// Combat: equipped weapons (versatile ones show both damages, lit as they are held), the off-hand attack,
// ammunition left with "Disparar", and the rest of the weapons folded away.
function htmlAtaques(srd, hoja, r, jugable) {
  const fila = (a) => `<tr class="${a.equipado ? "" : "apagado"}">
    <td>${esc(a.nombre)}${a.enMano ? `<br><small>${a.aDosManos ? "A dos manos" : a.enMano === "principal" ? "Mano principal" : "Mano secundaria"}</small>` : ""}
      ${a.maestria ? `<br><small>Maestría: ${esc(a.maestria)}</small>` : ""}${!a.competente ? `<br><small class="aviso-texto">sin competencia</small>` : ""}
      ${a.municion ? `<br><small class="${a.municionQueda ? "" : "aviso-texto"}">${esc(nombreDeObjeto(srd, { id: a.municion }))}: ${a.municionQueda}</small>
        ${jugable && a.equipado ? `<button class="btn-mini" data-disparar="${a.municion}" ${a.municionQueda ? "" : "disabled"} aria-label="Gastar una munición">−1</button>` : ""}` : ""}</td>
    <td>${conSigno(a.bono)}</td>
    <td>${a.versatil ? `<span class="${a.aDosManos ? "apagado" : "encendido"}">${esc(a.dano)}</span> / <span class="${a.aDosManos ? "encendido" : "apagado"}">${esc(a.danoDos)}</span><br><small>una mano / dos manos</small>` : esc(a.dano)} ${esc(a.tipoDano)}</td>
  </tr>`;
  const puestas = r.ataques.filter(a => a.equipado || a.id === "golpe");
  const otras = r.ataques.filter(a => !a.equipado && a.id !== "golpe");
  const otraMano = r.ataques.find(a => a.otraMano);
  return `${puestas.length ? `<table class="tabla">
      <thead><tr><th>Arma</th><th>Ataque</th><th>Daño</th></tr></thead>
      <tbody>${puestas.map(fila).join("")}
        ${otraMano ? `<tr><td>${esc(otraMano.nombre)}<br><small>Ataque con la otra mano (acción adicional)</small></td><td>${conSigno(otraMano.bono)}</td><td>${esc(otraMano.danoOtraMano)} ${esc(otraMano.tipoDano)}</td></tr>` : ""}</tbody>
    </table>` : `<p class="nota">No tienes armas equipadas. Equípalas en la pestaña Equipo.</p>`}
    ${otras.length ? `<details class="otras-armas"><summary>Otras armas del inventario (${otras.length})</summary>
      <table class="tabla"><tbody>${otras.map(fila).join("")}</tbody></table></details>` : ""}`;
}

// Equipment tab: one row per slot with what is in it (a picker when playable), versatile grip, magic item bases,
// attunement (max 3) and warnings.
function htmlEquipo(srd, hoja, r, jugable) {
  const objetos = hoja.inventario?.objetos || [];
  const slots = r.equipo.slots;
  const nombre = (i) => nombreDeObjeto(srd, objetos[i]);
  const filas = RANURAS.map(([k, etiqueta]) => {
    const i = slots[k];
    const caben = objetos.map((o, j) => ({ o, j })).filter(x => ranurasPara(srd, x.o).includes(k));
    const dos = i != null && k === "mano_secundaria" && slots.mano_principal === i;
    const contenido = i == null ? `<span class="vacio">—</span>` : dos ? `<span class="tenue">${esc(nombre(i))} (a dos manos)</span>` : `<strong>${esc(nombre(i))}</strong>`;
    const selector = jugable && caben.length && !dos ? `<select data-ranura-select="${k}" data-actual="${i ?? -1}" aria-label="${esc(etiqueta)}">
        <option value="">— Vacío —</option>${caben.map(x => `<option value="${x.j}" ${x.j === i ? "selected" : ""}>${esc(nombreDeObjeto(srd, x.o))}${x.o.equipado && x.j !== i ? " (en otra ranura)" : ""}</option>`).join("")}
      </select>` : "";
    const d = i != null ? defDe(srd, objetos[i]) : null;
    const versatil = jugable && k === "mano_principal" && d?.tipo === "arma" && dadoVersatil(d) && !esDosManos(d)
      ? `<button class="btn btn-chico ${objetos[i].dosManos ? "btn-activo" : ""}" data-dos-manos="${i}">${objetos[i].dosManos ? "A dos manos" : "Usar a dos manos"}</button>` : "";
    return `<div class="ranura ${i == null ? "libre" : ""}"><span class="ranura-nombre">${esc(etiqueta)}</span>
      <div class="ranura-objeto">${selector || contenido}${versatil}</div>${i != null && !dos ? lineaRanura(srd, r, objetos[i], i) : ""}${competenciaRanura(srd, r, k, d, i)}</div>`;
  }).join("");
  const sinBase = objetos.map((o, i) => ({ o, i })).filter(x => necesitaBase(srd, x.o));
  const sintonia = objetos.map((o, i) => ({ o, i, d: srd.objetos[o.id] })).filter(x => x.d?.sintonizacion);
  const llenos = sintonia.filter(x => x.o.sintonizado).length;
  return `${r.equipo.avisos.length ? `<ul class="avisos-equipo">${r.equipo.avisos.map(t => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}
    ${jugable && r.equipo.conflictos.length ? `<div class="acciones"><button class="btn btn-chico" id="reacomodar">Reacomodar equipo</button>
      <small class="nota">Deja puesto lo que cabe y guarda en la mochila lo que no.</small></div>` : ""}
    <div class="ranuras">${filas}</div>
    ${sinBase.length ? `<h3>¿Qué arma o armadura es?</h3>
      <p class="nota">Estos objetos mágicos sirven para varias armas o armaduras: elige cuál es para poder equiparlo.</p>
      ${sinBase.map(x => `<label class="campo">${esc(nombreDeObjeto(srd, x.o))}
        <select data-base="${x.i}" ${jugable ? "" : "disabled"}><option value="">— Elige —</option>
          ${srd.objetos[x.o.id].bases.map(b => `<option value="${b}">${esc(srd.objetos[b]?.nombre || b)}</option>`).join("")}</select></label>`).join("")}` : ""}
    ${sintonia.length ? `<h3>Sintonización <small>${llenos} / ${MAX_SINTONIZADOS}</small></h3>
      <ul class="lista">${sintonia.map(x => `<li><div><strong>${esc(x.d.nombre)}</strong>${x.d.sintonizacionPor ? `<small>Solo ${esc(x.d.sintonizacionPor)}</small>` : ""}</div>
        ${jugable ? `<button class="btn btn-chico ${x.o.sintonizado ? "btn-activo" : ""}" data-sintonizar="${x.i}" ${!x.o.sintonizado && llenos >= MAX_SINTONIZADOS ? "disabled" : ""}>${x.o.sintonizado ? "Sintonizado" : "Sintonizar"}</button>`
          : x.o.sintonizado ? `<span class="estado ok">Sintonizado</span>` : ""}</li>`).join("")}</ul>
      <p class="nota">Sintonizarte con un objeto lleva un descanso corto. Sus efectos solo funcionan sintonizado.</p>` : ""}
    ${r.equipo.efectos.length ? `<h3>Efectos activos</h3><ul class="lista">${[...new Set(r.equipo.efectos.map(e => e.fuente))].map(f => `<li><span>${esc(f)}</span></li>`).join("")}</ul>` : ""}`;
}

// Inventory kinds for the filter pills (an object can be in several: a magic weapon is Armas and Mágicos).
const CATEGORIAS_INV = [["equipado", "Equipado"], ["armas", "Armas"], ["armaduras", "Armaduras"], ["magicos", "Mágicos"], ["consumibles", "Consumibles"], ["provisiones", "Provisiones"], ["otros", "Otros"]];
function categoriasInventario(srd, o, consumible = esConsumible(srd, o)) {
  const d = srd.objetos[o.id] ? defDe(srd, o) : null;
  const c = [];
  if (o.equipado) c.push("equipado");
  if (d?.tipo === "arma") c.push("armas");
  if (d?.tipo === "armadura") c.push("armaduras");
  if (srd.objetos[o.id]?.tipo === "magico") c.push("magicos");
  if (consumible) c.push("consumibles");
  if (srd.objetos[o.id]?.provision || o.def?.provision) c.push("provisiones");
  if (!c.some(x => x !== "equipado")) c.push("otros");
  return c;
}
function htmlFiltrosInventario(srd, objetos) {
  if (objetos.length < 5) return "";
  const cuenta = {};
  for (const o of objetos) for (const c of categoriasInventario(srd, o)) cuenta[c] = (cuenta[c] || 0) + 1;
  return htmlFiltros("inv", [["", "Todo", objetos.length], ...CATEGORIAS_INV.filter(([k]) => cuenta[k]).map(([k, t]) => [k, t, cuenta[k]])],
    { buscar: objetos.length > 12 ? "Buscar en el inventario…" : "", etiqueta: "Tipo de objeto" });
}

// Key line under a filled slot: the attack for weapons in hand, AC and the rest for armour and magic items.
function lineaRanura(srd, r, o, i) {
  const a = r.ataques.find(x => x.indice === i);
  const f = fichaObjeto(srd, o);
  const texto = a ? `Ataque ${conSigno(a.bono)} · ${a.versatil && a.aDosManos ? a.danoDos : a.dano} ${a.tipoDano}` : f.linea.filter(x => !/PO|PP|PC|lb/.test(x)).join(" · ") || f.resumen;
  return texto ? `<small class="ranura-linea">${esc(texto)}</small>` : "";
}

// Carrying: a bar with weight / capacity (and the optional tiers), magic containers, and the "unlimited" switch.
function htmlCarga(carga, hoja, puedeCambiar) {
  if (carga.modo === "libre") return "";
  const pct = Math.min(100, Math.round(100 * carga.peso / carga.capacidad));
  const estado = { ok: "", cargado: "herida", muy: "critica", excedido: "critica" }[carga.nivel];
  const texto = carga.ilimitado ? "Carga ilimitada" : { ok: "Puedes moverte con normalidad.", cargado: "Cargado: −10 pies.", muy: "Muy cargado: −20 pies y desventaja en FUE, DES y CON.", excedido: "Te pasaste de tu capacidad: velocidad máxima 5 pies." }[carga.nivel];
  return `<div class="carga">
    <div class="carga-cabeza"><span>Carga</span><strong>${carga.peso} / ${carga.ilimitado ? "∞" : carga.capacidad} lb</strong></div>
    ${carga.ilimitado ? "" : `<progress class="barra-pg ${estado}" max="100" value="${pct}" aria-label="Carga ${pct}%"></progress>`}
    <small class="${carga.nivel === "ok" ? "" : "aviso-texto"}">${texto}${carga.tramos.length && !carga.ilimitado ? ` Tramos: ${carga.tramos[0]} y ${carga.tramos[1]} lb.` : ""}</small>
    ${carga.contenedores.map(k => `<small>${esc(k.nombre)}: ${k.usado} / ${k.capacidad} lb dentro (no cuentan en tu carga)</small>`).join("")}
    ${puedeCambiar ? `<label class="opcion"><input type="checkbox" id="carga-ilimitada" ${hoja.ajustes?.cargaIlimitada ? "checked" : ""}> Carga ilimitada para este personaje</label>` : ""}
  </div>`;
}

// Concentration banner on the main card: which spell, the "Romper" button and, after damage, the save reminder.
function htmlConcentracion(est, jugable) {
  const k = est.concentracion;
  if (!k) return "";
  return `<div class="concentracion" role="status">
    <span>Concentrando en <strong>${esc(k.nombre)}</strong>${k.nivel ? ` <small>(nivel ${k.nivel})</small>` : ""}</span>
    ${jugable ? `<button class="btn btn-chico" id="romper-concentracion">Romper concentración</button>` : ""}
    ${k.salvacion ? `<div class="salvacion-concentracion">
      <span>Recibiste daño: <strong>salvación de Constitución CD ${k.salvacion}</strong> para mantenerla.</span>
      ${jugable ? `<span class="acciones"><button class="btn btn-chico btn-primario" id="mantener-concentracion">La mantengo</button>
        <button class="btn btn-chico" id="perder-concentracion">La pierdo</button></span>` : ""}
    </div>` : ""}
  </div>`;
}

// Shown as small static text under the stepper (no hover on mobile); the title stays for desktop.
const gastoPotenciado = (n) => `Consume un espacio de nivel ${n}`;
const tituloPotenciado = (n) => `Lanza el conjuro a nivel ${n}: consume un espacio de nivel ${n} y aplica la mejora indicada`;

// Spells tab: free slots in the centre (grouped by level, not clickable: casting spends them), and every spell
// with its buttons: Lanzar, Lanzar potenciado (higher slot), Como ritual, Gratis (once per long rest).
function htmlConjuros(srd, hoja, r, est, jugable, modo) {
  const cl = r.magia.clase;
  const usados = est.espaciosUsados || [];
  const usos = est.usos || {};
  const esMago = hoja.identidad.clase === "mago";
  const preparados = new Set([...(cl?.preparados || []), ...(cl?.siempre || [])]);
  const conEspacios = !!cl?.espacios?.some(n => n);
  const fila = (id, { lanzar = false, ritual = false, gratis = null } = {}) => {
    const c = srd.conjuros[id];
    if (!c) return "";
    const partes = [];
    if (c.nivel === 0) {
      const v = valorTruco(c, r.nivel);
      partes.push(`<span class="etiqueta-voluntad">A voluntad</span>${v ? `<small>A tu nivel: <strong>${esc(v)}</strong></small>` : ""}`);
    } else if (jugable) {
      if (lanzar && conEspacios) {
        const n = nivelParaLanzar(c.nivel, cl.espacios, usados, cl.pacto);
        partes.push(`<button class="btn btn-chico btn-primario" data-lanzar="${id}" ${n ? "" : "disabled"} title="${n ? `Usa un espacio de nivel ${n}` : "No te quedan espacios de este nivel o superior"}">Lanzar${n && n !== c.nivel ? ` (nv ${n})` : ""}</button>`);
        const pot = c.mejora ? nivelesPotenciar(c.nivel, cl.espacios, usados, cl.pacto) : [];
        if (pot.length) partes.push(`<span class="potenciar" data-potenciar="${id}" data-niveles="${pot.join(",")}" data-i="0">
          <button class="btn-mini" data-pot-paso="-1" aria-label="Bajar el nivel" disabled>−</button>
          <span class="pot-nivel">Nv ${pot[0]}</span>
          <button class="btn-mini" data-pot-paso="1" aria-label="Subir el nivel" ${pot.length > 1 ? "" : "disabled"}>+</button>
          <button class="btn btn-chico" data-potenciar-lanzar="${id}" title="${tituloPotenciado(pot[0])}">Lanzar potenciado</button>
          <small class="pot-gasto">${gastoPotenciado(pot[0])}</small>
          <small class="pot-efecto">${esc(efectoPotenciado(c, pot[0]))}</small></span>`);
      }
      if (ritual && puedeRitual(c, { preparado: preparados.has(id), enLibro: (cl?.libro || []).includes(id), esMago }))
        partes.push(`<button class="btn btn-chico" data-ritual="${id}" title="Sin gastar espacio; tarda 10 minutos más">Como ritual</button>`);
      if (maestria.has(id)) partes.push(`<button class="btn btn-chico" data-sin-espacio="${id}" title="Maestría en conjuros: a su nivel más bajo, sin gastar espacio">Sin espacio (Maestría)</button>`);
      if (distintivo && distintivos.has(id)) {
        const k = claveRasgo(distintivo);
        const quedan = (distintivo.usos || 0) - (usos[k] || 0);
        partes.push(`<button class="btn btn-chico" data-distintivo="${id}" ${quedan > 0 ? "" : "disabled"} title="Conjuros distintivos: a nivel 3 sin gastar espacio; vuelven con un descanso corto">${quedan > 0 ? `Gratis (distintivo · ${quedan})` : "Distintivo: usado"}</button>`);
      }
      if (gratis) {
        const usado = (usos[gratis] || 0) >= 1;
        partes.push(`<button class="btn btn-chico" data-gratis="${esc(gratis)}" data-conjuro="${id}" ${usado ? "disabled" : ""}>${usado ? "Gratis: usado" : "Gratis (1 por descanso largo)"}</button>`);
      }
    }
    todos.add(id);
    return `<div class="conjuro-item" ${atributosFiltro("conj", [`n${c.nivel}`, ...(c.ritual ? ["ritual"] : []), ...(c.concentracion ? ["concentracion"] : []), claseEscuela(c.escuela)], `${c.nombre} ${c.en || ""} ${c.escuela || ""}`)}>${tarjetaConjuro(srd, id)}${partes.length ? `<div class="acciones-conjuro">${partes.join("")}</div>` : ""}</div>`;
  };
  const todos = new Set();
  const seccion = (cabeza, cuerpo) => `<div class="seccion-conjuros" data-seccion-filtrable="conj">${cabeza}${cuerpo}</div>`;
  const lista = (titulo, ids, ctx) => ids?.length ? seccion(`<h3>${esc(titulo)}</h3>`, ids.map(id => fila(id, ctx)).join("")) : "";
  const gastados = usados.some((u, i) => u && i < 5);
  const fuente = cl && hoja.identidad.clase === "hechicero" ? r.rasgos.find(x => x.nombre === "Fuente de magia" && x.usos) : null;
  // wizard 18 (Spell Mastery: always free at its lowest level) and 20 (Signature Spells: 2 free casts per short rest)
  const porNivel = hoja.elecciones?.porNivel || {};
  const maestria = new Set(esMago && r.nivel >= 18 ? porNivel[18]?.maestria_conjuros || [] : []);
  const distintivos = new Set(esMago && r.nivel >= 20 ? porNivel[20]?.conjuros_distintivos || [] : []);
  const distintivo = distintivos.size ? r.rasgos.find(x => x.nombre === "Conjuros distintivos" && x.usos) : null;
  const cuerpo = () => `${cl ? `
      ${lista("Trucos", cl.trucos)}
      ${lista("Siempre preparados", cl.siempre, { lanzar: true, ritual: true })}
      ${lista("Conjuros preparados", cl.preparados.filter(id => !cl.siempre.includes(id)), { lanzar: true, ritual: true })}
      ${(cl.grupos || []).map(g => seccion(`<h3>${esc(g.titulo)}</h3>${g.nota ? `<p class="nota">${esc(g.nota)}</p>` : ""}`,
        g.conjuros.map(id => fila(id, { lanzar: !g.sinEspacios, gratis: g.gratis ? `gratis:${g.id}:${id}` : null })).join(""))).join("")}
      ${cl.libro.length ? lista("Libro de conjuros", cl.libro.filter(id => !preparados.has(id)), { ritual: true }) : ""}` : ""}
    ${r.magia.otros.map(o => `
      <h3>${esc(o.fuente)}</h3>
      <p class="nota">CD ${o.cd} · ataque ${conSigno(o.ataque)} · ${esc(o.nota)}</p>
      ${lista("Trucos", o.trucos)}
      ${o.conjuros.length ? seccion(`<h3>Conjuros</h3>`, o.conjuros.map(id => fila(id, { lanzar: true, gratis: `gratis:${o.fuente}:${id}` })).join("")) : ""}`).join("")}`;
  const listas = cuerpo();
  // pills by level (+ ritual / concentration) and a search box once the list grows
  const ids = [...todos];
  const cuenta = (pred) => ids.filter(id => pred(srd.conjuros[id])).length;
  const niveles = [...new Set(ids.map(id => srd.conjuros[id].nivel))].sort((a, b) => a - b);
  const filtros = ids.length >= 6 ? htmlFiltros("conj", [["", "Todos", ids.length], ...niveles.map(n => [`n${n}`, n === 0 ? "Trucos" : `Nv ${n}`, cuenta(c => c.nivel === n)]),
    ...(cuenta(c => c.ritual) ? [["ritual", "Rituales", cuenta(c => c.ritual)]] : []), ...(cuenta(c => c.concentracion) ? [["concentracion", "Concentración", cuenta(c => c.concentracion)]] : [])],
    { buscar: ids.length > 12 ? "Buscar conjuro…" : "", etiqueta: "Nivel de conjuro", escuelas: escuelasDe(ids.map(id => srd.conjuros[id])) }) : "";
  return `${cl ? `
      <div class="hoja-resumen">
        ${dato("CD de salvación", cl.cd)}
        ${dato("Ataque de conjuro", conSigno(cl.ataque))}
      </div>
      ${conEspacios ? `<div class="espacios-centro" aria-label="Espacios de conjuro">${cl.espacios.map((n, i) => n ? `<div class="grupo-espacios">
          <div class="pentagramas">${pentagramas(n, usados[i] || 0, modo === "dm" && jugable, `espacio:${i}`)}</div>
          <small>${cl.pacto ? "Pacto · " : ""}Nivel ${i + 1} · ${espaciosLibres(cl.espacios, usados)[i]} libre${espaciosLibres(cl.espacios, usados)[i] === 1 ? "" : "s"}</small></div>` : "").join("")}
        </div>
        <p class="nota centro">${cl.pacto ? "Magia de pacto: siempre lanzas al nivel de tus espacios; vuelven con un descanso corto." : "Los espacios se gastan al lanzar. Los trucos no gastan espacios."}${modo === "dm" && jugable ? " Como DM puedes tocar un espacio para corregirlo." : ""}</p>` : ""}
      ${jugable ? htmlRecursosEspacios(hoja, r, cl, usados, usos) : ""}
      ${jugable && fuente ? htmlFuenteMagia(cl, r, fuente, usos[claveRasgo(fuente)] || 0, usados, est) : ""}` : ""}
    ${filtros}
    ${listas}`;
}

// Under the slots: slot recovery (Arcane Recovery, Natural Recovery, Magical Cunning) and slots traded for other resources
// (bard's Font of Inspiration, druid's Wild Resurgence and Archdruid). Wired in activarJuego.
export const claveRecuperacion = (def, rasgo) => def.propia ? `recuperacion:${def.rasgo}` : claveRasgo(rasgo);
function htmlRecursosEspacios(hoja, r, cl, usados, usos) {
  const partes = [];
  for (const def of RECUPERACIONES.filter(d => d.clase === hoja.identidad.clase)) {
    const rasgo = r.rasgos.find(x => x.nombre === def.rasgo);
    if (!rasgo) continue;
    const usada = (usos[claveRecuperacion(def, rasgo)] || 0) >= 1;
    let gastados = 0, detalle = "";
    if (def.tipo === "pacto") {
      const i = cl.espacios.findIndex(n => n);
      gastados = usados[i] || 0;
      const n = recuperaPacto(cl.espacios[i] || 0, gastados, r.nivel);
      detalle = n ? `recupera ${n} espacio${n === 1 ? "" : "s"} de pacto` : "";
    } else {
      gastados = usados.reduce((t, u, i) => t + (i < def.maxNivel ? u || 0 : 0), 0);
      detalle = `hasta ${Math.ceil(r.nivel / 2)} niveles de espacios gastados`;
    }
    partes.push(`<div class="recurso-espacios">
      <button class="btn" data-recuperar-espacios="${esc(def.rasgo)}" ${!usada && gastados ? "" : "disabled"}>${esc(def.rasgo)}</button>
      <small>${usada ? "Ya la usaste: vuelve con un descanso largo." : gastados ? `${esc(def.cuando.charAt(0).toUpperCase() + def.cuando.slice(1))}: ${detalle}. Una vez por descanso largo.` : "No tienes espacios gastados que recuperar."}</small>
    </div>`);
  }
  const libresNv = espaciosLibres(cl.espacios, usados).map((n, i) => n ? i + 1 : 0).filter(Boolean);
  const selEspacio = (id) => `<select data-espacio-de="${id}" aria-label="Espacio a gastar">${libresNv.map(n => `<option value="${n}">Nivel ${n}</option>`).join("")}</select>`;
  const rasgo = (nombre) => r.rasgos.find(x => x.nombre === nombre);
  const gastadosDe = (x) => x ? usos[claveRasgo(x)] || 0 : 0;
  // Bard 5: a slot → one Bardic Inspiration
  const insp = rasgo("Inspiración de bardo");
  if (rasgo("Fuente de inspiración") && insp) partes.push(`<div class="recurso-espacios">
      <span class="fila-recurso">${libresNv.length ? selEspacio("inspiracion") : ""}<button class="btn btn-chico" data-espacio-a="inspiracion" ${libresNv.length && gastadosDe(insp) ? "" : "disabled"}>Gastar espacio: +1 Inspiración de bardo</button></span>
      <small>Fuente de inspiración. ${gastadosDe(insp) ? "" : "Tienes todos tus usos de Inspiración. "}</small></div>`);
  // Druid 5: a slot → one Wild Shape (when none are left); once per long rest a Wild Shape → a level 1 slot
  const forma = rasgo("Forma salvaje");
  if (rasgo("Resurgimiento salvaje") && forma) {
    const sinFormas = gastadosDe(forma) >= forma.usos;
    const usado1 = (usos["resurgimiento:espacio"] || 0) >= 1;
    partes.push(`<div class="recurso-espacios">
      <span class="fila-recurso">${libresNv.length ? selEspacio("forma") : ""}<button class="btn btn-chico" data-espacio-a="forma" ${libresNv.length && gastadosDe(forma) ? "" : "disabled"}>Gastar espacio: +1 Forma salvaje</button></span>
      <span class="fila-recurso"><button class="btn btn-chico" data-forma-a-espacio="1" ${!usado1 && gastadosDe(forma) < forma.usos ? "" : "disabled"}>Gastar Forma salvaje: +1 espacio de nivel 1</button></span>
      <small>Resurgimiento salvaje. ${sinFormas ? "" : "Lo de gastar un espacio es para cuando no te quedan usos de Forma salvaje. "}${usado1 ? "El espacio de nivel 1 ya lo tomaste: vuelve con un descanso largo." : "El espacio de nivel 1: una vez por descanso largo."}</small></div>`);
  }
  // Druid 20: Nature Magician — Wild Shape uses → one slot (2 levels per use), once per long rest
  if (rasgo("Archidruida") && forma) {
    const quedan = forma.usos - gastadosDe(forma);
    const usado = (usos["archidruida:espacio"] || 0) >= 1;
    const niveles = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter(n => usosParaEspacio(n) <= quedan && (cl.espacios[n - 1] || 0) > 0);
    partes.push(`<div class="recurso-espacios">
      <span class="fila-recurso"><select data-archidruida aria-label="Espacio a ganar">${niveles.map(n => `<option value="${n}">Nivel ${n} (${usosParaEspacio(n)} uso${usosParaEspacio(n) === 1 ? "" : "s"})</option>`).join("")}</select>
      <button class="btn btn-chico" data-archidruida-btn ${!usado && niveles.length ? "" : "disabled"}>Mago de la naturaleza</button></span>
      <small>Convierte usos de Forma salvaje en un espacio (2 niveles por uso). ${usado ? "Ya lo usaste: vuelve con un descanso largo." : "Una vez por descanso largo."}</small></div>`);
  }
  return partes.length ? `<div class="recursos-espacios">${partes.join("")}<div id="panel-recuperacion" class="tarjeta" hidden></div></div>` : "";
}

// Sorcerer's Font of Magic: a slot becomes as many sorcery points as its level; points become a slot (2/3/5/6/7 points
// for levels 1–5, from sorcerer level 2/3/5/7/9) that lasts until the next long rest (estado.espaciosExtra).
export const FUENTE_COSTE = { 1: [2, 2], 2: [3, 3], 3: [5, 5], 4: [6, 7], 5: [7, 9] }; // level: [points, min sorcerer level]
function htmlFuenteMagia(cl, r, rasgo, gastadosPuntos, usados, est) {
  const puntos = rasgo.usos - gastadosPuntos;
  const libres = espaciosLibres(cl.espacios, usados);
  const conEspacio = libres.map((n, i) => n > 0 ? i + 1 : 0).filter(Boolean);
  const creables = Object.entries(FUENTE_COSTE).filter(([, [, min]]) => r.nivel >= min).map(([nv, [coste]]) => ({ nv: Number(nv), coste }));
  const extra = (est.espaciosExtra || []).map((n, i) => n ? `${n} de nivel ${i + 1}` : "").filter(Boolean);
  return `<section class="fuente-magia">
    <h3>Fuente de magia <small>${puntos} / ${rasgo.usos} puntos de hechicería</small></h3>
    <div class="fuente-fila">
      <select id="fm-espacio" aria-label="Espacio a convertir">${conEspacio.map(n => `<option value="${n}">Espacio de nivel ${n} → ${n} punto${n === 1 ? "" : "s"}</option>`).join("") || `<option value="">No tienes espacios libres</option>`}</select>
      <button class="btn btn-chico" data-fuente="puntos" ${conEspacio.length && gastadosPuntos ? "" : "disabled"}>Convertir en puntos</button>
    </div>
    <div class="fuente-fila">
      <select id="fm-crear" aria-label="Espacio a crear">${creables.map(c => `<option value="${c.nv}" ${c.coste > puntos ? "disabled" : ""}>${c.coste} puntos → espacio de nivel ${c.nv}</option>`).join("")}</select>
      <button class="btn btn-chico" data-fuente="espacio" ${creables.some(c => c.coste <= puntos) ? "" : "disabled"}>Crear espacio</button>
    </div>
    <p class="nota">${gastadosPuntos ? "" : "Tienes todos tus puntos: no puedes ganar más con un espacio. "}Los espacios creados desaparecen con el siguiente descanso largo.${extra.length ? ` Creados ahora: ${extra.join(", ")}.` : ""}</p>
  </section>`;
}

export { tarjetaConjuro };

// ---------- In-play helpers ----------

const PENTAGRAMA = `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 4.5 L29.11 32.5 L5.26 15.2 L34.74 15.2 L10.89 32.5 Z"/></svg>`;

export const claveRasgo = (x) => `${x.fuente}:${x.nombre}`;

function textoRecarga(r) {
  return { largo: "Se recupera con un descanso largo.", corto: "Se recupera con un descanso corto o largo.",
    corto1_largo: "Recuperas 1 con un descanso corto y todos con uno largo." }[r] || "";
}

// Resource icons, drawn with the same stroke as the pentagram. Each class's resource has its own icon and colour
// (colours live in css/estilos.css as .icono-<name>); generic uses, spell slots and inspiration keep the pentagram.
const ICONOS = {
  llama: `<path d="M20 4 C26 12 31 17 31 25 A11 11 0 0 1 9 25 C9 19 13 16 15 11 C17 15 18 17 20 19 C21.5 14 21.5 9 20 4 Z"/>`,
  luz: `<path d="M20 13 A7 7 0 1 0 20.01 13 Z M20 3 V8 M20 32 V37 M3 20 H8 M32 20 H37 M8 8 L11.5 11.5 M28.5 28.5 L32 32 M32 8 L28.5 11.5 M11.5 28.5 L8 32"/>`,
  nota: `<path d="M11.5 30 A4.5 4 0 1 0 20.5 30 A4.5 4 0 1 0 11.5 30 Z M20.5 30 V7 L31 10 V15 L20.5 12"/>`,
  espiral: `<path d="M20 18 A2 2 0 1 1 18 20 A5 5 0 0 1 23 15 A8 8 0 0 1 31 23 A11 11 0 0 1 20 34 A14 14 0 0 1 6 20 A14 14 0 0 1 20 6"/>`,
  chispa: `<path d="M20 4 L23.5 16.5 L36 20 L23.5 23.5 L20 36 L16.5 23.5 L4 20 L16.5 16.5 Z"/>`,
  hoja: `<path d="M8 32 C8 16 18 7 33 7 C33 22 24 32 8 32 Z M8 32 L24 16"/>`,
  mano: `<path d="M13 34 V19 A2 2 0 0 1 17 19 V10 A2 2 0 0 1 21 10 V18 V8 A2 2 0 0 1 25 8 V18 V11 A2 2 0 0 1 29 11 V25 A9 9 0 0 1 20 34 Z"/>`,
  corazon: `<path d="M20 33 L7 20 A7 7 0 0 1 20 11 A7 7 0 0 1 33 20 Z"/>`,
  rayo: `<path d="M23 3 L9 22 H19 L16 37 L31 17 H21 Z"/>`,
  diana: `<path d="M20 6 A14 14 0 1 0 20.01 6 Z M20 12 A8 8 0 1 0 20.01 12 Z M20 18 A2 2 0 1 0 20.01 18 Z"/>`,
  libro: `<path d="M20 10 C16 7 10 7 5 8 V31 C10 30 16 30 20 33 C24 30 30 30 35 31 V8 C30 7 24 7 20 10 Z M20 10 V33"/>`
};
const svgIcono = (icono) => ICONOS[icono] ? `<svg viewBox="0 0 40 40" aria-hidden="true">${ICONOS[icono]}</svg>` : PENTAGRAMA;

// Up to 8 uses are drawn one icon each; bigger pools (focus or sorcery points) become a counter with − and +.
// `soloGastar` (campaign players with item charges): a spent one can't be brought back by hand (rests or the DM do it).
function pentagramas(total, gastados, jugable, clave, icono = null, { soloGastar = false } = {}) {
  const clases = `pentagrama${icono && ICONOS[icono] ? ` recurso icono-${icono}` : ""}`;
  if (total > 8) {
    const quedan = total - gastados;
    return `<span class="contador-recurso">
      ${jugable ? `<button class="btn-mini" data-gastar="${esc(clave)}" data-disponible="true" aria-label="Gastar uno" ${quedan ? "" : "disabled"}>−</button>` : ""}
      <span class="${clases} ${quedan ? "disponible" : ""}" role="img" aria-hidden="true">${svgIcono(icono)}</span>
      <span class="cuenta">${quedan} / ${total}</span>
      ${jugable && !soloGastar ? `<button class="btn-mini" data-gastar="${esc(clave)}" data-disponible="false" aria-label="Recuperar uno" ${gastados ? "" : "disabled"}>+</button>` : ""}
    </span>`;
  }
  return Array.from({ length: total }, (_, i) => {
    const disponible = i < total - gastados;
    const etiqueta = `${disponible ? "Disponible" : "Gastado"} (${i + 1} de ${total})`;
    return jugable && !(soloGastar && !disponible)
      ? `<button class="${clases} ${disponible ? "disponible" : ""}" data-gastar="${esc(clave)}" data-disponible="${disponible}" aria-label="${etiqueta}">${svgIcono(icono)}</button>`
      : `<span class="${clases} ${disponible ? "disponible" : ""}" role="img" aria-label="${etiqueta}">${svgIcono(icono)}</span>`;
  }).join("");
}

// "1d6+1", "2d8+4", "1" → a random total.
export function tirarDados(expr, azar = Math.random) {
  const m = /^(\d+)d(\d+)(?:\+(\d+))?$/.exec(String(expr));
  if (!m) return Number(expr) || 0;
  let t = Number(m[3] || 0);
  for (let i = 0; i < Number(m[1]); i++) t += 1 + Math.floor(azar() * Number(m[2]));
  return t;
}
// Highest result of "1d6+1" (to cap what a player types after rolling at the table).
export function maximoDados(expr) {
  const m = /^(\d+)d(\d+)(?:\+(\d+))?$/.exec(String(expr));
  return m ? Number(m[1]) * Number(m[2]) + Number(m[3] || 0) : Number(expr) || 0;
}

// Personal notebook (Historia tab): titled notes, newest first; a click opens one. Older sheets' single `notas` text shows
// as the first note until the notebook is saved.
export function cuadernoDe(hoja) {
  const lista = Array.isArray(hoja.historia?.cuaderno) ? hoja.historia.cuaderno : [];
  const viejas = String(hoja.historia?.notas || "").trim();
  return viejas && !lista.some(n => n.id === "notas") ? [...lista, { id: "notas", titulo: "Notas", texto: viejas }] : lista;
}
function htmlCuaderno(hoja, { jugable, modo }) {
  const notas = cuadernoDe(hoja);
  if (!jugable && !notas.length) return "";
  const fecha = (en) => en ? new Date(en).toLocaleDateString("es-MX", { day: "numeric", month: "short" }) : "";
  return `<section class="bloque bloque-notas cuaderno"><h3>Cuaderno</h3>
    ${notas.length ? `<ul class="lista-notas">${notas.map(n => `<li><details class="nota-cuaderno">
      <summary><span>${esc(n.titulo)}</span><small>${esc(fecha(n.en))}</small></summary>
      <p>${esc(n.texto || "").replaceAll("\n", "<br>") || `<span class="nota">Sin texto.</span>`}</p>
      ${jugable ? `<div class="acciones"><button type="button" class="btn btn-chico" data-editar-nota="${esc(n.id)}">Editar</button>
        <button type="button" class="btn btn-chico btn-peligro" data-borrar-nota="${esc(n.id)}">Borrar</button></div>` : ""}
    </details></li>`).join("")}</ul>` : `<p class="nota">Aún no tienes notas.</p>`}
    ${jugable ? `<details class="nueva-nota"><summary class="btn btn-chico">+ Nueva nota</summary>
      <form id="form-nota" class="formulario">
        <label>Título <input name="titulo" maxlength="80" required placeholder="La deuda con el herrero"></label>
        <label>Texto <textarea name="texto" rows="5" maxlength="5000" placeholder="Pistas, nombres, deudas, lo que no quieres olvidar…"></textarea></label>
        <button class="btn btn-chico" type="submit">Guardar nota</button>
        ${modo === "personal" ? "" : `<small class="nota">Las ven tu grupo y el DM.</small>`}
      </form></details>` : ""}
  </section>`;
}

// Charges of an item (SRD magic items, Healer's Kit): { max, recarga, recupera?, agota? } or null.
export const cargasDe = (srd, o) => srd.objetos[o.id]?.cargas || null;
function textoCargas(c) {
  if (c.recupera) return `Recupera ${c.recupera === "todas" ? "todas" : c.recupera} al amanecer (con el descanso largo).`;
  return c.agota ? "No se recuperan: se agota con la última." : "No se recuperan.";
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
    est.espaciosExtra = []; // Font of Magic slots vanish
    est.usos = {};
    if (hoja.identidad.especie === "humano") est.inspiracion = true;
    // item charges regained "at dawn" (counted as the long rest): all of them, or the item's dice — typed after rolling at
    // the table or rolled by the app ("Tirar por mí") on the item; `recargaPendiente` allows it once
    for (const [id, gastadas] of Object.entries(est.cargas || {})) {
      const c = srd.objetos[id]?.cargas;
      if (!gastadas || !c?.recupera) continue;
      if (c.recupera === "todas") delete est.cargas[id];
      else est.recargaPendiente = { ...(est.recargaPendiente || {}), [id]: true };
    }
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

// Wires up the in-play controls. `aplicar(fn, mensaje, motivo)` runs fn on the sheet, then saves and re-renders
// (`motivo` goes to the campaign history). `alSubirOro(n, motivo)`: a campaign player added gold.
export function activarJuego(raiz, srd, hoja, aplicar, { modo = "personal", alSubirOro = null, alVender = null, avisar = () => {}, reglas = { carga: "srd" }, alQuitarPropio = null, alPrivados = null, extrasObjetos = () => [], alUsarObjetos = null } = {}) {
  const restringido = modo === "jugador";
  const r = calcular(srd, hoja, reglas);
  const cantidad = () => Math.max(1, Number(raiz.querySelector("#cantidad-pg")?.value) || 1);
  const conEstado = (fn, mensaje, motivo = "") => aplicar((h) => { h.estado = h.estado || {}; fn(h.estado); }, mensaje, motivo);

  raiz.querySelectorAll(".ajuste-pg").forEach(b => {
    b.onclick = () => {
      const n = cantidad();
      const dano = b.dataset.pg === "-1";
      const k = hoja.estado?.concentracion;
      conEstado(e => {
        let pg = e.pg ?? r.pgMax;
        if (dano) {
          const temp = e.pgTemp || 0;
          const deTemp = Math.min(temp, n);
          e.pgTemp = temp - deTemp;
          pg = Math.max(0, pg - (n - deTemp));
          // concentration: lost at 0 HP; otherwise a reminder of the Constitution save
          if (e.concentracion) {
            if (pg === 0) e.concentracion = null;
            else e.concentracion = { ...e.concentracion, salvacion: Math.max(e.concentracion.salvacion || 0, cdConcentracion(n)) };
          }
        } else {
          pg = Math.min(r.pgMax, pg + n);
        }
        e.pg = pg;
      }, dano && k && (hoja.estado.pg ?? r.pgMax) - n <= 0 ? `Cayó a 0 PG y perdió la concentración en ${k.nombre}` : "");
    };
  });

  // ---------- Spells ----------
  const cl = r.magia.clase;
  const conjuro = (id) => srd.conjuros[id];
  // Casts `c`: spends a slot of `nivel` (0 = none: cantrip, ritual or free cast), sets concentration and offers "Deshacer".
  const lanzar = (c, nivel, { ritual = false, gratis = null, usoRasgo = null } = {}) => {
    const consume = componenteConsumido(c);
    if (consume && !confirm(`${c.nombre} consume: ${consume}. ¿Lo tienes y lo gastas?`)) return;
    const previa = hoja.estado?.concentracion || null;
    if (c.concentracion && previa && !confirm(`Te concentras en ${previa.nombre}. Si lanzas ${c.nombre}, esa concentración termina. ¿Seguir?`)) return;
    const como = ritual ? " como ritual" : gratis || usoRasgo || (!nivel && c.nivel) ? " sin gastar espacio" : nivel ? ` con un espacio de nivel ${nivel}` : "";
    conEstado(e => {
      if (nivel) { e.espaciosUsados = e.espaciosUsados || []; e.espaciosUsados[nivel - 1] = (e.espaciosUsados[nivel - 1] || 0) + 1; }
      if (gratis) { e.usos = e.usos || {}; e.usos[gratis] = 1; }
      if (usoRasgo) { e.usos = e.usos || {}; e.usos[usoRasgo] = (e.usos[usoRasgo] || 0) + 1; }
      if (c.concentracion) e.concentracion = { id: c.id, nombre: c.nombre, nivel: nivel || c.nivel, desde: Date.now() };
    }, null, `Lanzó ${c.nombre}${como}`);
    avisar(`Lanzaste ${c.nombre}${como}${ritual ? " (10 minutos más)" : ""}.`, "ok", {
      texto: "Deshacer",
      alHacer: () => conEstado(e => {
        if (nivel && e.espaciosUsados?.[nivel - 1]) e.espaciosUsados[nivel - 1]--;
        if (gratis && e.usos) e.usos[gratis] = 0;
        if (usoRasgo && e.usos?.[usoRasgo]) e.usos[usoRasgo]--;
        if (c.concentracion) e.concentracion = previa;
      }, "Lanzamiento deshecho", `Deshizo el lanzamiento de ${c.nombre}`)
    });
  };
  raiz.querySelectorAll("[data-lanzar]").forEach(b => {
    b.onclick = () => {
      const c = conjuro(b.dataset.lanzar);
      const n = nivelParaLanzar(c.nivel, cl.espacios, hoja.estado?.espaciosUsados || [], cl.pacto);
      if (!n) return;
      if (!cl.pacto && n > c.nivel && !confirm(`No te quedan espacios de nivel ${c.nivel}. Usarás uno de nivel ${n}, más alto de lo necesario. ¿Seguro?`)) return;
      lanzar(c, n);
    };
  });
  raiz.querySelectorAll("[data-potenciar]").forEach(caja => {
    const niveles = caja.dataset.niveles.split(",").map(Number);
    const c = conjuro(caja.dataset.potenciar);
    const pintar = () => {
      const i = Number(caja.dataset.i);
      caja.querySelector(".pot-nivel").textContent = `Nv ${niveles[i]}`;
      caja.querySelector(".pot-efecto").textContent = efectoPotenciado(c, niveles[i]);
      caja.querySelector('[data-pot-paso="-1"]').disabled = i === 0;
      caja.querySelector('[data-pot-paso="1"]').disabled = i === niveles.length - 1;
      caja.querySelector("[data-potenciar-lanzar]").title = tituloPotenciado(niveles[i]);
      caja.querySelector(".pot-gasto").textContent = gastoPotenciado(niveles[i]);
    };
    caja.querySelectorAll("[data-pot-paso]").forEach(b => {
      b.onclick = () => { caja.dataset.i = Math.max(0, Math.min(niveles.length - 1, Number(caja.dataset.i) + Number(b.dataset.potPaso))); pintar(); };
    });
    caja.querySelector("[data-potenciar-lanzar]").onclick = () => lanzar(c, niveles[Number(caja.dataset.i)]);
  });
  raiz.querySelectorAll("[data-ritual]").forEach(b => { b.onclick = () => lanzar(conjuro(b.dataset.ritual), 0, { ritual: true }); });
  raiz.querySelectorAll("[data-gratis]").forEach(b => { b.onclick = () => lanzar(conjuro(b.dataset.conjuro), 0, { gratis: b.dataset.gratis }); });

  // Concentration
  raiz.querySelector("#romper-concentracion")?.addEventListener("click", () => {
    const k = hoja.estado.concentracion;
    conEstado(e => { e.concentracion = null; }, "Concentración terminada", `Rompió la concentración en ${k.nombre}`);
  });
  raiz.querySelector("#mantener-concentracion")?.addEventListener("click", () =>
    conEstado(e => { delete e.concentracion.salvacion; }, "Mantienes la concentración", `Superó la salvación de concentración (${hoja.estado.concentracion.nombre})`));
  raiz.querySelector("#perder-concentracion")?.addEventListener("click", () => {
    const k = hoja.estado.concentracion;
    conEstado(e => { e.concentracion = null; }, "Perdiste la concentración", `Falló la salvación y perdió la concentración en ${k.nombre}`);
  });

  // Slot recovery: Arcane Recovery (wizard), Natural Recovery (Land druid) — spent slots adding up to half the level,
  // none of level 6+ — and Magical Cunning (warlock) — pact slots, half the maximum (all at level 20).
  raiz.querySelectorAll("[data-recuperar-espacios]").forEach(b => {
    b.onclick = () => {
      const def = RECUPERACIONES.find(d => d.rasgo === b.dataset.recuperarEspacios);
      const rasgo = r.rasgos.find(x => x.nombre === def.rasgo);
      const clave = claveRecuperacion(def, rasgo);
      const usados = hoja.estado?.espaciosUsados || [];
      if (def.tipo === "pacto") {
        const i = cl.espacios.findIndex(n => n);
        const n = recuperaPacto(cl.espacios[i], usados[i] || 0, r.nivel);
        if (!n) return;
        conEstado(e => {
          e.espaciosUsados[i] = Math.max(0, (e.espaciosUsados[i] || 0) - n);
          e.usos = e.usos || {};
          e.usos[clave] = 1;
        }, `Recuperaste ${n} espacio${n === 1 ? "" : "s"} de pacto`, `${def.rasgo}: ${n} espacio${n === 1 ? "" : "s"} de pacto`);
        return;
      }
      const panel = raiz.querySelector("#panel-recuperacion");
      if (!panel.hidden && panel.dataset.de === def.rasgo) { panel.hidden = true; return; }
      const tope = Math.ceil(r.nivel / 2);
      const casillas = [];
      usados.forEach((u, i) => { for (let k = 0; k < (i < def.maxNivel ? u : 0); k++) casillas.push(i + 1); });
      panel.hidden = false;
      panel.dataset.de = def.rasgo;
      panel.innerHTML = `<form class="formulario">
        <p><strong>${esc(def.rasgo)}</strong> (${esc(def.cuando)}): elige espacios gastados para recuperar (suma de niveles hasta <strong>${tope}</strong>, ninguno de nivel ${def.maxNivel + 1} o más).</p>
        <div class="casillas">${casillas.map((nv, j) => `<label class="opcion"><input type="checkbox" name="nv" value="${nv}" data-j="${j}"> Nivel ${nv}</label>`).join("")}</div>
        <p class="nota" id="suma-recuperacion">Suma: 0 / ${tope}</p>
        <button class="btn btn-primario" type="submit">Recuperar</button>
      </form>`;
      const form = panel.querySelector("form");
      const suma = () => [...form.querySelectorAll("input:checked")].reduce((t, x) => t + Number(x.value), 0);
      const limitar = () => {
        const t = suma();
        panel.querySelector("#suma-recuperacion").textContent = `Suma: ${t} / ${tope}`;
        form.querySelectorAll("input:not(:checked)").forEach(x => { x.disabled = t + Number(x.value) > tope; });
      };
      form.addEventListener("change", limitar);
      limitar();
      form.onsubmit = (ev) => {
        ev.preventDefault();
        const elegidos = [...form.querySelectorAll("input:checked")].map(x => Number(x.value));
        if (!elegidos.length) return;
        conEstado(e => {
          for (const nv of elegidos) e.espaciosUsados[nv - 1] = Math.max(0, (e.espaciosUsados[nv - 1] || 0) - 1);
          e.usos = e.usos || {};
          e.usos[clave] = 1;
        }, "Espacios recuperados", `${def.rasgo}: ${elegidos.map(n => `nivel ${n}`).join(", ")}`);
      };
    };
  });
  // A slot traded for one use of another feature (bard's Font of Inspiration, druid's Wild Resurgence).
  const rasgoDe = (nombre) => r.rasgos.find(x => x.nombre === nombre);
  const DESTINO = { inspiracion: "Inspiración de bardo", forma: "Forma salvaje" };
  raiz.querySelectorAll("[data-espacio-a]").forEach(b => {
    b.onclick = () => {
      const destino = rasgoDe(DESTINO[b.dataset.espacioA]);
      const nv = Number(raiz.querySelector(`[data-espacio-de="${b.dataset.espacioA}"]`)?.value);
      if (!destino || !nv) return;
      const k = claveRasgo(destino);
      conEstado(e => {
        e.espaciosUsados = e.espaciosUsados || [];
        e.espaciosUsados[nv - 1] = (e.espaciosUsados[nv - 1] || 0) + 1;
        e.usos = e.usos || {};
        e.usos[k] = Math.max(0, (e.usos[k] || 0) - 1);
      }, `+1 ${destino.nombre}`, `Gastó un espacio de nivel ${nv}: +1 ${destino.nombre}`);
    };
  });
  // gaining a slot: a spent one comes back, or an extra one until the next long rest
  const ganarEspacio = (e, nv) => {
    e.espaciosUsados = e.espaciosUsados || [];
    if ((e.espaciosUsados[nv - 1] || 0) > 0) e.espaciosUsados[nv - 1]--;
    else { e.espaciosExtra = e.espaciosExtra || []; e.espaciosExtra[nv - 1] = (e.espaciosExtra[nv - 1] || 0) + 1; }
  };
  raiz.querySelector("[data-forma-a-espacio]")?.addEventListener("click", () => {
    const k = claveRasgo(rasgoDe("Forma salvaje"));
    conEstado(e => {
      e.usos = e.usos || {};
      e.usos[k] = (e.usos[k] || 0) + 1;
      e.usos["resurgimiento:espacio"] = 1;
      ganarEspacio(e, 1);
    }, "+1 espacio de nivel 1", "Resurgimiento salvaje: un uso de Forma salvaje → espacio de nivel 1");
  });
  raiz.querySelector("[data-archidruida-btn]")?.addEventListener("click", () => {
    const nv = Number(raiz.querySelector("[data-archidruida]")?.value);
    if (!nv) return;
    const k = claveRasgo(rasgoDe("Forma salvaje"));
    const coste = usosParaEspacio(nv);
    conEstado(e => {
      e.usos = e.usos || {};
      e.usos[k] = (e.usos[k] || 0) + coste;
      e.usos["archidruida:espacio"] = 1;
      ganarEspacio(e, nv);
    }, `+1 espacio de nivel ${nv}`, `Mago de la naturaleza: ${coste} usos de Forma salvaje → espacio de nivel ${nv}`);
  });
  // Wizard 18 / 20: Spell Mastery (no slot, any time) and Signature Spells (no slot, 2 per short rest)
  raiz.querySelectorAll("[data-sin-espacio]").forEach(b => { b.onclick = () => lanzar(conjuro(b.dataset.sinEspacio), 0, {}); });
  raiz.querySelectorAll("[data-distintivo]").forEach(b => {
    b.onclick = () => {
      const rasgo = rasgoDe("Conjuros distintivos");
      lanzar(conjuro(b.dataset.distintivo), 0, { gratis: null, usoRasgo: claveRasgo(rasgo) });
    };
  });
  raiz.querySelector("#reacomodar")?.addEventListener("click", () => {
    const fuera = reacomodar(srd, structuredClone(hoja)).map(o => nombreDeObjeto(srd, o));
    aplicar(h => { reacomodar(srd, h); }, fuera.length ? `A la mochila: ${fuera.join(", ")}` : "Equipo reacomodado", "Reacomodó el equipo");
  });
  // Font of Magic (sorcerer)
  const fuente = r.rasgos.find(x => x.nombre === "Fuente de magia" && x.usos);
  raiz.querySelectorAll("[data-fuente]").forEach(b => {
    b.onclick = () => {
      const k = claveRasgo(fuente);
      if (b.dataset.fuente === "puntos") {
        const nv = Number(raiz.querySelector("#fm-espacio").value);
        if (!nv) return;
        const gastados = hoja.estado?.usos?.[k] || 0;
        if (nv > gastados && !confirm(`Solo puedes recuperar ${gastados} punto${gastados === 1 ? "" : "s"}: el resto se pierde. ¿Seguir?`)) return;
        conEstado(e => {
          e.espaciosUsados = e.espaciosUsados || [];
          e.espaciosUsados[nv - 1] = (e.espaciosUsados[nv - 1] || 0) + 1;
          e.usos = e.usos || {};
          e.usos[k] = Math.max(0, (e.usos[k] || 0) - nv);
        }, `Espacio de nivel ${nv} convertido en puntos de hechicería`, `Fuente de magia: espacio de nivel ${nv} → ${Math.min(nv, gastados)} puntos`);
      } else {
        const nv = Number(raiz.querySelector("#fm-crear").value);
        const [coste] = FUENTE_COSTE[nv] || [];
        if (!coste || fuente.usos - (hoja.estado?.usos?.[k] || 0) < coste) return;
        conEstado(e => {
          e.usos = e.usos || {};
          e.usos[k] = (e.usos[k] || 0) + coste;
          e.espaciosExtra = e.espaciosExtra || [];
          e.espaciosExtra[nv - 1] = (e.espaciosExtra[nv - 1] || 0) + 1;
        }, `Creaste un espacio de nivel ${nv}`, `Fuente de magia: ${coste} puntos → espacio de nivel ${nv}`);
      }
    };
  });
  raiz.querySelector("#pg-temp")?.addEventListener("click", () => conEstado(e => {
    e.pgTemp = Math.max(e.pgTemp || 0, cantidad()); // temporary HP don't stack: keep the higher
  }));
  // dawn recharge typed after rolling at the table (once per long rest, then the flag goes)
  const recargar = (id, n, como) => aplicar(h => {
    const gastadas = h.estado.cargas?.[id] || 0;
    if (gastadas - n > 0) h.estado.cargas[id] = gastadas - n; else if (h.estado.cargas) delete h.estado.cargas[id];
    if (h.estado.recargaPendiente) delete h.estado.recargaPendiente[id];
  }, `Recargado: +${n}`, `Recarga al amanecer (${como} ${n})`);
  raiz.querySelectorAll("[data-recargar-auto]").forEach(b => {
    b.onclick = () => { const id = b.dataset.recargarAuto; recargar(id, tirarDados(srd.objetos[id]?.cargas?.recupera), "tirada de la app"); };
  });
  raiz.querySelectorAll("[data-recargar]").forEach(b => {
    b.onclick = () => {
      const id = b.dataset.recargar, c = srd.objetos[id]?.cargas;
      const n = Math.floor(Number(raiz.querySelector(`[data-recarga-valor="${CSS.escape(id)}"]`)?.value));
      if (!Number.isFinite(n) || n < 0 || n > maximoDados(c?.recupera)) return avisar(`Escribe lo que sacaste (0 a ${maximoDados(c?.recupera)}).`);
      recargar(id, n, "tirada");
    };
  });
  raiz.querySelectorAll("[data-gastar]").forEach(b => {
    b.onclick = (ev) => {
      ev.preventDefault();
      const [tipo, ...resto] = b.dataset.gastar.split(":");
      const delta = b.dataset.disponible === "true" ? 1 : -1;
      if (tipo === "carga") { // an item's charges (spent per item id; "agota" items are used up with the last one)
        const id = resto.join(":");
        const c = srd.objetos[id]?.cargas;
        const o = hoja.inventario.objetos.find(x => x.id === id);
        if (!c || !o) return;
        if (delta < 0 && modo === "jugador") return; // players don't bring charges back by hand
        const gastadas = Math.max(0, Math.min(c.max, (hoja.estado?.cargas?.[id] || 0) + delta));
        const nombre = nombreDeObjeto(srd, o);
        const seAgota = delta > 0 && c.agota && gastadas >= c.max;
        aplicar(h => {
          h.estado = h.estado || {};
          h.estado.cargas = { ...(h.estado.cargas || {}) };
          if (seAgota) {
            const x = h.inventario.objetos.find(y => y.id === id);
            x.cantidad -= 1;
            if (x.cantidad <= 0) h.inventario.objetos = h.inventario.objetos.filter(y => y !== x);
            delete h.estado.cargas[id];
          } else if (gastadas) h.estado.cargas[id] = gastadas;
          else delete h.estado.cargas[id];
        }, seAgota ? `${nombre}: se agotó` : null, delta > 0 ? `${nombre}: gastó 1 ${id === "botiquin" ? "uso" : "carga"}${seAgota ? " (se agotó)" : ""}` : `${nombre}: recuperó 1`);
        return;
      }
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

  // Gold
  raiz.querySelector("#oro")?.addEventListener("change", (ev) =>
    aplicar(h => { h.inventario.oro = Math.max(0, Math.floor(Number(ev.target.value) || 0)); }));
  const formOro = raiz.querySelector("#oro-razon");
  const contador = raiz.querySelector("#oro-contador");
  let delta = 0;
  const pintarContador = () => {
    if (!contador) return;
    contador.hidden = !delta;
    contador.querySelector("#oro-delta").textContent = `${delta > 0 ? "+" : "−"}${Math.abs(delta)} PO`;
    contador.querySelector("#oro-delta").className = `oro-delta ${delta > 0 ? "sube" : "baja"}`;
    contador.querySelector("#oro-aplicar").textContent = delta > 0 ? "Sumar" : "Restar";
    if (formOro && delta <= 0) formOro.hidden = true;
  };
  raiz.querySelectorAll("[data-oro]").forEach(b => {
    b.onclick = () => {
      delta = Math.max(-(hoja.inventario.oro || 0), delta + Number(b.dataset.oro)); // never below 0 PO
      pintarContador();
    };
  });
  raiz.querySelector("#oro-limpiar")?.addEventListener("click", () => { delta = 0; pintarContador(); });
  raiz.querySelector("#oro-aplicar")?.addEventListener("click", () => {
    if (!delta) return;
    if (delta > 0 && restringido) {
      formOro.hidden = false;
      formOro.querySelector("#oro-pendiente").textContent = `Sumar ${delta} PO`;
      formOro.querySelector("select").focus();
      return;
    }
    const n = delta;
    delta = 0;
    aplicar(h => { h.inventario.oro = Math.max(0, (h.inventario.oro || 0) + n); }, null, n < 0 ? `Gastó ${-n} PO` : `Sumó ${n} PO`);
  });
  formOro?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const d = new FormData(formOro);
    const n = delta;
    const motivo = `Sumó ${n} PO · ${d.get("motivo")}${d.get("detalle").trim() ? `: ${d.get("detalle").trim()}` : ""}`;
    delta = 0;
    aplicar(h => { h.inventario.oro = (h.inventario.oro || 0) + n; }, `Sumaste ${n} PO`, motivo);
    alSubirOro?.(n, motivo);
  });
  raiz.querySelector("#oro-cancelar")?.addEventListener("click", () => { formOro.hidden = true; });

  // Inventory
  raiz.querySelectorAll("[data-usar]").forEach(b => {
    b.onclick = () => {
      const o = hoja.inventario.objetos[Number(b.dataset.usar)];
      const nombre = nombreDeObjeto(srd, o);
      aplicar(h => {
        const x = h.inventario.objetos[Number(b.dataset.usar)];
        x.cantidad = Math.max(0, x.cantidad - 1);
        if (!x.cantidad) h.inventario.objetos.splice(Number(b.dataset.usar), 1);
      }, `Usaste ${nombre}`, `Usó ${nombre}`);
    };
  });
  raiz.querySelectorAll("[data-marcar-consumible]").forEach(b => {
    b.onchange = () => aplicar(h => {
      const o = h.inventario.objetos[Number(b.dataset.marcarConsumible)];
      o.consumible = !esConsumible(srd, o);
    });
  });
  // Campaign player: selling asks the DM for an offer (the item stays until the player accepts it).
  raiz.querySelectorAll("[data-vender]").forEach(b => {
    b.onclick = () => {
      const i = Number(b.dataset.vender);
      const o = hoja.inventario.objetos[i];
      const panel = raiz.querySelector(`[data-panel-quitar="${i}"]`);
      if (!panel.hidden && panel.dataset.tipo === "vender") { panel.hidden = true; return; }
      panel.hidden = false;
      panel.dataset.tipo = "vender";
      panel.innerHTML = `<form class="formulario">
        ${o.cantidad > 1 ? `<label>¿Cuántos? <input name="cantidad" type="number" min="1" max="${o.cantidad}" value="${o.cantidad}" class="cantidad-corta"></label>` : ""}
        <input name="nota" maxlength="200" placeholder="Nota para el DM (opcional), ej. en la herrería de Bryn" aria-label="Nota">
        <div class="acciones">
          <button class="btn btn-chico btn-primario" type="submit">Pedir oferta al DM</button>
          <button class="btn btn-chico" type="button" data-cerrar>Cancelar</button>
        </div>
        <p class="nota">El DM te dirá cuánto te dan. El objeto sigue siendo tuyo hasta que aceptes.</p>
      </form>`;
      panel.querySelector("[data-cerrar]").onclick = () => { panel.hidden = true; };
      panel.querySelector("form").onsubmit = async (ev) => {
        ev.preventDefault();
        const d = new FormData(ev.target);
        const n = Math.max(1, Math.min(o.cantidad, Number(d.get("cantidad")) || 1));
        const boton = ev.target.querySelector("button[type=submit]");
        boton.disabled = true;
        try {
          await alVender({ id: o.id, nombre: nombreDeObjeto(srd, o), ...(o.descripcion ? { descripcion: o.descripcion } : {}), ...(o.def ? { def: o.def } : {}),
            ...(o.consumible !== undefined ? { consumible: o.consumible } : {}), cantidad: n }, d.get("nota").trim());
        } finally { boton.disabled = false; }
      };
    };
  });

  // Campaign player: removing asks why (it goes to the history the DM sees).
  raiz.querySelectorAll("[data-quitar-motivo]").forEach(b => {
    b.onclick = () => {
      const i = Number(b.dataset.quitarMotivo);
      const o = hoja.inventario.objetos[i];
      const panel = raiz.querySelector(`[data-panel-quitar="${i}"]`);
      if (!panel.hidden && panel.dataset.tipo === "quitar") { panel.hidden = true; return; }
      panel.hidden = false;
      panel.dataset.tipo = "quitar";
      panel.innerHTML = `<form class="formulario">
        <div class="formulario en-linea">
          <select name="motivo" aria-label="Motivo"><option>Se rompió</option><option>Se perdió</option><option>Otro</option></select>
          ${o.cantidad > 1 ? `<input name="cantidad" type="number" min="1" max="${o.cantidad}" value="1" class="cantidad-corta" aria-label="Cantidad">` : ""}
        </div>
        <input name="detalle" maxlength="120" placeholder="Detalle (opcional)" aria-label="Detalle">
        <div class="acciones">
          <button class="btn btn-chico btn-peligro" type="submit">Quitar</button>
          <button class="btn btn-chico" type="button" data-cerrar>Cancelar</button>
        </div>
        <p class="nota">¿Se lo das a alguien o lo dejas para el grupo? Usa el convoy, así le llega.</p>
      </form>`;
      panel.querySelector("[data-cerrar]").onclick = () => { panel.hidden = true; };
      panel.querySelector("form").onsubmit = (ev) => {
        ev.preventDefault();
        const d = new FormData(ev.target);
        const n = Math.max(1, Math.min(o.cantidad, Number(d.get("cantidad")) || 1));
        const nombre = nombreDeObjeto(srd, o);
        const motivo = `Quitó ${nombre}${n > 1 ? ` ×${n}` : ""} · ${d.get("motivo")}${d.get("detalle").trim() ? `: ${d.get("detalle").trim()}` : ""}`;
        aplicar(h => {
          const x = h.inventario.objetos[i];
          x.cantidad -= n;
          if (x.cantidad <= 0) h.inventario.objetos.splice(i, 1);
        }, "Objeto quitado", motivo);
        if (o.id.startsWith("propio_")) alQuitarPropio?.(o, motivo); // custom objects may matter to the story: the DM hears of it
      };
    };
  });
  raiz.querySelectorAll("[data-cantidad]").forEach(b => {
    b.onclick = () => aplicar(h => {
      const o = h.inventario.objetos[Number(b.dataset.cantidad)];
      o.cantidad = Math.max(0, o.cantidad + Number(b.dataset.delta));
    });
  });
  // Equip into the first free fitting slot (or replace what is there); unequip frees the slot.
  raiz.querySelectorAll("[data-equipar]").forEach(b => {
    b.onclick = () => {
      const i = Number(b.dataset.equipar);
      const o = hoja.inventario.objetos[i];
      if (o.equipado) return aplicar(h => desequipar(h, i));
      let quitados = [];
      aplicar(h => { quitados = equipar(srd, h, i); }, null);
      if (quitados.length) avisar(`Quitaste ${quitados.map(x => nombreDeObjeto(srd, x)).join(" y ")} para equipar ${nombreDeObjeto(srd, o)}.`);
    };
  });
  raiz.querySelectorAll("[data-contenedor]").forEach(sel => {
    sel.onchange = () => aplicar(h => {
      const o = h.inventario.objetos[Number(sel.dataset.contenedor)];
      if (sel.value) o.contenedor = sel.value; else delete o.contenedor;
    });
  });
  raiz.querySelector("#carga-ilimitada")?.addEventListener("change", (ev) => aplicar(h => {
    h.ajustes = h.ajustes || {};
    if (ev.target.checked) h.ajustes.cargaIlimitada = true; else delete h.ajustes.cargaIlimitada;
  }, null, ev.target.checked ? "Carga ilimitada activada" : "Carga ilimitada desactivada"));
  // Equipment tab
  raiz.querySelectorAll("[data-ranura-select]").forEach(sel => {
    sel.onchange = () => {
      const ranura = sel.dataset.ranuraSelect;
      const v = sel.value;
      aplicar(h => {
        if (v === "") {
          const j = h.inventario.objetos.findIndex(x => x.equipado && x.ranura === ranura) ?? -1;
          const k = j >= 0 ? j : Number(sel.dataset.actual);
          if (k >= 0 && h.inventario.objetos[k]) desequipar(h, k);
        } else equipar(srd, h, Number(v), ranura);
      });
    };
  });
  raiz.querySelectorAll("[data-dos-manos]").forEach(b => {
    b.onclick = () => aplicar(h => {
      const i = Number(b.dataset.dosManos);
      const o = h.inventario.objetos[i];
      o.dosManos = !o.dosManos;
      if (o.equipado) equipar(srd, h, i, "mano_principal");
    }, null);
  });
  raiz.querySelectorAll("[data-base]").forEach(sel => {
    sel.onchange = () => { if (sel.value) aplicar(h => { h.inventario.objetos[Number(sel.dataset.base)].base = sel.value; }); };
  });
  raiz.querySelectorAll("[data-sintonizar]").forEach(b => {
    b.onclick = () => aplicar(h => {
      const o = h.inventario.objetos[Number(b.dataset.sintonizar)];
      o.sintonizado = !o.sintonizado;
    }, null, `${b.textContent.trim()}: ${nombreDeObjeto(srd, hoja.inventario.objetos[Number(b.dataset.sintonizar)])}`);
  });
  raiz.querySelectorAll("[data-disparar]").forEach(b => {
    b.onclick = () => aplicar(h => {
      const x = h.inventario.objetos.find(o => o.id === b.dataset.disparar);
      if (x) x.cantidad = Math.max(0, x.cantidad - 1);
    }, null, `Usó 1 ${nombreDeObjeto(srd, { id: b.dataset.disparar })}`);
  });
  raiz.querySelectorAll("[data-quitar]").forEach(b => {
    b.onclick = () => {
      if (!confirm("¿Quitar este objeto del inventario?")) return;
      aplicar(h => { h.inventario.objetos.splice(Number(b.dataset.quitar), 1); });
    };
  });
  // DM: a custom trait, from the Rasgos tab
  // notes during play (phase 4, first step): players may change their sheet's historia
  // the notebook: a list of titled notes (historia.cuaderno); the old single text (historia.notas) becomes its first note
  const guardarCuaderno = (cambiar, aviso, motivo) => aplicar(h => {
    const lista = cuadernoDe(h).map(n => ({ ...n }));
    cambiar(lista);
    const { notas, ...resto } = h.historia || {};
    h.historia = { ...resto, cuaderno: lista };
  }, aviso, motivo);
  const formNota = raiz.querySelector("#form-nota");
  if (formNota) formNota.onsubmit = (ev) => {
    ev.preventDefault();
    const f = new FormData(formNota);
    const titulo = String(f.get("titulo") || "").trim().slice(0, 80), texto = String(f.get("texto") || "").trim().slice(0, 5000);
    if (!titulo) return avisar("Ponle un título a la nota");
    const id = formNota.dataset.editando;
    guardarCuaderno(lista => {
      const n = id && lista.find(x => x.id === id);
      if (n) Object.assign(n, { titulo, texto, en: new Date().toISOString() });
      else lista.unshift({ id: Math.random().toString(36).slice(2, 9), titulo, texto, en: new Date().toISOString() });
    }, id ? "Nota guardada" : "Nota añadida", "Cuaderno");
  };
  raiz.querySelectorAll("[data-editar-nota]").forEach(b => {
    b.onclick = () => {
      const n = cuadernoDe(hoja).find(x => x.id === b.dataset.editarNota);
      if (!n || !formNota) return;
      formNota.dataset.editando = n.id;
      formNota.elements.titulo.value = n.titulo; formNota.elements.texto.value = n.texto || "";
      formNota.closest("details").open = true;
      formNota.querySelector("[type=submit]").textContent = "Guardar cambios";
      formNota.elements.titulo.focus();
    };
  });
  raiz.querySelectorAll("[data-borrar-nota]").forEach(b => {
    b.onclick = () => {
      if (!confirm("¿Borrar esta nota?")) return;
      guardarCuaderno(lista => { const i = lista.findIndex(x => x.id === b.dataset.borrarNota); if (i >= 0) lista.splice(i, 1); }, "Nota borrada", "Cuaderno");
    };
  });
  const formRasgo = raiz.querySelector("#form-rasgo");
  if (formRasgo) activarEfectosRasgo(formRasgo);
  if (formRasgo) formRasgo.onsubmit = (ev) => {
    ev.preventDefault();
    const d = new FormData(formRasgo);
    const { efectos, error } = leerEfectosRasgo(srd, formRasgo);
    if (error) return avisar(error);
    const rasgo = { nombre: d.get("nombre").trim(), texto: d.get("texto").trim(), fuente: "Rasgo del DM",
      usos: d.get("usos") ? Number(d.get("usos")) : null, recarga: d.get("recarga") || null, ...(efectos.length ? { efectos } : {}) };
    aplicar(h => { h.rasgosPropios = h.rasgosPropios || []; h.rasgosPropios.push(rasgo); }, "Rasgo añadido");
  };
  // "+ Añadir objetos": the catalog, measuring every card against this sheet; several objects and quantities at once.
  raiz.querySelector("#abrir-catalogo")?.addEventListener("click", () => {
    abrirCatalogoObjetos(srd, {
      titulo: `Añadir a ${hoja.historia?.nombre || "la hoja"}`, propio: true, propioConsumible: modo === "dm", propioDm: modo === "dm" && !!alPrivados, extras: extrasObjetos(),
      para: () => ({ clave: "hoja", hoja, reglas }),
      revisar: { boton: "Añadir a la hoja", ir: "Revisar y añadir" },
      alConfirmar: async (cesta) => {
        const nuevos = cesta.map(x => objetoDeCesta(srd, x));
        alUsarObjetos?.(nuevos);
        aplicar(h => {
          for (const o of nuevos) {
            const ya = !o.id.startsWith("propio_") && h.inventario.objetos.find(x => x.id === o.id);
            if (ya) { ya.cantidad += o.cantidad; continue; }
            const { nombre, peso, ...resto } = o;
            h.inventario.objetos.push(o.id.startsWith("propio_")
              ? { ...resto, nombre, equipado: false, ...(peso ? { peso } : {}) }
              : { id: o.id, cantidad: o.cantidad, equipado: false });
          }
        }, nuevos.length === 1 ? `${nuevos[0].nombre} añadido` : `${nuevos.length} objetos añadidos`);
        const privados = cesta.filter(x => x.el.privado).map(x => x.el);
        if (privados.length) alPrivados?.(privados);
      }
    });
  });
}

// Schools present in a spell list, for the school filter (A7): [[cat, nombre, n]].
export function escuelasDe(conjuros) {
  const n = {};
  for (const c of conjuros) { const k = claseEscuela(c.escuela); if (k) n[k] = [k, c.escuela, (n[k]?.[2] || 0) + 1]; }
  return ESCUELAS.map(e => n[`escuela-${e}`]).filter(Boolean);
}

const PESTANA_RECORDADA = new Map(); // route → last sheet tab

export function pestanaActiva(raiz) {
  return raiz.querySelector("[data-pestana].activa")?.dataset.pestana || "estadisticas";
}

// Mounts a playable sheet in `contenedor`: re-renders on every change and saves with a short delay.
// `guardar(hoja, antes)` receives the sheet and the last saved version (needed for the campaign history).
// `guardar(hoja, antes, motivo)`: `motivo` sums up the reasons given since the last save (for the campaign history).
export function montarHojaJugable(contenedor, srd, hoja, guardar, avisar = () => {}, { alElegirNivel = null, enlaceConvoy = "", modo = "personal", alSubirOro = null, alVender = null, enVenta = null, reglas = { carga: "srd" }, subidaPermitida = true, alQuitarPropio = null, alPrivados = null, xp = null, extrasObjetos = () => [], alUsarObjetos = null } = {}) {
  let motivos = [];
  const rutaHoja = location.hash.split("#")[1] || "";
  let pestana = PESTANA_RECORDADA.get(rutaHoja) || "estadisticas"; // survives full redraws of the screen (A6)
  let ultimoGasto = null; // pentagram just tapped: pulses after the redraw
  contenedor.addEventListener("click", (ev) => { const b = ev.target.closest?.("[data-gastar]"); if (b) ultimoGasto = b.dataset.gastar; }, true);
  let temporizador = null;
  let guardada = structuredClone(hoja);
  let guardando = Promise.resolve();
  let enCurso = 0; // saves scheduled or running
  let subida = null; // { n, valores } while the level-up assistant is open
  const fichasAbiertas = new Set(); // object cards whose "Para ti y más" is open, kept across redraws
  const filtrosHoja = {}; // inventory and spell filter pills / search, kept across redraws
  const dibujar = () => {
    if (subida) {
      contenedor.innerHTML = htmlSubida(srd, hoja, subida.n, subida.valores);
      activarSubida(contenedor, srd, hoja, subida.n, subida.valores, {
        cambiar: (valores) => { subida.valores = valores; const y = window.scrollY; dibujar(); window.scrollTo(0, y); },
        cerrar: () => { subida = null; dibujar(); },
        avisar,
        guardar: (nueva) => {
          const n = subida.n;
          subida = null;
          aplicar(h => { h.elecciones = nueva.elecciones; }, `Nivel ${n}: elecciones guardadas.`);
          alElegirNivel?.(n);
          window.scrollTo(0, 0);
        }
      });
      return;
    }
    // someone covering for the owner doesn't make their level-up picks
    const aviso = subidaPermitida ? htmlAvisoSubida(srd, hoja) : nivelesPendientes(srd, hoja).length ? `<p class="nota">Hay mejoras de nivel pendientes: las elige su dueño.</p>` : "";
    contenedor.innerHTML = aviso + htmlHoja(srd, hoja, { jugable: true, pestana, enlaceConvoy, modo, enVenta: alVender ? enVenta || new Set() : null, reglas, xp });
    contenedor.querySelector("[data-abrir-subida]")?.addEventListener("click", (ev) => {
      subida = { n: Number(ev.currentTarget.dataset.abrirSubida), valores: {} };
      dibujar();
      window.scrollTo(0, 0);
    });
    activarPestanas(contenedor, fichasAbiertas, filtrosHoja);
    contenedor.querySelectorAll("[data-pestana]").forEach(b => b.addEventListener("click", () => { pestana = b.dataset.pestana; PESTANA_RECORDADA.set(rutaHoja, pestana); }));
    activarJuego(contenedor, srd, hoja, aplicar, { modo, alSubirOro, alVender, avisar, reglas, alQuitarPropio, alPrivados, extrasObjetos, alUsarObjetos });
    if (ultimoGasto) {
      contenedor.querySelectorAll(`[data-gastar="${CSS.escape(ultimoGasto)}"]`).forEach(b => b.classList.add("pulso"));
      ultimoGasto = null;
    }
  };
  const aplicar = (fn, mensaje, motivo = "") => {
    fn(hoja);
    if (motivo) motivos.push(motivo);
    dibujar();
    if (mensaje) avisar(mensaje);
    if (!temporizador) enCurso++;
    clearTimeout(temporizador);
    temporizador = setTimeout(() => {
      temporizador = null;
      const copia = structuredClone(hoja);
      const motivo = motivos.join("; ");
      motivos = [];
      guardando = guardando.then(async () => {
        try {
          const res = await guardar(copia, guardada, motivo);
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
