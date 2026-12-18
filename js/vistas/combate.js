// Combat tab (phase 3b). The game is played at the table: players declare and roll there, the DM notes the result here
// (monster HP, conditions) and everyone sees it at once. DM: list of encounters, prepare (party, bestiary monsters, quick
// creatures), initiative, run (optional turn tracker, HP, conditions) and finish (XP, reward). Players: the public order.
// Updates redraw only the encounter panel, never the whole page.
import { esc, toast, conCarga, mensajeError } from "../ui.js?v=202612172250";
import { db, doc, collection, query, where } from "../firebase.js?v=202612172250";
import { escuchar } from "../vivo.js?v=202612172250";
import { cargarMonstruos } from "../srd.js?v=202612172250";
import { prepararBibliotecas, bestiarioConBiblioteca, revelarMonstruos } from "./bibliotecaCampana.js?v=202612172250";
import { porExperiencia, repartir } from "../experiencia.js?v=202612172250";
import { darExperiencia } from "./experiencia.js?v=202612172250";
import { calcular } from "../reglas.js?v=202612172250";
import { CONDICIONES, VIDA, estadoVida, ordenar, moverTurno, tirarD20, nuevoId, pxTotal, escalaIniciativa, moverEnTabla, moverEnLinea,
  iniciales, siguienteColor, encuentros, leerEncuentro, guardarEncuentro, crearEncuentro, borrarEncuentro } from "../combate.js?v=202612172250";
import { htmlFichaMonstruo, VD_NUM } from "./bestiario.js?v=202612172250";
import { abrirCatalogo } from "./catalogo.js?v=202612172250";
import { coloresDeCampana, rangoDe, RANGOS } from "../colores.js?v=202612172250";
import { svgClase } from "./iconosClase.js?v=202612172250";

const ESTADOS = { preparando: "Preparando", en_curso: "En curso", terminado: "Terminado" };
const signo = (n) => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);
const chipVida = (v) => v ? `<span class="vida vida-${v}">${VIDA[v]}</span>` : "";
// Token: players get their class icon in their accent colour (the same colour as their name in the table); monsters
// their initials (Lobo 1 → L1).
const token = (p) => p.tipo === "monstruo"
  ? `<span class="token token-monstruo rango-${esc(p.rango || "normal")}" title="${esc(p.nombre)}">${esc(p.iniciales || iniciales(p.nombre))}</span>`
  : `<span class="token token-pj color-pj-${p.color ?? 0}" title="${esc(p.nombre)}">${svgClase(p.clase)}</span>`;
const nombreColor = (p) => p.tipo === "monstruo" ? "" : `nombre-pj color-pj-${p.color ?? 0}`;
const chipsCondicion = (lista) => (lista || []).map(c => `<span class="chip-condicion">${esc(c)}</span>`).join("");

// ======================= DM =======================
export async function htmlCombateDM(cid, eid) {
  if (eid) return `<div id="combate" data-eid="${esc(eid)}"><p class="nota">Cargando el encuentro…</p></div>`;
  const lista = (await encuentros(cid)).sort((a, b) => (b.actualizado?.seconds || 0) - (a.actualizado?.seconds || 0));
  const fila = (e) => `<li><a class="fila-encuentro" href="#/dm/c/${esc(cid)}/combate/${esc(e.id)}">
      <span><strong>${esc(e.nombre)}</strong><small>${(e.orden || []).length} participantes${e.estado === "en_curso" ? ` · ronda ${e.ronda}` : ""}</small></span>
      <span class="estado-encuentro estado-${e.estado}">${ESTADOS[e.estado]}</span></a></li>`;
  return `<section class="tarjeta">
      <header class="encabezado"><h2>Combate</h2></header>
      <form id="form-encuentro" class="formulario en-linea">
        <input name="nombre" required maxlength="60" placeholder="Emboscada en el bosque" aria-label="Nombre del encuentro">
        <button class="btn btn-primario" type="submit">+ Nuevo encuentro</button>
      </form>
      ${lista.length ? `<ul class="lista-encuentros">${lista.map(fila).join("")}</ul>` : `<p class="nota">Prepara un encuentro antes de la sesión o en el momento: el grupo entra con un toque y los monstruos salen del bestiario.</p>`}
    </section>`;
}

export function activarCombateDM(vista, cid, { srd, hojas, c = null }) {
  const form = vista.querySelector("#form-encuentro");
  form?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const nombre = new FormData(form).get("nombre").trim();
    conCarga(form.querySelector("button"), async () => {
      const id = await crearEncuentro(cid, nombre);
      location.hash = `#/dm/c/${cid}/combate/${id}`;
    });
  });
  const caja = vista.querySelector("#combate");
  if (caja) montarEncuentroDM(caja, cid, caja.dataset.eid, { srd, hojas, c });
}

