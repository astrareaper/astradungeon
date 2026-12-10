// Level-up assistant logic: what a character decides at each level, suggested picks, and applying the picks.
// Choices are stored in hoja.elecciones.porNivel[n] (keyed by the "alSubir" entry's id or type) so each one is tied to
// the level that granted it. New cantrips, prepared spells, spellbook spells and weapon masteries also go into the
// usual lists (elecciones.trucos, conjuros, libro, maestrias) and are recorded under porNivel[n] for reference.
import { CARS, calcular, caracteristicasFinales, dotesDe } from "./reglas.js?v=202612092301";

const LISTA_ES = { Bard: "bardo", Cleric: "clerigo", Druid: "druida", Paladin: "paladin", Ranger: "explorador", Sorcerer: "hechicero", Warlock: "brujo", Wizard: "mago" };
const ALIAS = { pacto_del_tomo: "pacto_tomo" };
const NOMBRE_CAR = { fue: "Fuerza", des: "Destreza", con: "Constitución", int: "Inteligencia", sab: "Sabiduría", car: "Carisma" };

// Highest spell level the class can cast at level n (0 if none).
export function nivelMaxConjuro(srd, clase, n) {
  const p = clase.progresion || {};
  if (p.nivelPacto) return p.nivelPacto[n - 1];
  if (p.espacios) return srd.espacios[p.espacios][n - 1].length;
  return 0;
}

function subclaseElegida(srd, hoja, valores = {}) {
  const clase = srd.clases[hoja.identidad.clase];
  const id = valores.subclase || hoja.identidad.subclase || Object.values(hoja.elecciones.porNivel || {}).find(e => e.subclase)?.subclase;
  return [...(clase.subclases || []), ...(srd.subclasesExtra?.[clase.id] || [])].find(s => s.id === id) || null;
}

const delta = (arr, n) => arr ? (arr[n - 1] || 0) - (n > 1 ? arr[n - 2] || 0 : 0) : 0;

// Steps to show for level n. `valores` are the picks made so far in the assistant (a subclass picked at level 3
// unlocks that subclass's own level 3 steps). Each step: { clave, tipo, titulo, cantidad, opciones, def }.
export function pasosNivel(srd, hoja, n, valores = {}) {
  const clase = srd.clases[hoja.identidad.clase];
  const sub = subclaseElegida(srd, hoja, valores);
  const pasos = [];
  const maxC = nivelMaxConjuro(srd, clase, n);
  const nuevoNivelEspacio = n > 1 && maxC > nivelMaxConjuro(srd, clase, n - 1);
  const defs = [...(clase.alSubir || []), ...(sub?.alSubir || [])].filter(d =>
    d.nivel === n || (d.cadaNivel && n >= (d.desde || 1)) || (d.nuevoNivelEspacio && nuevoNivelEspacio && n > 3));
  for (const def of defs) {
    const paso = construirPaso(srd, hoja, n, def, valores, maxC);
    if (paso) pasos.push(paso);
  }
  // Steps that come from the class table growing.
  const p = clase.progresion || {};
  const lista = clase.conjuros ? LISTA_ES[clase.conjuros.lista] || clase.id : null;
  if (delta(p.trucos, n) > 0) pasos.push({ clave: "trucos", tipo: "trucos", titulo: "Truco nuevo", cantidad: delta(p.trucos, n),
    opciones: opcionesConjuros(srd, [lista], 0, 0, hoja.elecciones.trucos || []) });
  if (delta(p.preparados, n) > 0) {
    const listas = [lista, ...magiaExtra(srd, hoja, n)];
    const esLibro = clase.conjuros?.tipo === "libro";
    pasos.push({ clave: "conjuros", tipo: "conjuros", titulo: esLibro ? "Conjuros preparados nuevos (de tu libro)" : "Conjuros preparados nuevos",
      cantidad: delta(p.preparados, n), deLibro: esLibro,
      opciones: esLibro
        ? [...new Set([...(hoja.elecciones.libro || []), ...(valores.libro || []), ...(valores.sabio_evocacion || [])])].map(id => srd.conjuros[id])
          .filter(c => c && c.nivel >= 1 && c.nivel <= maxC && !(hoja.elecciones.conjuros || []).includes(c.id))
          .map(c => ({ id: c.id, nombre: c.nombre, nivel: c.nivel, texto: c.resumen || "" }))
        : opcionesConjuros(srd, listas, 1, maxC, hoja.elecciones.conjuros || []) });
  }
  if (delta(p.maestrias, n) > 0) pasos.push({ clave: "maestrias", tipo: "maestrias", titulo: "Maestría con un arma más", cantidad: delta(p.maestrias, n),
    opciones: srd.equipo.armas.filter(a => a.maestria && !(hoja.elecciones.maestrias || []).includes(a.id)).map(a => ({ id: a.id, nombre: `${a.nombre} (${a.maestria})`,
      texto: `${a.dano} ${a.tipoDano} · arma ${a.categoria} ${a.alcance}. ${(srd.equipo.maestrias?.[a.maestria] || "").replace(/^[^:]+:\s*/, "")}` })) });
  if (delta(p.invocaciones, n) > 0) pasos.push({ clave: "invocaciones", tipo: "catalogo", titulo: "Invocación sobrenatural nueva", cantidad: delta(p.invocaciones, n),
    opciones: opcionesCatalogo(srd, hoja, clase, "invocaciones", n, valores) });
  return pasos;
}