async function montarEncuentroDM(caja, cid, eid, { srd, hojas, c = null }) {
  let e, b;
  try {
    [e, b] = await Promise.all([leerEncuentro(cid, eid), cargarMonstruos()]);
    if (!e) throw new Error("Este encuentro ya no existe.");
    // D1b/D2: monsters of the libraries active in the campaign join the bestiary
    if (c) { await prepararBibliotecas(c).catch(err => console.warn(err)); b = bestiarioConBiblioteca(b, cid); }
  } catch (err) {
    caja.innerHTML = `<p class="error">${esc(mensajeError(err))}</p><a class="btn" href="#/dm/c/${esc(cid)}/combate">Volver</a>`;
    return;
  }
  const activas = hojas.filter(h => h.status === "activo");
  // each character's accent colour comes from its campaign sheet (the player or the DM chose it)
  const colores = coloresDeCampana(activas);
  let cambioColor = false;
  for (const p of e.participantes) if (p.sheetId && colores[p.sheetId] != null && p.color !== colores[p.sheetId]) { p.color = colores[p.sheetId]; cambioColor = true; }
  let abiertas = new Set(); // stat blocks open
  let editandoIni = null; // participant whose fixed initiative is being corrected by hand
  const conEstados = new Set(); // condition pickers open
  let guardando = Promise.resolve();
  const guardar = () => { guardando = guardando.then(() => guardarEncuentro(cid, e)).catch(err => toast(mensajeError(err), "error")); return guardando; };
  const hojaDe = (sid) => activas.find(h => h.id === sid);
  const enEncuentro = (sid) => e.participantes.some(p => p.sheetId === sid);
  const pgHoja = (h) => { try { const r = calcular(srd, h.sheet); return { pg: h.sheet.estado?.pg ?? r.pgMax, pgMax: r.pgMax, ca: r.ca, ini: r.iniciativa }; } catch { return null; } };

  const anadirMonstruo = (m, cuantos) => {
    const ya = e.participantes.filter(p => p.monstruoId === m.id).length;
    for (let i = 0; i < cuantos; i++) {
      e.participantes.push({ id: nuevoId(), tipo: "monstruo", monstruoId: m.id, base: m.nombre, nombre: m.nombre, bonoIni: m.iniciativa, rango: rangoDe({}, m),
        iniciativa: null, ca: m.ca, pg: m.pg, pgMax: m.pg, px: m.px, condiciones: [] });
    }
    // number them when there's more than one of the same kind: Lobo 1, Lobo 2…
    const mismos = e.participantes.filter(p => p.monstruoId === m.id);
    if (mismos.length > 1) mismos.forEach((p, i) => { p.nombre = `${m.nombre} ${i + 1}`; });
    return ya;
  };

  const filaParticipante = (p) => {
    const actual = e.estado === "en_curso" && e.turnoId === p.id;
    const derrotado = p.tipo === "monstruo" && p.pg <= 0;
    let cifras = "";
    if (p.tipo === "monstruo") {
      cifras = `<div class="vida-control">
          <span class="pg-monstruo"><b>${p.pg}</b> / ${p.pgMax} PG · CA ${p.ca}</span> ${chipVida(estadoVida(p.pg, p.pgMax))}
          <span class="fila-recurso"><input type="number" min="1" inputmode="numeric" class="cantidad-pg" data-cantidad="${esc(p.id)}" placeholder="0" aria-label="Cantidad">
          <button class="btn btn-chico" data-dano="${esc(p.id)}">Daño</button><button class="btn btn-chico" data-curar="${esc(p.id)}">Curar</button></span>
        </div>`;
    } else {
      const h = hojaDe(p.sheetId); const v = h && pgHoja(h);
      cifras = v ? `<div class="vida-control"><span class="pg-monstruo"><b>${v.pg}</b> / ${v.pgMax} PG · CA ${v.ca}</span><small class="nota">(desde su hoja)</small></div>` : "";
    }
    const m = p.monstruoId ? b.porId[p.monstruoId] : null;
    return `<li class="participante ${actual ? "actual" : ""} ${derrotado ? "derrotado" : ""}" data-id="${esc(p.id)}">
      <div class="participante-cabeza">
        ${e.estado !== "terminado" ? `<button type="button" class="asa" data-asa="${esc(p.id)}" aria-label="Mover a ${esc(p.nombre)} en el orden" title="Arrastra para cambiar el orden">≡</button>` : ""}
        ${token(p)}
        ${p.iniciativa == null || editandoIni === p.id
          ? `<label class="ini-campo"><span class="sr-only">Iniciativa de ${esc(p.nombre)}</span>
              <input type="number" inputmode="numeric" data-ini="${esc(p.id)}" value="${p.iniciativa ?? ""}" placeholder="—"></label>`
          : `<button type="button" class="ini-numero" data-editar-ini="${esc(p.id)}" aria-label="Iniciativa ${p.iniciativa} de ${esc(p.nombre)}. Tocar para corregir">${p.iniciativa}</button>`}
        <div class="participante-nombre"><strong class="${nombreColor(p)}">${actual ? "▶ " : ""}${esc(p.nombre)}</strong>
          <small>${p.tipo === "monstruo" ? `${esc(m?.tipo || "Criatura")}${m ? ` · VD ${esc(m.vd)}` : ""} · ini ${signo(p.bonoIni || 0)}` : p.tipo === "pnj" ? "PNJ" : "Personaje"}</small>
          ${p.tipo === "monstruo" && e.estado !== "terminado" ? `<select class="rango-select" data-rango="${esc(p.id)}" aria-label="Rango de ${esc(p.nombre)}">${RANGOS.map(([v, t]) => `<option value="${v}" ${(p.rango || "normal") === v ? "selected" : ""}>${t}</option>`).join("")}</select>` : ""}</div>
        <div class="participante-botones">
          ${m ? `<button class="btn btn-chico" data-ficha="${esc(p.id)}" aria-expanded="${abiertas.has(p.id)}">Ficha</button>` : ""}
          <button class="btn btn-chico" data-quitar="${esc(p.id)}" aria-label="Quitar a ${esc(p.nombre)}">✕</button>
        </div>
      </div>
      ${cifras}
      <div class="condiciones">${(conEstados.has(p.id) ? CONDICIONES : (p.condiciones || [])).map(c => `<button class="chip-condicion ${(p.condiciones || []).includes(c) ? "activa" : ""}" data-condicion="${esc(p.id)}|${c}" aria-pressed="${(p.condiciones || []).includes(c)}">${c}</button>`).join("")}
        <button class="chip-condicion mas-estados" data-estados="${esc(p.id)}" aria-expanded="${conEstados.has(p.id)}">${conEstados.has(p.id) ? "Listo" : "+ Estado"}</button></div>
      ${m && abiertas.has(p.id) ? htmlFichaMonstruo(m) : ""}
    </li>`;
  };

  // Timeline: from the highest value (left, acts first) down to 0; one mark per point, a number every 5. Tokens with the
  // same initiative stack in the order of the table. Drag a token sideways to give it another initiative.
  const htmlLinea = (orden) => {
    const con = orden.filter(p => p.iniciativa != null);
    if (!con.length) return "";
    const escala = escalaIniciativa(e.participantes);
    const pilas = {};
    const niveles = con.map(p => { const v = Math.max(0, Math.min(escala, p.iniciativa)); return (pilas[v] = (pilas[v] ?? -1) + 1); });
    const alto = Math.max(...Object.values(pilas)) + 1;
    // in a stack the first of the tie sits on top, so it reads top-down like the table
    const fichas = con.map((p, i) => {
      const v = Math.max(0, Math.min(escala, p.iniciativa));
      const nivel = pilas[v] - niveles[i];
      return `<span class="linea-ficha ${e.turnoId === p.id ? "actual" : ""}" data-linea="${esc(p.id)}" data-x="${(escala - v) / escala}" data-nivel="${nivel}"
        role="slider" aria-label="${esc(p.nombre)}" aria-valuemin="0" aria-valuemax="${escala}" aria-valuenow="${p.iniciativa}" tabindex="0">${token(p)}</span>`;
    });
    return `<div class="linea-ini" data-escala="${escala}" data-alto="${alto}" aria-label="Línea de iniciativa">
      <div class="linea-fichas">${fichas.join("")}</div>
      <div class="linea-pista">${Array.from({ length: escala + 1 }, (_, i) => {
        const v = escala - i;
        return `<span class="marca ${v % 5 === 0 ? "grande" : ""}" data-x="${i / escala}">${v % 5 === 0 ? `<small>${v}</small>` : ""}</span>`;
      }).join("")}</div>
      <p class="nota linea-ayuda">Arrastra una ficha a los lados para cambiar su iniciativa; en la tabla, arrastra ≡ para cambiar el orden.</p>
    </div>`;
  };
  // positions come from data attributes (no inline styles in the markup)
  const colocarLinea = () => {
    const linea = caja.querySelector(".linea-ini");
    if (!linea) return;
    linea.style.setProperty("--alto", linea.dataset.alto);
    linea.querySelectorAll("[data-x]").forEach(x => { x.style.setProperty("--x", x.dataset.x); if (x.dataset.nivel) x.style.setProperty("--nivel", x.dataset.nivel); });
  };

  const presentes = () => Math.max(1, e.participantes.filter(p => p.tipo !== "monstruo").length);
  const dibujar = () => {
    const orden = ordenar(e.participantes);
    const enGrupo = new Set(e.participantes.map(p => p.sheetId).filter(Boolean));
    const faltan = activas.filter(h => !enGrupo.has(h.id));
    const px = pxTotal(e.participantes, b);
    const pxTodos = e.participantes.filter(p => p.tipo === "monstruo").reduce((t, p) => t + (p.px || 0), 0);
    caja.innerHTML = `<a href="#/dm/c/${esc(cid)}/combate" class="migas">← Encuentros</a>
      <section class="tarjeta encuentro">
        <header class="encabezado">
          <h2>${esc(e.nombre)}</h2>
          <span class="estado-encuentro estado-${e.estado}">${ESTADOS[e.estado]}${e.estado === "en_curso" ? ` · ronda ${e.ronda}` : ""}</span>
        </header>
        ${e.estado === "preparando" ? `
          <div class="preparar">
            ${faltan.length ? `<button class="btn" id="anadir-grupo">Añadir el grupo (${faltan.length})</button>` : ""}
            <button class="btn btn-primario" id="abrir-bestiario">+ Monstruos del bestiario</button>
            <details class="criatura-rapida"><summary>Criatura rápida (sin ficha)</summary>
              <form id="form-rapida" class="formulario">
                <label>Nombre <input name="nombre" required maxlength="40"></label>
                <div class="fila-filtros">
                  <label>CA <input name="ca" type="number" min="0" value="12" required></label>
                  <label>PG <input name="pg" type="number" min="1" value="10" required></label>
                  <label>Iniciativa (bono) <input name="ini" type="number" value="0"></label>
                  <label>Cuántos <input name="cuantos" type="number" min="1" max="20" value="1"></label>
                </div>
                <button class="btn" type="submit">Añadir</button>
              </form>
            </details>
          </div>` : ""}
        <div class="acciones">
          ${e.estado !== "terminado" && e.participantes.some(p => p.tipo === "monstruo" && p.iniciativa == null) ? `<button class="btn" id="tirar-ini">Tirar iniciativa de monstruos</button>
            <small class="nota">O tíralas en la mesa y escríbelas en la tabla.</small>` : ""}
          ${e.estado === "preparando" ? `<button class="btn btn-primario" id="empezar" ${e.participantes.length ? "" : "disabled"}>Empezar combate</button>` : ""}
          ${e.estado === "en_curso" ? `<button class="btn" id="turno-anterior">◀ Anterior</button><button class="btn" id="turno-siguiente">Siguiente ▶</button>` : ""}
        </div>
        ${htmlLinea(orden)}
        ${orden.length ? `<ol class="lista-participantes">${orden.map(filaParticipante).join("")}</ol>` : `<p class="nota">Añade al grupo y a los monstruos.</p>`}
        ${e.estado === "terminado" ? `<div class="resumen-combate"><h3>Resultado</h3>
            <p>Derrotados: ${e.participantes.filter(p => p.tipo === "monstruo" && p.pg <= 0).map(p => esc(p.nombre)).join(", ") || "ninguno"}.</p>
            <p><strong>${px.toLocaleString("es-MX")} PX</strong>${activas.length ? ` · ${Math.floor(px / Math.max(1, e.participantes.filter(p => p.tipo !== "monstruo").length)).toLocaleString("es-MX")} por personaje` : ""}</p>
            <div class="acciones">${c && porExperiencia(c) && px ? (e.xpDado ? `<span class="etiqueta">Experiencia dada: ${repartir(px, presentes()).toLocaleString("es-MX")} PX a cada uno</span>`
              : `<button class="btn btn-primario" id="dar-xp">Dar experiencia · ${repartir(px, presentes()).toLocaleString("es-MX")} PX a cada uno</button>`) : ""}
              <a class="btn ${c && porExperiencia(c) && px && !e.xpDado ? "" : "btn-primario"}" href="#/dm/c/${esc(cid)}/convoy">Dar recompensa</a></div></div>` : ""}
        <div class="acciones pie-encuentro">
          ${e.estado === "en_curso" ? `<button class="btn" id="terminar">Terminar combate</button>` : ""}
          ${e.estado === "terminado" ? `<button class="btn" id="reabrir">Reabrir</button>` : ""}
          <button class="btn" id="duplicar-encuentro">Duplicar</button>
          <button class="btn btn-peligro" id="borrar-encuentro">Borrar encuentro</button>
        </div>
        ${pxTodos && e.estado !== "terminado" ? `<p class="nota">Monstruos: ${pxTodos.toLocaleString("es-MX")} PX en total.</p>` : ""}
        <p class="nota">La iniciativa queda fija al tirarla o escribirla; para cambiarla arrastra la ficha en la línea, mueve ≡ en la tabla o toca el número. Las acciones se juegan en la mesa; aquí solo anotas el resultado y todos lo ven al instante. Los jugadores ven el orden, los nombres, el estado de cada monstruo (Sano, Tocado, Debilitado, Moribundo, Derrotado) y las condiciones; los números son solo tuyos. "Siguiente" es opcional: marca de quién es el turno y lleva la cuenta de las rondas.</p>
      </section>`;
    colocarLinea();
    if (editandoIni) caja.querySelector(`[data-ini="${editandoIni}"]`)?.focus();
  };

  const cambiar = (fn, { redibujar = true } = {}) => { fn(); if (redibujar) dibujar(); guardar(); };
  const participante = (id) => e.participantes.find(p => p.id === id);

  caja.addEventListener("click", (ev) => {
    const t = ev.target.closest("button");
    if (!t) return;
    const d = t.dataset;
    if (t.id === "dar-xp") {
      // A9: each character present gets its share: the party's shared XP, plus those with their own XP
      const px = pxTotal(e.participantes, b), cada = repartir(px, presentes());
      if (!confirm(`¿Dar ${cada} PX a cada personaje del encuentro?`)) return;
      return conCarga(t, async () => {
        await darExperiencia({ cid, c, activas, cantidad: cada, destino: "grupo", motivo: `Encuentro: ${e.nombre}`,
          porHoja: e.participantes.map(p => p.sheetId).filter(Boolean) });
        await cambiar(() => { e.xpDado = true; });
        toast(`${cada} PX para cada uno`);
      });
    }
    if (t.id === "anadir-grupo") {
      return cambiar(() => {
        const enGrupo = new Set(e.participantes.map(p => p.sheetId));
        for (const h of activas.filter(x => !enGrupo.has(x.id))) {
          const v = pgHoja(h);
          e.participantes.push({ id: nuevoId(), tipo: h.mode === "pnj" ? "pnj" : "pj", sheetId: h.id, nombre: h.name, bonoIni: v?.ini || 0, iniciativa: null, condiciones: [],
            clase: h.sheet?.identidad?.clase || null, color: colores[h.id] ?? siguienteColor(e.participantes) });
        }
      });
    }
    if (t.id === "abrir-bestiario") return abrirCatalogoMonstruos(b, (cesta) => cambiar(() => { for (const x of cesta) anadirMonstruo(x.el, x.cantidad); }));
    if (d.dano || d.curar) {
      const id = d.dano || d.curar;
      const n = Math.max(0, Math.round(Number(caja.querySelector(`[data-cantidad="${id}"]`)?.value) || 0));
      if (!n) return toast("Escribe cuántos PG.", "error");
      return cambiar(() => {
        const p = participante(id);
        p.pg = d.dano ? Math.max(0, p.pg - n) : Math.min(p.pgMax, p.pg + n);
        if (p.pg <= 0 && e.turnoId === p.id) Object.assign(e, moverTurno(e.participantes, e.turnoId, e.ronda));
      });
    }
    if (d.condicion) {
      const [id, c] = d.condicion.split("|");
      return cambiar(() => {
        const p = participante(id);
        p.condiciones = (p.condiciones || []).includes(c) ? p.condiciones.filter(x => x !== c) : [...(p.condiciones || []), c];
      });
    }
    if (d.editarIni) { editandoIni = d.editarIni; return dibujar(); }
    if (d.estados) { conEstados.has(d.estados) ? conEstados.delete(d.estados) : conEstados.add(d.estados); return dibujar(); }
    if (d.ficha) { abiertas.has(d.ficha) ? abiertas.delete(d.ficha) : abiertas.add(d.ficha); return dibujar(); }
    if (d.quitar) {
      const p = participante(d.quitar);
      if (!confirm(`¿Quitar a ${p.nombre} del encuentro?`)) return;
      return cambiar(() => {
        if (e.turnoId === p.id) Object.assign(e, moverTurno(e.participantes, e.turnoId, e.ronda));
        e.participantes = e.participantes.filter(x => x.id !== p.id);
      });
    }
    if (t.id === "tirar-ini") {
      return cambiar(() => {
        // the same kind of monster shares one roll; typed values are kept
        const tiradas = {};
        for (const p of e.participantes.filter(x => x.tipo === "monstruo")) {
          const k = p.monstruoId || p.base || p.id;
          tiradas[k] ??= tirarD20();
          if (p.iniciativa == null) moverEnLinea(e.participantes, p.id, tiradas[k] + (p.bonoIni || 0));
        }
      });
    }
    if (t.id === "empezar") {
      if (e.participantes.some(p => p.iniciativa == null) && !confirm("Hay participantes sin iniciativa: quedarán al final. ¿Empezar?")) return;
      if (c) revelarMonstruos(c, e.participantes.map(p => p.monstruoId).filter(Boolean)); // library monsters the party now faces
      return cambiar(() => { e.estado = "en_curso"; e.ronda = 1; e.turnoId = ordenar(e.participantes)[0]?.id || null; });
    }
    if (t.id === "turno-siguiente" || t.id === "turno-anterior") {
      return cambiar(() => Object.assign(e, moverTurno(e.participantes, e.turnoId, e.ronda, t.id === "turno-siguiente" ? 1 : -1)));
    }
    if (t.id === "terminar") {
      if (!confirm("¿Terminar el combate?")) return;
      return cambiar(() => { e.estado = "terminado"; e.turnoId = null; });
    }
    if (t.id === "reabrir") return cambiar(() => { e.estado = "en_curso"; e.turnoId = ordenar(e.participantes)[0]?.id || null; });
    // a copy to reuse as a template: same monsters at full HP, no initiative, ready to prepare again
    if (t.id === "duplicar-encuentro") {
      return conCarga(t, async () => {
        await guardando;
        const id = await crearEncuentro(cid, `${e.nombre} (copia)`);
        const copia = { ...(await leerEncuentro(cid, id)), participantes: e.participantes.map(p => ({ ...p, id: nuevoId(), iniciativa: null,
          ...(p.tipo === "monstruo" ? { pg: p.pgMax ?? p.pg, condiciones: [] } : { condiciones: [] }) })) };
        await guardarEncuentro(cid, copia);
        toast("Encuentro duplicado");
        location.hash = `#/dm/c/${cid}/combate/${id}`;
      });
    }
    if (t.id === "borrar-encuentro") {
      if (!confirm(`¿Borrar "${e.nombre}"? No se puede deshacer.`)) return;
      conCarga(t, async () => { await guardando; await borrarEncuentro(cid, eid); location.hash = `#/dm/c/${cid}/combate`; });
    }
  });
  // initiative typed by hand: saved on change, the order rearranges
  caja.addEventListener("change", (ev) => {
    if (ev.target.dataset?.rango) return cambiar(() => { participante(ev.target.dataset.rango).rango = ev.target.value; });
    const id = ev.target.dataset?.ini;
    if (!id) return;
    const v = ev.target.value === "" ? null : Math.round(Number(ev.target.value));
    editandoIni = null;
    cambiar(() => { if (v == null) participante(id).iniciativa = null; else moverEnLinea(e.participantes, id, v); });
  });
  caja.addEventListener("submit", (ev) => {
    if (ev.target.id !== "form-rapida") return;
    ev.preventDefault();
    const f = new FormData(ev.target);
    const n = Math.max(1, Math.min(20, Number(f.get("cuantos")) || 1));
    const base = f.get("nombre").trim();
    cambiar(() => {
      for (let i = 0; i < n; i++) {
        e.participantes.push({ id: nuevoId(), tipo: "monstruo", base, nombre: n > 1 ? `${base} ${i + 1}` : base, bonoIni: Number(f.get("ini")) || 0,
          iniciativa: null, ca: Number(f.get("ca")) || 10, pg: Number(f.get("pg")) || 1, pgMax: Number(f.get("pg")) || 1, px: 0, condiciones: [] });
      }
    });
  });
  activarArrastre();
  // characters' HP change on their own sheets during the fight (players, the DM's party cards): redraw with the new numbers
  escuchar(collection(db, "campaigns", cid, "sheets"), (l) => {
    for (const x of l || []) { const h = activas.find(a => a.id === x.id); if (h && x.sheet) h.sheet = x.sheet; }
    if (!caja.isConnected) return;
    if (!caja.querySelector("input:focus, select:focus")) dibujar();
  }, (l) => (l || []).filter(x => enEncuentro(x.id)).map(x => [x.id, x.sheet?.estado?.pg, x.sheet?.estado?.pgTemp]));
  dibujar();
  if (cambioColor) guardar();

  // ---- dragging: ≡ in the table (vertical) and tokens on the timeline (sideways) ----
  function activarArrastre() {
    caja.addEventListener("pointerdown", (ev) => {
      const asa = ev.target.closest("[data-asa]");
      const ficha = ev.target.closest("[data-linea]");
      if (asa) arrastrarFila(ev, asa.dataset.asa);
      else if (ficha) arrastrarFicha(ev, ficha);
    });
    // keyboard on the timeline: arrows move one point
    caja.addEventListener("keydown", (ev) => {
      const ficha = ev.target.closest?.("[data-linea]");
      if (!ficha || !["ArrowLeft", "ArrowRight"].includes(ev.key)) return;
      ev.preventDefault();
      const p = participante(ficha.dataset.linea);
      cambiar(() => moverEnLinea(e.participantes, p.id, (p.iniciativa ?? 0) + (ev.key === "ArrowLeft" ? 1 : -1)));
      caja.querySelector(`[data-linea="${p.id}"]`)?.focus();
    });
  }
  function arrastrarFila(ev, id) {
    const lista = caja.querySelector(".lista-participantes");
    const fila = lista?.querySelector(`li[data-id="${id}"]`);
    if (!fila) return;
    ev.preventDefault();
    const y0 = ev.clientY;
    const otras = [...lista.children].filter(x => x !== fila);
    let destino = null;
    fila.classList.add("arrastrando");
    fila.setPointerCapture?.(ev.pointerId);
    const mover = (m) => {
      const dy = m.clientY - y0;
      fila.style.setProperty("--dy", `${dy}px`);
      destino = otras.filter(x => { const r = x.getBoundingClientRect(); return r.top + r.height / 2 < m.clientY; }).length;
      otras.forEach((x, i) => { x.classList.toggle("hueco-antes", i === destino); x.classList.toggle("hueco-despues", destino === otras.length && i === otras.length - 1); });
    };
    const soltar = () => {
      fila.removeEventListener("pointermove", mover);
      fila.classList.remove("arrastrando");
      otras.forEach(x => x.classList.remove("hueco-antes", "hueco-despues"));
      if (destino == null) return dibujar();
      cambiar(() => moverEnTabla(e.participantes, id, destino));
    };
    fila.addEventListener("pointermove", mover);
    fila.addEventListener("pointerup", soltar, { once: true });
    fila.addEventListener("pointercancel", () => { fila.removeEventListener("pointermove", mover); dibujar(); }, { once: true });
  }
  function arrastrarFicha(ev, ficha) {
    const linea = caja.querySelector(".linea-ini");
    const pista = linea.querySelector(".linea-pista");
    const escala = Number(linea.dataset.escala);
    const p = participante(ficha.dataset.linea);
    const x0 = ev.clientX;
    let valor = p.iniciativa, movido = false;
    ficha.setPointerCapture?.(ev.pointerId);
    ficha.classList.add("arrastrando");
    const mover = (m) => {
      if (!movido && Math.abs(m.clientX - x0) < 4) return;
      movido = true;
      const r = pista.getBoundingClientRect();
      const t = Math.max(0, Math.min(1, (m.clientX - r.left) / r.width));
      valor = Math.round(escala * (1 - t));
      ficha.style.setProperty("--x", (escala - valor) / escala);
      ficha.dataset.valor = valor;
      caja.querySelector(`.lista-participantes li[data-id="${p.id}"]`)?.classList.add("resaltada");
    };
    const soltar = () => {
      ficha.removeEventListener("pointermove", mover);
      ficha.classList.remove("arrastrando");
      if (!movido || valor === p.iniciativa) return dibujar();
      cambiar(() => moverEnLinea(e.participantes, p.id, valor));
    };
    ficha.addEventListener("pointermove", mover);
    ficha.addEventListener("pointerup", soltar, { once: true });
    ficha.addEventListener("pointercancel", () => { ficha.removeEventListener("pointermove", mover); dibujar(); }, { once: true });
  }
}