// Extra spell lists unlocked by features (Bard's Magical Secrets).
function magiaExtra(srd, hoja, n) {
  const clase = srd.clases[hoja.identidad.clase];
  return clase.rasgos.filter(r => (r.nivel || 1) <= n).flatMap(r => (r.efectos || []).filter(e => e.tipo === "listas_extra").flatMap(e => e.listas));
}

function opcionesConjuros(srd, listas, min, max, tengo = [], escuela = null) {
  const ya = new Set(tengo);
  return srd.listaConjuros
    .filter(c => c.nivel >= min && c.nivel <= max && c.clases.some(x => listas.includes(x)) && !ya.has(c.id) && (!escuela || c.escuela === escuela))
    .sort((a, b) => b.nivel - a.nivel || a.nombre.localeCompare(b.nombre))
    .map(c => ({ id: c.id, nombre: c.nombre, nivel: c.nivel, texto: c.resumen || c.textoOriginal?.slice(0, 160) || "" }));
}

function tieneCatalogo(srd, hoja, clase, cat) {
  const tengo = new Set();
  if (cat === "invocaciones" && hoja.elecciones.clase?.invocacion) tengo.add(ALIAS[hoja.elecciones.clase.invocacion] || hoja.elecciones.clase.invocacion);
  for (const e of Object.values(hoja.elecciones.porNivel || {})) {
    for (const [k, v] of Object.entries(e)) if (Array.isArray(v) && (k === cat || k === (cat === "metamagia" ? "metamagia" : "invocaciones"))) v.forEach(x => tengo.add(x));
  }
  return tengo;
}

function opcionesCatalogo(srd, hoja, clase, cat, n, valores) {
  const tengo = tieneCatalogo(srd, hoja, clase, cat);
  return (clase.catalogos?.[cat] || []).filter(o => {
    if (tengo.has(o.id) && !o.repetible) return false;
    if (o.nivel && o.nivel > n) return false;
    if (o.requiere && !["truco_dano", "truco_ataque"].includes(o.requiere) && !tengo.has(o.requiere)) return false;
    return true;
  }).map(o => ({ id: o.id, nombre: o.coste ? `${o.nombre} (${o.coste} pt)` : o.nombre, texto: o.texto }));
}