// ======================= Players =======================
// The public order, redrawn in place whenever the DM changes something.
export function htmlCombateJugador() {
  return `<section class="tarjeta" id="combate-jugador"><h2>Combate</h2><p class="nota">Buscando combates…</p></section>`;
}

// The order as the table plays it: no prompts and nothing to answer here; the DM notes what happened and it shows live.
// The ▶ marker only follows the DM's turn tracker (optional for the DM); the player's own characters are outlined.
function htmlOrdenPublico(e, mias) {
  const turno = e.orden.find(p => p.id === e.turnoId);
  return `<h2>${esc(e.nombre)}</h2>
    <p class="nota">Ronda ${e.ronda || 1}${turno ? ` · turno de <strong>${esc(turno.nombre)}</strong>` : ""}</p>
    <ol class="lista-participantes publica">${e.orden.map(p => `<li class="participante ${p.id === e.turnoId ? "actual" : ""} ${p.vida === "derrotado" ? "derrotado" : ""} ${p.sheetId && mias.has(p.sheetId) ? "mio" : ""}">
      <div class="participante-cabeza">${token(p)}<div class="participante-nombre"><strong class="${nombreColor(p)}">${p.id === e.turnoId ? "▶ " : ""}${esc(p.nombre)}</strong></div>${chipVida(p.vida)}</div>
      ${p.condiciones?.length ? `<div class="condiciones">${chipsCondicion(p.condiciones)}</div>` : ""}
    </li>`).join("")}</ol>`;
}

export function montarCombateJugador(vista, cid, mias) {
  const caja = vista.querySelector("#combate-jugador");
  const q = query(collection(db, "campaigns", cid, "encuentros"), where("estado", "==", "en_curso"));
  const pintar = (lista) => {
    if (!caja.isConnected) return;
    caja.innerHTML = lista.length ? lista.map(e => `<div class="encuentro-publico">${htmlOrdenPublico(e, mias)}</div>`).join("")
      : `<h2>Combate</h2><p class="nota">No hay ningún combate en curso. Cuando tu DM empiece uno, aparecerá aquí al instante.</p>`;
  };
  encuentros(cid).then(l => pintar(l.filter(e => e.estado === "en_curso"))).catch(err => { caja.innerHTML = `<p class="error">${esc(mensajeError(err))}</p>`; });
  escuchar(q, (l) => pintar(l || []), (l) => l);
}

// A quiet banner on every other campaign screen of a player while a fight is on (a link to the order, no turn prompts).
export function vigilarCombate(vista, cid, mias, enlace) {
  const q = query(collection(db, "campaigns", cid, "encuentros"), where("estado", "==", "en_curso"));
  const pintar = (lista) => {
    let banda = vista.querySelector(".banda-combate");
    if (!lista.length) { banda?.remove(); return; }
    const e = lista[0];
    if (!banda) {
      banda = document.createElement("a");
      banda.className = "banda-combate";
      vista.prepend(banda);
    }
    banda.href = enlace;
    banda.innerHTML = `<strong>Combate en curso</strong> <span>${esc(e.nombre)} · ronda ${e.ronda || 1}</span>`;
  };
  encuentros(cid).then(l => pintar(l.filter(e => e.estado === "en_curso"))).catch(() => {});
  escuchar(q, (l) => pintar(l || []), (l) => (l || []).map(e => [e.id, e.nombre, e.ronda]));
}