function construirPaso(srd, hoja, n, def, valores, maxC) {
  const clase = srd.clases[hoja.identidad.clase];
  const clave = def.id || def.tipo;
  const r = calcular(srd, hoja);
  const competentes = r.habilidades.filter(h => h.competente);
  const base = { clave, tipo: def.tipo, def, cantidad: def.cantidad || 1 };
  switch (def.tipo) {
    case "subclase": {
      const subs = [...(clase.subclases || []), ...(srd.subclasesExtra?.[clase.id] || [])];
      return { ...base, titulo: `Subclase de ${clase.nombre.toLowerCase()}`, opciones: subs.map(s => ({ id: s.id, nombre: s.nombre, texto: s.resumen || "" })) };
    }
    case "dote": case "dote_epica": {
      const tengo = new Set(dotesDe(srd, hoja).map(d => d.id));
      const cats = def.tipo === "dote_epica" ? ["epica", "general", "origen"] : ["general", "origen"];
      const car = caracteristicasFinales(hoja, srd);
      // Magic Initiate is left out here for now: its spell picks only exist in the character builder.
      const opciones = srd.listaDotes.filter(d => cats.includes(d.categoria) && d.id !== "iniciado_en_la_magia" && (!d.nivelMin || d.nivelMin <= n) && (d.repetible || !tengo.has(d.id))
        && (!d.requisito?.algunaCar || d.requisito.algunaCar.some(c => car[c].valor >= d.requisito.minimo))
        && (!d.requisito?.lanzador || clase.conjuros))
        .sort((a, b) => cats.indexOf(a.categoria) - cats.indexOf(b.categoria))
        .map(d => ({ id: d.id, nombre: d.nombre, texto: d.texto, mejora: d.mejora || null, grupo: { epica: "Dones épicos", general: "Dotes generales", origen: "Dotes de origen" }[d.categoria] }));
      return { ...base, titulo: def.tipo === "dote_epica" ? "Don épico (o dote)" : "Mejora de característica o dote", opciones, recomendada: def.recomendada };
    }
    case "dote_estilo": {
      const tengo = new Set(dotesDe(srd, hoja).map(d => d.id));
      const opciones = srd.listaDotes.filter(d => d.categoria === "estilo" && !tengo.has(d.id)).map(d => ({ id: d.id, nombre: d.nombre, texto: d.texto }));
      for (const o of def.opcionesExtra || []) opciones.push({ id: o.id, nombre: o.nombre, texto: `Aprendes ${o.trucos} trucos de ${o.lista}.`, extra: o,
        trucos: opcionesConjuros(srd, [o.lista], 0, 0, hoja.elecciones.trucos || []) });
      return { ...base, titulo: "Estilo de combate", opciones };
    }
    case "pericia": {
      const yaPericia = new Set(r.habilidades.filter(h => h.pericia).map(h => h.id));
      const de = Array.isArray(def.de) ? def.de : null;
      return { ...base, titulo: "Pericia", recomendadas: def.recomendadas,
        opciones: competentes.filter(h => !yaPericia.has(h.id) && (!de || de.includes(h.id))).map(h => ({ id: h.id, nombre: h.nombre })) };
    }
    case "habilidad": {
      const lista = def.de === "clase" ? (clase.habilidades.de === "todas" ? srd.listaHabilidades.map(h => h.id) : clase.habilidades.de) : srd.listaHabilidades.map(h => h.id);
      const tengo = new Set(competentes.map(h => h.id));
      return { ...base, titulo: def.cantidad > 1 ? "Habilidades nuevas" : "Habilidad nueva",
        opciones: lista.filter(h => !tengo.has(h)).map(h => ({ id: h, nombre: srd.habilidades[h].nombre })) };
    }
    case "idiomas": {
      const tengo = new Set(r.competencias.idiomas);
      return { ...base, titulo: "Idiomas", opciones: srd.idiomas.filter(i => !tengo.has(i)).map(i => ({ id: i, nombre: i })) };
    }
    case "opcion":
      return { ...base, titulo: clase.rasgos.find(x => x.eleccion === def.id)?.nombre || subclaseElegida(srd, hoja, valores)?.rasgos.find(x => x.eleccion === def.id)?.nombre || "Elige una opción",
        nota: def.cambiable ? "Puedes cambiarla al terminar un descanso corto o largo." : "", opciones: def.opciones.map(o => ({ id: o.id, nombre: o.nombre, texto: o.texto || "" })) };
    case "catalogo":
      return { ...base, titulo: def.catalogo === "metamagia" ? "Opciones de metamagia" : "Invocaciones", opciones: opcionesCatalogo(srd, hoja, clase, def.catalogo, n, valores) };
    case "conjuros_extra": {
      const listas = def.listas || [];
      let opciones;
      if (def.de === "libro") {
        const libro = hoja.elecciones.libro || [];
        opciones = libro.map(id => srd.conjuros[id]).filter(c => c && (def.nivelConjuro ? c.nivel === def.nivelConjuro : true)).map(c => ({ id: c.id, nombre: c.nombre, nivel: c.nivel, texto: c.resumen || "" }));
      } else if (def.nivelConjuro) opciones = opcionesConjuros(srd, listas, def.nivelConjuro, def.nivelConjuro);
      else opciones = opcionesConjuros(srd, listas, 0, Math.min(def.nivelMax || 9, maxC), [], def.escuela);
      const titulo = clase.rasgos.find(x => x.eleccion === def.id)?.nombre || subclaseElegida(srd, hoja, valores)?.rasgos.find(x => x.eleccion === def.id)?.nombre || "Conjuros";
      return { ...base, titulo: def.nivelConjuro ? `${titulo} (nivel ${def.nivelConjuro})` : titulo, opciones, porNivel: def.porNivel || null,
        cantidad: def.porNivel ? Object.values(def.porNivel).reduce((s, x) => s + x, 0) : def.cantidad || 1 };
    }
    case "libro":
      return { ...base, clave: "libro", titulo: "Conjuros nuevos para tu libro", opciones: opcionesConjuros(srd, ["mago"], 1, maxC, hoja.elecciones.libro || []) };
    case "nota":
      return { ...base, clave: null, titulo: "Nota", nota: def.texto, opciones: [], cantidad: 0 };
    default:
      return null;
  }
}

// Features gained at level n (class and subclass), for the summary at the top of the assistant.
export function rasgosNuevos(srd, hoja, n, valores = {}) {
  const clase = srd.clases[hoja.identidad.clase];
  const sub = subclaseElegida(srd, hoja, valores);
  return [
    ...clase.rasgos.filter(r => (r.nivel || 1) === n).map(r => ({ ...r, fuente: clase.nombre })),
    ...(sub?.rasgos || []).filter(r => (r.nivel || 1) === n).map(r => ({ ...r, fuente: sub.nombre }))
  ];
}

// A step is complete when it has as many picks as it asks for (or as many as there are options).
export function pasoCompleto(paso, valor) {
  if (!paso.clave || !paso.cantidad) return true;
  if (valor == null) return !paso.opciones.length;
  if (paso.tipo === "dote" || paso.tipo === "dote_epica") {
    if (!valor.id) return false;
    const op = paso.opciones.find(o => o.id === valor.id);
    const usados = Object.values(valor.mejoras || {}).reduce((s, x) => s + x, 0);
    if (op?.mejora && usados !== op.mejora.puntos) return false;
    if (valor.id === "habilidoso" && (valor.habilidades || []).length !== 3) return false;
    return true;
  }
  if (paso.tipo === "dote_estilo") {
    if (typeof valor === "string") return true;
    return (valor.trucos || []).length === (paso.opciones.find(o => o.id === valor.id)?.extra?.trucos || 0);
  }
  if (["subclase", "opcion"].includes(paso.tipo)) return typeof valor === "string";
  const necesarios = Math.min(paso.cantidad, paso.opciones.length);
  if (!necesarios) return true; // nothing left to pick (e.g. already proficient in every class skill)
  return Array.isArray(valor) && valor.length === necesarios;
}

// Levels from 2 up to the current one that still have choices to make.
export function nivelesPendientes(srd, hoja) {
  const nivel = hoja.identidad.nivel || 1;
  const res = [];
  for (let n = 2; n <= nivel; n++) {
    const hecho = hoja.elecciones.porNivel?.[n] || {};
    if (hecho._completo) continue;
    const pasos = pasosNivel(srd, { ...hoja, identidad: { ...hoja.identidad, nivel: n } }, n, hecho);
    if (pasos.some(p => p.clave && p.cantidad && !pasoCompleto(p, hecho[p.clave]))) res.push(n);
  }
  return res;
}