// Bestiary catalog for an encounter: cards with type, CR, AC, HP and XP (the stat block folds out), filters by type and
// CR, several kinds with quantities; "Añadir al encuentro" numbers them (Lobo 1, Lobo 2…).
const normal = (x) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const RANGOS_VD = [["0-1", "VD 0 a 1", 0, 1], ["2-4", "VD 2 a 4", 2, 4], ["5-10", "VD 5 a 10", 5, 10], ["11-16", "VD 11 a 16", 11, 16], ["17-30", "VD 17 o más", 17, 30]];
function abrirCatalogoMonstruos(b, anadir) {
  const tipoDe = (m) => m.tipo.replace(/ \(.*\)/, "");
  const tipos = [...new Set(b.lista.map(tipoDe))].sort((x, y) => x.localeCompare(y, "es"));
  abrirCatalogo({
    titulo: "Monstruos para el encuentro", unidad: ["monstruo", "monstruos"], buscar: "Buscar: lobo, goblin, dragón…",
    elementos: b.lista.map(m => ({ ...m, clave: m.id, detalle: `VD ${m.vd} · CA ${m.ca} · PG ${m.pg}` })),
    max: () => 20, mostrarHay: false,
    subfiltros: () => [],
    grupos: [],
    ordenes: [["nombre", "Nombre"], ["vd", "VD ↑"], ["vd_desc", "VD ↓"]],
    filtrar: (lista, f) => {
      const q = normal(f.texto).split(/\s+/).filter(Boolean);
      const r = RANGOS_VD.find(x => x[0] === f.sub.vd);
      const res = lista.filter(m => (!f.sub.tipo || tipoDe(m) === f.sub.tipo) && (!r || (VD_NUM(m.vd) >= r[2] && VD_NUM(m.vd) <= r[3]))
        && q.every(p => normal(`${m.nombre} ${m.en} ${m.tipo}`).includes(p)));
      const cmp = { nombre: (x, y) => x.nombre.localeCompare(y.nombre, "es"), vd: (x, y) => VD_NUM(x.vd) - VD_NUM(y.vd) || x.nombre.localeCompare(y.nombre, "es"),
        vd_desc: (x, y) => VD_NUM(y.vd) - VD_NUM(x.vd) || x.nombre.localeCompare(y.nombre, "es") }[f.orden];
      return res.sort(cmp);
    },
    filtrosFijos: [["tipo", "Tipo", tipos.map(t => [t, t])], ["vd", "Desafío", RANGOS_VD.map(([v, t]) => [v, t])]],
    tarjeta: (m, lado) => `<article class="ficha-objeto tarjeta-monstruo">
      <div class="ficha-cabeza"><div class="ficha-titulo"><strong>${esc(m.nombre)}</strong><small class="ficha-tipo">${esc(m.tamano)} · ${esc(m.tipo)}</small></div>
        <div class="ficha-lado">${lado}</div></div>
      <p class="ficha-linea">VD ${esc(m.vd)} · ${m.px} PX · CA ${m.ca} · PG ${m.pg}</p>
      <details class="ficha-mas"><summary>Ficha completa</summary>${htmlFichaMonstruo(m)}</details>
    </article>`,
    revisar: { boton: "Añadir al encuentro", ir: "Revisar y añadir" },
    alConfirmar: async (cesta) => { anadir(cesta); }
  });
}