// Suggested picks for every step of level n.
export function sugerir(srd, hoja, n, valores = {}) {
  const clase = srd.clases[hoja.identidad.clase];
  const res = { ...valores };
  const car = caracteristicasFinales(hoja, srd);
  for (let vuelta = 0; vuelta < 2; vuelta++) { // twice: a subclass picked in the first pass adds steps
    for (const p of pasosNivel(srd, hoja, n, res)) {
      if (!p.clave || pasoCompleto(p, res[p.clave])) continue;
      const ids = p.opciones.map(o => o.id);
      if (p.tipo === "subclase" || p.tipo === "opcion") res[p.clave] = ids[0];
      else if (p.tipo === "dote" || p.tipo === "dote_epica") {
        const id = p.recomendada && ids.includes(p.recomendada) ? p.recomendada : ids.includes("mejora_caracteristica") ? "mejora_caracteristica" : ids[0];
        const op = p.opciones.find(o => o.id === id);
        res[p.clave] = { id, mejoras: op?.mejora ? repartirMejora(op.mejora, clase, car) : {} };
      } else if (p.tipo === "dote_estilo") {
        const pref = ["defensa", "tiro_con_arco", "armas_grandes"].find(x => ids.includes(x)) || ids[0];
        res[p.clave] = pref;
      } else {
        const pref = [...(p.recomendadas || []), ...ids].filter(x => ids.includes(x));
        if (p.porNivel) {
          const elegidos = [];
          for (const [nv, k] of Object.entries(p.porNivel)) elegidos.push(...p.opciones.filter(o => o.nivel === Number(nv)).slice(0, k).map(o => o.id));
          res[p.clave] = elegidos;
        } else res[p.clave] = [...new Set(pref)].slice(0, Math.min(p.cantidad, ids.length));
      }
    }
  }
  return res;
}

function repartirMejora(mejora, clase, car) {
  const orden = (mejora.de || [...clase.principal, ...CARS.filter(c => !clase.principal.includes(c)).sort((a, b) => car[b].valor - car[a].valor)])
    .filter(c => car[c].valor < mejora.maximo);
  const res = {};
  let quedan = mejora.puntos;
  for (const c of orden) {
    if (!quedan) break;
    const n = Math.min(quedan, mejora.maxPorCar || quedan, mejora.maximo - car[c].valor);
    if (n > 0) { res[c] = n; quedan -= n; }
  }
  return res;
}

// Writes the picks for level n into a copy of the sheet and returns it.
export function aplicarNivel(srd, hoja, n, valores) {
  const h = structuredClone(hoja);
  h.elecciones.porNivel = h.elecciones.porNivel || {};
  const limpio = Object.fromEntries(Object.entries(valores).filter(([, v]) => v != null));
  h.elecciones.porNivel[n] = { ...limpio, _completo: true };
  const sumar = (lista, nuevos) => { h.elecciones[lista] = [...new Set([...(h.elecciones[lista] || []), ...(nuevos || [])])]; };
  sumar("trucos", valores.trucos);
  sumar("conjuros", valores.conjuros);
  sumar("libro", valores.libro);
  sumar("maestrias", valores.maestrias);
  for (const [k, v] of Object.entries(valores)) {
    if (k === "sabio_evocacion" && Array.isArray(v)) sumar("libro", v);
    if (v && typeof v === "object" && !Array.isArray(v) && Array.isArray(v.trucos) && k !== "dote") sumar("trucos", v.trucos);
  }
  return h;
}

export { NOMBRE_CAR };

// Playground (personal characters): back to level `nuevo`. The picks of the levels above go away, together with the
// spells, cantrips, spellbook entries and masteries they added; spent slots and uses reset.
export function bajarNivel(srd, hoja, nuevo) {
  const h = structuredClone(hoja);
  nuevo = Math.max(1, Math.min(h.identidad.nivel || 1, Math.floor(nuevo)));
  const porNivel = h.elecciones.porNivel || {};
  const quitar = { trucos: new Set(), conjuros: new Set(), libro: new Set(), maestrias: new Set() };
  for (const [n, v] of Object.entries(porNivel)) {
    if (Number(n) <= nuevo) continue;
    for (const k of Object.keys(quitar)) for (const x of v[k] || []) quitar[k].add(x);
    for (const [k, x] of Object.entries(v)) {
      if (k === "sabio_evocacion" && Array.isArray(x)) x.forEach(id => quitar.libro.add(id));
      if (x && typeof x === "object" && !Array.isArray(x) && Array.isArray(x.trucos) && k !== "dote") x.trucos.forEach(id => quitar.trucos.add(id));
    }
    delete porNivel[n];
  }
  for (const k of Object.keys(quitar)) h.elecciones[k] = (h.elecciones[k] || []).filter(x => !quitar[k].has(x));
  h.elecciones.porNivel = porNivel;
  h.identidad.nivel = nuevo;
  if (h.identidad.subclase && nuevo < 3) delete h.identidad.subclase;
  h.estado = h.estado || {};
  delete h.estado.espaciosExtra;
  h.estado.espaciosUsados = [];
  h.estado.usos = {};
  return h; // HP are clamped by the caller with the rules engine (calcular)
}
