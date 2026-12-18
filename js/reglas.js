// Rules engine: builds a level-1 character automatically and computes every derived value of a sheet.
// A sheet ("hoja") stores choices and state only; everything else is calculated here.

import { registrarPropios } from "./objetosPropios.js?v=202612172250";
import { efectosDeRasgos } from "./efectos.js?v=202612172250";
import { ocupacion, efectosActivos, defDe, esDosManos, dadoVersatil, municionDe, MAX_SINTONIZADOS } from "./equipo.js?v=202612172250";

export const CARS = ["fue", "des", "con", "int", "sab", "car"];
export const mod = (valor) => Math.floor((valor - 10) / 2);
export const conSigno = (n) => (n >= 0 ? `+${n}` : `${n}`);

const IDIOMA_ESPECIE = { enano: "Enano", elfo: "Élfico", gnomo: "Gnómico", goliat: "Gigante", mediano: "Mediano", orco: "Orco", draconido: "Dracónico" };

// Preferred picks for Magic Initiate, by spell list.
const INICIADO = {
  Cleric: { trucos: ["guidance", "sacred-flame", "thaumaturgy", "spare-the-dying", "light", "resistance"], conjuros: ["bless", "cure-wounds", "healing-word", "shield-of-faith", "guiding-bolt"] },
  Wizard: { trucos: ["fire-bolt", "mage-hand", "light", "prestidigitation", "minor-illusion", "ray-of-frost"], conjuros: ["shield", "mage-armor", "magic-missile", "find-familiar", "detect-magic"] },
  Druid: { trucos: ["guidance", "produce-flame", "druidcraft", "shillelagh", "resistance"], conjuros: ["goodberry", "cure-wounds", "healing-word", "entangle", "faerie-fire"] }
};
const LISTA_A_CLASE = { Cleric: "clerigo", Wizard: "mago", Druid: "druida", Bard: "bardo", Sorcerer: "hechicero", Warlock: "brujo", Paladin: "paladin", Ranger: "explorador" };

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------

export function conjurosDeLista(srd, listaEn, nivel) {
  const claseId = LISTA_A_CLASE[listaEn];
  return srd.listaConjuros.filter(c => c.nivel === nivel && c.clases.includes(claseId));
}

function elegir(cantidad, preferidos, disponibles, excluir = new Set()) {
  const res = [];
  for (const x of [...preferidos, ...disponibles]) {
    if (res.length >= cantidad) break;
    if (!excluir.has(x) && !res.includes(x) && disponibles.includes(x)) res.push(x);
  }
  return res;
}

function ordenPrioridad(clase) {
  return [...CARS].sort((a, b) => clase.matriz[b] - clase.matriz[a]);
}

export function opcionesEspecie(especie, eleccionesEspecie = {}) {
  // Returns the selected option object for each choice that has option objects.
  const sel = {};
  for (const el of especie.elecciones || []) {
    if (Array.isArray(el.opciones) && typeof el.opciones[0] === "object") {
      sel[el.id] = el.opciones.find(o => o.id === eleccionesEspecie[el.id]) || null;
    }
  }
  return sel;
}

// ---------------------------------------------------------------------------------------------
// Automatic build
// ---------------------------------------------------------------------------------------------

export function bonosAutomaticos(clase, trasfondo) {
  const orden = ordenPrioridad(clase).filter(c => trasfondo.caracteristicas.includes(c));
  return { [orden[0]]: 2, [orden[1]]: 1 };
}

export function construirAutomatico(srd, { clase: claseId, especie: especieId, trasfondo: trasfondoId, eleccionesEspecie: elegidas = {} }) {
  const clase = srd.clases[claseId];
  const especie = srd.especies[especieId];
  const trasfondo = srd.trasfondos[trasfondoId];
  const habilidadesIds = srd.listaHabilidades.map(h => h.id);

  // Species choices: recommended defaults
  const eleccionesEspecie = {};
  for (const el of especie.elecciones || []) {
    if (elegidas[el.id] && el.tipo !== "habilidad" && el.tipo !== "dote_origen") {
      eleccionesEspecie[el.id] = elegidas[el.id];
    } else if (el.tipo === "caracteristica") {
      const magia = clase.conjuros?.caracteristica;
      eleccionesEspecie[el.id] = el.opciones.includes(magia) ? magia : el.opciones.reduce((a, b) => clase.matriz[b] > clase.matriz[a] ? b : a);
    } else if (el.tipo === "habilidad" || el.tipo === "dote_origen") {
      eleccionesEspecie[el.id] = null; // resolved below once other skills are known
    } else {
      eleccionesEspecie[el.id] = el.recomendada || el.opciones?.[0]?.id;
    }
  }

  // Skills: background first, then species choices with a short list (e.g. Elf), then class picks,
  // then species choices open to any skill (e.g. Human)
  const tengo = new Set(trasfondo.habilidades);
  const listaClase = clase.habilidades.de === "todas" ? habilidadesIds : clase.habilidades.de;
  const preferidasExtra = [...(clase.habilidades.recomendadas || []), ...listaClase, "percepcion", "perspicacia", "sigilo", "atletismo", "persuasion", "investigacion", ...habilidadesIds];
  const eleccionesHabilidad = (especie.elecciones || []).filter(el => el.tipo === "habilidad");
  const resolverHabilidadEspecie = (el) => {
    const opciones = el.opciones === "todas" ? habilidadesIds : el.opciones;
    const pick = elegir(1, el.recomendada ? [el.recomendada, ...preferidasExtra] : preferidasExtra, opciones, tengo)[0] || opciones[0];
    eleccionesEspecie[el.id] = pick;
    tengo.add(pick);
  };
  eleccionesHabilidad.filter(el => el.opciones !== "todas").forEach(resolverHabilidadEspecie);
  const habilidadesClase = elegir(clase.habilidades.elegir, clase.habilidades.recomendadas || [], listaClase, tengo);
  habilidadesClase.forEach(h => tengo.add(h));
  eleccionesHabilidad.filter(el => el.opciones === "todas").forEach(resolverHabilidadEspecie);

  // Feats
  const dotes = [];
  const caracteristicaMagia = (lista) => {
    const propia = clase.conjuros?.caracteristica;
    if (["int", "sab", "car"].includes(propia)) return propia;
    return ["int", "sab", "car"].reduce((a, b) => clase.matriz[b] > clase.matriz[a] ? b : a);
  };
  const trucosClase = [];
  const conjurosClase = [];
  const libro = [];

  // Class spells
  if (clase.conjuros) {
    const cj = clase.conjuros;
    let nTrucos = clase.progresion.trucos?.[0] || 0;
    const nPreparados = clase.progresion.preparados?.[0] || 0;
    const ordenElegida = clase.elecciones?.find(e => e.id === "orden_divina" || e.id === "orden_primigenia");
    if (ordenElegida) {
      const op = ordenElegida.opciones.find(o => o.id === ordenElegida.recomendada);
      if (op?.efectos?.some(e => e.tipo === "trucos_extra")) nTrucos += 1;
    }
    const trucosLista = conjurosDeLista(srd, cj.lista, 0).map(c => c.id);
    trucosClase.push(...elegir(nTrucos, cj.recomendados.trucos || [], trucosLista));
    const nivel1Lista = conjurosDeLista(srd, cj.lista, 1).map(c => c.id);
    if (cj.tipo === "libro") {
      libro.push(...elegir(cj.libroInicial || 6, cj.recomendados.libro || [], nivel1Lista));
      conjurosClase.push(...elegir(nPreparados, cj.recomendados.nivel1 || [], libro));
    } else {
      conjurosClase.push(...elegir(nPreparados, cj.recomendados.nivel1 || [], nivel1Lista));
    }
  }

  // Background feat
  const doteTrasfondo = trasfondo.dote;
  const conocidos = new Set([...trucosClase, ...conjurosClase]);
  for (const el of especie.elecciones || []) {
    const op = Array.isArray(el.opciones) && typeof el.opciones[0] === "object" ? el.opciones.find(o => o.id === eleccionesEspecie[el.id]) : null;
    (op?.trucos || []).forEach(t => conocidos.add(t));
  }
  especie.rasgos.forEach(r => (r.trucos || []).forEach(t => conocidos.add(t)));
  const crearDote = (id, origen, lista) => {
    const d = { id, origen };
    if (id === "iniciado_en_la_magia") {
      const pref = INICIADO[lista] || INICIADO.Wizard;
      d.lista = lista;
      d.caracteristica = caracteristicaMagia(lista);
      d.trucos = elegir(2, pref.trucos, conjurosDeLista(srd, lista, 0).map(c => c.id), conocidos);
      d.conjuro = elegir(1, pref.conjuros, conjurosDeLista(srd, lista, 1).map(c => c.id), conocidos)[0];
      d.trucos.forEach(t => conocidos.add(t));
    }
    if (id === "habilidoso") {
      d.habilidades = elegir(3, preferidasExtra, habilidadesIds, tengo);
      d.habilidades.forEach(h => tengo.add(h));
    }
    return d;
  };
  dotes.push(crearDote(doteTrasfondo.id, "trasfondo", doteTrasfondo.lista));
  for (const el of especie.elecciones || []) {
    if (el.tipo === "dote_origen") {
      const idDote = el.recomendada === "habilidoso" && doteTrasfondo.id === "habilidoso" ? "alerta" : el.recomendada;
      eleccionesEspecie[el.id] = idDote;
      dotes.push(crearDote(idDote, "especie", "Wizard"));
    }
  }

  // Class choices
  const eleccionesClase = {};
  for (const el of clase.elecciones || []) {
    if (el.tipo === "pericia") {
      eleccionesClase[el.id] = elegir(el.cantidad, el.recomendada, [...tengo]);
    } else if (el.tipo === "dote_estilo") {
      eleccionesClase[el.id] = el.recomendada;
      dotes.push({ id: el.recomendada, origen: "clase" });
    } else {
      eleccionesClase[el.id] = el.recomendada;
    }
  }

  // Tools
  const herramientas = [];
  for (const h of clase.herramientas || []) {
    if (h.fija) herramientas.push(h.fija);
    else herramientas.push(...(h.recomendadas || []).slice(0, h.elegir));
  }
  const ht = trasfondo.herramienta;
  if (typeof ht === "string") { if (!herramientas.includes(ht)) herramientas.push(ht); }
  else if (ht?.recomendada) herramientas.push(ht.recomendada);

  // Languages: Common + two more (+ Thieves' Cant and one more for Rogues)
  const idiomas = ["Común"];
  const propio = IDIOMA_ESPECIE[especieId];
  for (const i of [propio, "Élfico", "Enano", "Mediano", "Dracónico", "Gnómico"].filter(Boolean)) {
    if (idiomas.length >= 3) break;
    if (!idiomas.includes(i)) idiomas.push(i);
  }
  if (claseId === "picaro") {
    idiomas.push("Jerga de ladrones");
    idiomas.push(["Orco", "Goblin", "Gigante"].find(i => !idiomas.includes(i)));
  }

  // Equipment: package A of class and background
  const objetos = [];
  const agregar = ([id, cantidad]) => {
    const ya = objetos.find(o => o.id === id);
    if (ya) ya.cantidad += cantidad; else objetos.push({ id, cantidad, equipado: false });
  };
  clase.equipo.A.objetos.forEach(agregar);
  trasfondo.equipo.A.objetos.forEach(agregar);
  const oro = clase.equipo.A.oro + trasfondo.equipo.A.oro;

  const hoja = {
    version: 1,
    identidad: {
      clase: claseId, nivel: 1, subclase: null,
      especie: especieId, eleccionesEspecie, tamano: especie.tamano[0],
      trasfondo: trasfondoId, bonosTrasfondo: bonosAutomaticos(clase, trasfondo),
      alineamiento: ""
    },
    caracteristicas: { ...clase.matriz },
    metodoCaracteristicas: "matriz",
    elecciones: {
      habilidadesClase, clase: eleccionesClase, dotes, herramientas, idiomas,
      trucos: trucosClase, conjuros: conjurosClase, libro,
      maestrias: clase.maestriasRecomendadas ? [...clase.maestriasRecomendadas] : [],
      equipoClase: "A", equipoTrasfondo: "A"
    },
    ajustes: {},
    estado: { pg: null, pgTemp: 0, espaciosUsados: [], usos: {}, condiciones: [], inspiracion: especieId === "humano" },
    inventario: { objetos, oro },
    rasgosPropios: [],
    historia: { nombre: "", trasfondo: "", personalidad: "", apariencia: "", notas: "" }
  };
  equiparAutomatico(srd, hoja);
  hoja.estado.pg = calcular(srd, hoja).pgMax;
  return hoja;
}

// Equips the best armor the character can wear, a shield if it fits, and the main weapon.
export function equiparAutomatico(srd, hoja) {
  const comp = competencias(srd, hoja);
  const items = hoja.inventario.objetos.map(o => ({ o, d: srd.objetos[o.id] })).filter(x => x.d);
  items.forEach(x => { x.o.equipado = false; });
  const armaduras = items.filter(x => x.d.tipo === "armadura" && x.d.categoria !== "escudo" && comp.armaduras.includes(x.d.categoria));
  if (armaduras.length) {
    armaduras.sort((a, b) => b.d.caBase - a.d.caBase);
    armaduras[0].o.equipado = true;
  }
  const armas = items.filter(x => x.d.tipo === "arma");
  const principal = armas[0];
  if (principal) principal.o.equipado = true;
  const dosManos = principal?.d.propiedades.some(p => p.startsWith("a dos manos"));
  const escudo = items.find(x => x.d.categoria === "escudo" && comp.armaduras.includes("escudo"));
  if (escudo && !dosManos) escudo.o.equipado = true;
  // other weapons (e.g. a backup bow) stay in the pack: only two hands
  if (!escudo || dosManos) {
    const segunda = armas.slice(1).find(x => !esDosManos(x.d) && !dosManos && x.d.propiedades.includes("ligera"));
    if (segunda && !(escudo && !dosManos)) segunda.o.equipado = true;
  }
}

// A sheet may use a species or background that isn't in the SRD (imported characters, homebrew): identidad.especie =
// "propia" + identidad.especiePropia { nombre, tamano, velocidad, vision }, identidad.trasfondo = "propio" +
// identidad.trasfondoPropio { nombre, habilidades, herramienta }. Their traits go in rasgosPropios.
export function especieDe(srd, hoja) {
  const id = hoja.identidad.especie;
  if (srd.especies[id]) return srd.especies[id];
  const p = hoja.identidad.especiePropia || {};
  return { id: "propia", nombre: p.nombre || "Especie propia", tamano: [p.tamano || hoja.identidad.tamano || "mediano"],
    velocidad: Number(p.velocidad) || 30, vision: Number(p.vision) || 0, rasgos: [], elecciones: [], resumen: p.resumen || "" };
}
export function trasfondoDe(srd, hoja) {
  const id = hoja.identidad.trasfondo;
  if (srd.trasfondos[id]) return srd.trasfondos[id];
  const p = hoja.identidad.trasfondoPropio || {};
  const vacio = { objetos: [], oro: 0 };
  return { id: "propio", nombre: p.nombre || "Trasfondo propio", resumen: p.resumen || "", habilidades: p.habilidades || [],
    herramienta: p.herramienta || null, caracteristicas: [], dote: null, equipo: { A: vacio, B: vacio } };
}

// Changes the starting equipment package and rebuilds the inventory.
export function cambiarPaquete(srd, hoja, cual, opcion) {
  const clase = srd.clases[hoja.identidad.clase];
  const trasfondo = trasfondoDe(srd, hoja);
  hoja.elecciones[cual === "clase" ? "equipoClase" : "equipoTrasfondo"] = opcion;
  const pc = clase.equipo[hoja.elecciones.equipoClase];
  const pt = trasfondo.equipo[hoja.elecciones.equipoTrasfondo];
  const objetos = [];
  for (const [id, cantidad] of [...pc.objetos, ...pt.objetos]) {
    const ya = objetos.find(o => o.id === id);
    if (ya) ya.cantidad += cantidad; else objetos.push({ id, cantidad, equipado: false });
  }
  hoja.inventario = { objetos, oro: pc.oro + pt.oro };
  equiparAutomatico(srd, hoja);
}

// ---------------------------------------------------------------------------------------------
// Derived values
// ---------------------------------------------------------------------------------------------

// Subclass chosen at level 3 (SRD subclasses live in the class; homebrew ones can be passed in srd.subclasesExtra).
export function subclaseDe(srd, hoja) {
  // Chosen by the player in the level-up assistant (porNivel), or set by the DM in identidad.subclase.
  const id = hoja.identidad.subclase || Object.values(hoja.elecciones?.porNivel || {}).find(e => e.subclase)?.subclase;
  if (!id) return null;
  const clase = srd.clases[hoja.identidad.clase];
  return (clase.subclases || []).find(s => s.id === id) || (srd.subclasesExtra?.[hoja.identidad.clase] || []).find(s => s.id === id) || null;
}

// Level-up choices made so far: [{ nivel, def, valor }] where def is the "alSubir" entry and valor what was chosen.
// Choices live in hoja.elecciones.porNivel[nivel][def.id || def.tipo].
export function decisiones(srd, hoja) {
  const nivel = hoja.identidad.nivel || 1;
  const clase = srd.clases[hoja.identidad.clase];
  const sub = subclaseDe(srd, hoja);
  const pn = hoja.elecciones?.porNivel || {};
  const res = [];
  for (const def of [...(clase.alSubir || []), ...(sub?.alSubir || [])]) {
    if (typeof def.nivel !== "number" || def.nivel > nivel) continue;
    const valor = pn[def.nivel]?.[def.id || def.tipo];
    if (valor != null) res.push({ nivel: def.nivel, def, valor });
  }
  // Choices that come from a progression column (new invocations) are stored under their own key.
  for (const [n, e] of Object.entries(pn)) {
    if (Number(n) <= nivel && Array.isArray(e.invocaciones)) res.push({ nivel: Number(n), def: { tipo: "catalogo", catalogo: "invocaciones" }, valor: e.invocaciones });
  }
  return res;
}

// Every feat the character has: origin feats from creation plus feats chosen when levelling up.
export function dotesDe(srd, hoja) {
  const res = [...(hoja.elecciones.dotes || [])];
  for (const { nivel, def, valor } of decisiones(srd, hoja)) {
    if ((def.tipo === "dote" || def.tipo === "dote_epica") && valor.id) res.push({ ...valor, origen: "nivel", nivel });
    if (def.tipo === "dote_estilo" && typeof valor === "string" && srd.dotes[valor]) res.push({ id: valor, origen: "clase", nivel });
  }
  return res;
}

// Value of a progression column at the character's level.
function valorProgresion(clase, clave, nivel) {
  return clase.progresion?.[clave]?.[nivel - 1];
}

// Fills {placeholders} in a feature text with the values for this level.
function rellenar(texto, clase, nivel) {
  return (texto || "").replace(/\{(\w+)\}/g, (todo, k) => {
    if (k === "nivel") return nivel;
    if (k === "5xnivel") return 5 * nivel;
    const v = valorProgresion(clase, k, nivel);
    return v == null ? todo : v;
  });
}

function efectosElegidos(srd, hoja) {
  const clase = srd.clases[hoja.identidad.clase];
  const nivel = hoja.identidad.nivel || 1;
  const sub = subclaseDe(srd, hoja);
  const efectos = [];
  const delNivel = (lista) => (lista || []).filter(e => !e.nivel || e.nivel <= nivel);
  for (const el of clase.elecciones || []) {
    const op = el.opciones?.find(o => o.id === hoja.elecciones.clase?.[el.id]);
    if (op?.efectos) efectos.push(...op.efectos);
  }
  for (const r of clase.rasgos) if (r.efectos && (r.nivel || 1) <= nivel) efectos.push(...delNivel(r.efectos));
  for (const r of sub?.rasgos || []) if (r.efectos && (r.nivel || 1) <= nivel) efectos.push(...delNivel(r.efectos));
  for (const { def, valor } of decisiones(srd, hoja)) {
    if (def.tipo === "opcion") efectos.push(...(def.opciones.find(o => o.id === valor)?.efectos || []));
  }
  for (const d of dotesDe(srd, hoja)) {
    const dote = srd.dotes[d.id];
    if (dote?.efectos) efectos.push(...dote.efectos);
  }
  const especie = especieDe(srd, hoja);
  for (const r of especie.rasgos) if (r.efectos) efectos.push(...r.efectos);
  return efectos;
}

export function competencias(srd, hoja) {
  const clase = srd.clases[hoja.identidad.clase];
  const armas = new Set(clase.armas);
  const armaduras = new Set(clase.armaduras);
  for (const e of efectosElegidos(srd, hoja)) {
    if (e.tipo === "competencia_armas") armas.add(e.valor);
    if (e.tipo === "armadura") armaduras.add(e.valor);
  }
  return { armas: [...armas], armaduras: [...armaduras] };
}

export function competenteConArma(comp, arma) {
  if (comp.armas.includes(arma.categoria === "sencilla" ? "sencillas" : "marciales")) return true;
  if (arma.categoria !== "marcial") return false;
  const ligera = arma.propiedades.includes("ligera");
  const sutil = arma.propiedades.includes("sutil");
  if (comp.armas.includes("marciales_ligeras") && ligera && arma.alcance === "cuerpo a cuerpo") return true;
  if (comp.armas.includes("marciales_sutiles_o_ligeras") && (ligera || sutil)) return true;
  return false;
}

// Final ability scores: base + background bonus, then feat increases chosen when levelling up (each capped at
// its feat's maximum), then class capstones (Primal Champion, Body and Mind). A DM-forced value wins over all.
export function caracteristicasFinales(hoja, srd = null) {
  const res = {};
  const subidas = [];
  if (srd) {
    for (const d of dotesDe(srd, hoja)) {
      const maximo = srd.dotes[d.id]?.mejora?.maximo || 20;
      for (const [c, n] of Object.entries(d.mejoras || {})) subidas.push({ c, n: Number(n) || 0, maximo });
    }
    for (const e of efectosElegidos(srd, hoja)) if (e.tipo === "mejora_car") subidas.push({ c: e.car, n: e.valor, maximo: e.maximo || 20 });
  }
  for (const c of CARS) {
    const base = Number(hoja.caracteristicas[c]) || 10;
    const bono = hoja.identidad.bonosTrasfondo?.[c] || 0;
    let calculado = base + bono;
    for (const s of subidas) if (s.c === c) calculado = Math.max(calculado, Math.min(s.maximo, calculado + s.n));
    const ajuste = hoja.ajustes?.[`car.${c}`];
    const valor = ajuste ?? calculado;
    res[c] = { base, bono, subidas: calculado - base - bono, valor, mod: mod(valor), ajustado: ajuste != null };
  }
  return res;
}

// Weight of one unit of an object in pounds (custom objects carry their own `peso`).
export function pesoObjeto(srd, o) {
  if (o.peso != null) return Number(o.peso) || 0;
  return Number(defDe(srd, o)?.peso ?? srd.objetos[o.id]?.peso ?? 0) || 0;
}

// Carrying (SRD 5.2.1): capacity = STR × 15 lb for Small/Medium (×0.5 Tiny, ×2 Large…; Goliaths count one size larger).
// Campaign rule `carga`: "libre" (not counted), "srd" (over capacity: Speed 5 ft) or "detallada" (optional tiers:
// over STR×5 −10 ft, over STR×10 −20 ft and Disadvantage on STR/DEX/CON tests). Objects inside a magic container
// (Bag of Holding…) don't count; the container's own weight does.
function calcularCarga(srd, hoja, car, especie, magicos, reglas) {
  const modo = reglas?.carga || "libre";
  const objetos = hoja.inventario?.objetos || [];
  const capacidadDe = Object.fromEntries(objetos.filter(o => (srd.objetos[o.id]?.efectos || []).some(e => e.tipo === "contenedor"))
    .map(o => [o.id, srd.objetos[o.id].efectos.find(e => e.tipo === "contenedor").capacidad]));
  let peso = 0;
  const dentro = {};
  for (const o of objetos) {
    const w = pesoObjeto(srd, o) * (o.cantidad || 0);
    if (o.contenedor && capacidadDe[o.contenedor] != null) { dentro[o.contenedor] = (dentro[o.contenedor] || 0) + w; continue; }
    peso += w;
  }
  if (reglas?.pesoMonedas) peso += (hoja.inventario?.oro || 0) / 50;
  peso = Math.round(peso * 10) / 10;
  const tam = { diminuto: 0.5, "pequeño": 1, mediano: 1, grande: 2, enorme: 4 }[hoja.identidad.tamano] ?? 1;
  const mult = tam * (especie.id === "goliat" ? 2 : 1);
  const fue = car.fue.valor;
  const capacidad = fue * 15 * mult;
  const ilimitado = modo === "libre" || !!hoja.ajustes?.cargaIlimitada;
  let nivel = "ok";
  if (peso > capacidad) nivel = "excedido";
  else if (modo === "detallada" && peso > fue * 10 * mult) nivel = "muy";
  else if (modo === "detallada" && peso > fue * 5 * mult) nivel = "cargado";
  return {
    modo, peso, capacidad, ilimitado, nivel: ilimitado ? "ok" : nivel,
    tramos: modo === "detallada" ? [fue * 5 * mult, fue * 10 * mult] : [],
    contenedores: Object.entries(capacidadDe).map(([id, cap]) => ({ id, nombre: srd.objetos[id].nombre, usado: Math.round((dentro[id] || 0) * 10) / 10, capacidad: cap }))
  };
}

// `reglas`: the campaign's rules ({ carga, pesoMonedas }); personal sheets use the SRD carrying rule as a guide.
export function calcular(srd, hoja, reglas = null) {
  registrarPropios(srd, hoja.inventario?.objetos);
  const clase = srd.clases[hoja.identidad.clase];
  const especie = especieDe(srd, hoja);
  const trasfondo = trasfondoDe(srd, hoja);
  const nivel = hoja.identidad.nivel || 1;
  const pb = srd.competencia[nivel - 1];
  const ajustes = hoja.ajustes || {};
  const car = caracteristicasFinales(hoja, srd);
  // Equipment: what is in each slot and the magic effects in play (they can set or raise ability scores)
  const ocup = ocupacion(srd, hoja);
  const { efectos: magicos, sintonizados } = efectosActivos(srd, hoja, ocup);
  // always-on numbers of homebrew traits (library feats, species, backgrounds, subclasses, DM traits) join the magic ones
  magicos.push(...efectosDeRasgos(hoja));
  const sumaMagica = (tipo) => magicos.filter(e => e.tipo === tipo).reduce((t, e) => t + (e.valor || 0), 0);
  for (const e of magicos) {
    const c = car[e.car];
    if (!c || c.ajustado) continue;
    if (e.tipo === "car_fija" && e.valor > c.valor) { c.valor = e.valor; c.magico = e.fuente; }
    if (e.tipo === "car_suma") { c.valor = Math.max(c.valor, Math.min(e.max || 30, c.valor + e.valor)); c.magico = e.fuente; }
    c.mod = mod(c.valor);
  }
  const m = (c) => car[c].mod;
  const efectos = efectosElegidos(srd, hoja);
  const sub = subclaseDe(srd, hoja);
  const elegidas = decisiones(srd, hoja);
  const dotes = dotesDe(srd, hoja);
  const elecEsp = hoja.identidad.eleccionesEspecie || {};
  const opEsp = opcionesEspecie(especie, elecEsp);
  const comp = competencias(srd, hoja);

  // Skills
  const competentes = new Set([...trasfondo.habilidades, ...(hoja.elecciones.habilidadesClase || [])]);
  for (const el of especie.elecciones || []) if (el.tipo === "habilidad" && elecEsp[el.id]) competentes.add(elecEsp[el.id]);
  for (const d of dotes) (d.habilidades || []).forEach(h => competentes.add(h));
  for (const { def, valor } of elegidas) if (def.tipo === "habilidad" && Array.isArray(valor)) valor.forEach(h => competentes.add(h));
  for (const e of magicos) if (e.tipo === "habilidad" && e.hab) competentes.add(e.hab);
  const pericia = new Set(hoja.elecciones.clase?.pericia || []);
  for (const { def, valor } of elegidas) if (def.tipo === "pericia" && Array.isArray(valor)) valor.forEach(h => pericia.add(h));
  const medioPb = efectos.some(e => e.tipo === "medio_competencia") ? Math.floor(pb / 2) : 0;
  const bonosHab = {};
  for (const e of efectos) {
    if (e.tipo === "bono_habilidad") for (const h of e.habilidades) bonosHab[h] = (bonosHab[h] || 0) + Math.max(1, m("sab"));
  }
  const habilidades = srd.listaHabilidades.map(h => {
    const esComp = competentes.has(h.id);
    const esPericia = esComp && pericia.has(h.id);
    let bono = m(h.caracteristica) + (esComp ? pb : medioPb) + (esPericia ? pb : 0) + (bonosHab[h.id] || 0) + sumaMagica("pruebas");
    const aj = ajustes[`hab.${h.id}`];
    return { ...h, competente: esComp, pericia: esPericia, bono: aj ?? bono, ajustado: aj != null };
  });

  // Saving throws
  const salvTodas = efectos.some(e => e.tipo === "salvaciones_todas");
  const salvExtra = new Set([...efectos.filter(e => e.tipo === "salvacion"), ...magicos.filter(e => e.tipo === "salvacion_comp")].map(e => e.car));
  const aura = efectos.filter(e => e.tipo === "salvaciones_bono").reduce((s, e) => s + Math.max(e.minimo || 0, m(e.car)), 0);
  const salvaciones = Object.fromEntries(CARS.map(c => {
    const esComp = salvTodas || salvExtra.has(c) || clase.salvaciones.includes(c);
    const aj = ajustes[`salv.${c}`];
    return [c, { competente: esComp, bono: aj ?? m(c) + (esComp ? pb : 0) + aura + sumaMagica("salvaciones"), ajustado: aj != null }];
  }));

  // Hit points
  const dado = clase.dadoGolpe;
  const enano = [...efectos, ...magicos].filter(e => e.tipo === "pg_por_nivel").reduce((s, e) => s + e.valor * nivel, 0);
  const extraPg = efectos.filter(e => e.tipo === "pg_extra").reduce((s, e) => s + (e.formula === "nivel" ? nivel : Number(e.valor) || 0), 0);
  const pgCalc = Math.max(1, dado + m("con") + (nivel - 1) * (Math.floor(dado / 2) + 1 + m("con")) + enano + extraPg);
  const pgMax = ajustes.pgMax ?? pgCalc;

  // Armor Class (only what is really in a slot counts: the body armor and a shield in a hand)
  const inv = (hoja.inventario?.objetos || []).map((o, i) => ({ ...o, i, d: defDe(srd, o), puesto: ocup.activos.has(i) })).filter(o => o.d);
  const armadura = inv.find(o => o.puesto && o.d.tipo === "armadura" && o.d.categoria !== "escudo");
  const escudo = inv.find(o => o.puesto && o.d.categoria === "escudo");
  const opcionesCa = [];
  if (armadura) {
    const d = armadura.d;
    const des = d.maxDes === 0 ? 0 : d.maxDes == null ? m("des") : Math.min(m("des"), d.maxDes);
    opcionesCa.push({ valor: d.caBase + des, detalle: `${d.nombre}` });
  } else {
    opcionesCa.push({ valor: 10 + m("des"), detalle: "Sin armadura" });
    for (const e of magicos) if (e.tipo === "ca_base") opcionesCa.push({ valor: e.valor + m("des"), detalle: e.fuente });
    for (const e of efectos) {
      if (e.tipo === "ca_base" && (e.permiteEscudo || !escudo)) {
        const partes = e.formula.split("+").slice(1);
        opcionesCa.push({ valor: 10 + partes.reduce((s, p) => s + m(p), 0), detalle: "Defensa sin armadura" });
      }
    }
  }
  let mejor = opcionesCa.reduce((a, b) => (b.valor > a.valor ? b : a));
  let caCalc = mejor.valor;
  const detallesCa = [mejor.detalle];
  if (escudo) { caCalc += 2; detallesCa.push("escudo +2"); }
  for (const e of efectos) {
    if (e.tipo === "ca" && (e.condicion !== "con_armadura" || armadura)) { caCalc += e.valor; detallesCa.push(`+${e.valor}`); }
  }
  for (const e of magicos) {
    if (e.tipo === "ca" || (e.tipo === "ca_sin_armadura" && !armadura && !escudo)) { caCalc += e.valor; detallesCa.push(`${e.fuente} +${e.valor}`); }
  }
  const ca = ajustes.ca ?? caCalc;

  // Speed, vision, initiative
  let velocidad = especie.velocidad;
  let vision = especie.vision;
  for (const op of Object.values(opEsp)) {
    if (op?.velocidad) velocidad = op.velocidad;
    if (op?.vision) vision = op.vision;
  }
  for (const e of efectos) {
    if (e.tipo !== "velocidad") continue;
    if (e.condicion === "sin_armadura_pesada" && armadura?.d.categoria === "pesada") continue;
    if (e.condicion === "sin_armadura_ni_escudo" && (armadura || escudo)) continue;
    velocidad += typeof e.valor === "string" && e.valor.startsWith("prog:") ? valorProgresion(clase, e.valor.slice(5), nivel) || 0 : e.valor;
  }
  // magic speed and senses; heavy armor without the Strength it asks for: −10 feet
  const sinPenalizacion = magicos.some(e => e.tipo === "sin_penalizacion_armadura");
  const fuerzaInsuficiente = armadura?.d.fuerzaMinima && car.fue.valor < armadura.d.fuerzaMinima && !sinPenalizacion;
  if (fuerzaInsuficiente && !magicos.some(e => e.tipo === "carga_sin_penalizacion")) velocidad -= 10;
  velocidad += sumaMagica("velocidad");
  for (const e of magicos) if (e.tipo === "velocidad_minima") velocidad = Math.max(velocidad, e.valor);
  for (const e of magicos) if (e.tipo === "vision") vision = e.fija ? Math.max(vision || 0, e.valor) : (vision || 0) + e.valor;
  let iniciativa = m("des") + sumaMagica("pruebas") + sumaMagica("iniciativa");
  let iniciativaComp = false;
  for (const e of efectos) if (e.tipo === "iniciativa" && e.valor === "competencia") { iniciativa += pb; iniciativaComp = true; }
  if (!iniciativaComp) iniciativa += medioPb;
  iniciativa = ajustes.iniciativa ?? iniciativa;
  const carga = calcularCarga(srd, hoja, car, especie, magicos, reglas);
  if (!magicos.some(e => e.tipo === "carga_sin_penalizacion")) {
    if (carga.nivel === "excedido") velocidad = Math.min(velocidad, 5);
    else if (carga.nivel === "muy") velocidad -= 20;
    else if (carga.nivel === "cargado") velocidad -= 10;
  }
  velocidad = Math.max(0, ajustes.velocidad ?? velocidad);

  // Attacks
  const estilos = new Set(dotes.map(d => d.id));
  const esMonje = clase.id === "monje";
  const dadoMonje = esMonje ? clase.progresion.dadoArtesMarciales[nivel - 1] : null;
  const ataques = inv.filter(o => o.d.tipo === "arma").map(o => {
    const a = o.d;
    const distancia = a.alcance === "a distancia";
    const sutil = a.propiedades.includes("sutil");
    const armaMonje = esMonje && !distancia && (a.categoria === "sencilla" || a.propiedades.includes("ligera"));
    const carAtaque = distancia ? "des" : (sutil || armaMonje) ? (m("des") > m("fue") ? "des" : "fue") : "fue";
    const competente = competenteConArma(comp, a);
    const bonoMagico = (a.magico?.efectos || []).filter(e => e.tipo === "ataque_dano").reduce((t, e) => t + e.valor, 0);
    let bono = m(carAtaque) + (competente ? pb : 0) + (distancia && estilos.has("tiro_con_arco") ? 2 : 0) + bonoMagico;
    let dadoDano = a.dano;
    if (armaMonje && dadoMonje && promedio(dadoMonje) > promedio(dadoDano)) dadoDano = dadoMonje;
    const versatil = dadoVersatil(a);
    const md = m(carAtaque) + bonoMagico;
    const texto = (dado, conMod = true) => `${dado}${conMod && md ? ` ${md > 0 ? "+" : "−"} ${Math.abs(md)}` : bonoMagico && !conMod ? ` + ${bonoMagico}` : ""}`;
    const enMano = o.puesto ? (ocup.slots.mano_principal === o.i ? "principal" : "secundaria") : null;
    const municion = municionDe(a);
    return {
      id: o.id, indice: o.i, nombre: a.nombre, bono, competente, equipado: o.puesto, enMano,
      dano: texto(dadoDano), danoDos: versatil ? texto(versatil) : null, aDosManos: !!(versatil && o.dosManos) || esDosManos(a),
      versatil: !!versatil, tipoDano: a.tipoDano, propiedades: a.propiedades, magico: !!a.magico,
      // SRD ammunition of its kind plus custom ammunition made for it (def.municion = "flecha"…)
      municion, municionQueda: municion ? hoja.inventario.objetos.filter(x => x.id === municion
        || (srd.objetos[x.id]?.municion && srd.objetos[x.id].municion === (/\((.+)\)/.exec((a.propiedades || []).find(p => p.startsWith("munición")) || "")?.[1])))
        .reduce((t, x) => t + (x.cantidad || 0), 0) : null,
      ligera: a.propiedades.includes("ligera") && !distancia,
      danoOtraMano: texto(dadoDano, estilos.has("dos_armas") || md < 0),
      maestria: (hoja.elecciones.maestrias || []).includes(a.baseId || o.id) ? a.maestria : null
    };
  });
  // two light weapons, one in each hand: the off-hand attack (Bonus Action) adds no positive modifier
  const principal = ataques.find(x => x.enMano === "principal");
  const secundaria = ataques.find(x => x.enMano === "secundaria" && x !== principal);
  const otraMano = principal?.ligera && secundaria?.ligera ? secundaria : null;
  if (otraMano) otraMano.otraMano = true;
  if (esMonje) {
    ataques.unshift({ id: "golpe", nombre: "Golpe sin armas", bono: Math.max(m("des"), m("fue")) + pb, competente: true, equipado: true,
      dano: (() => { const v = Math.max(m("des"), m("fue")); return `${dadoMonje}${v ? ` ${v > 0 ? "+" : "−"} ${Math.abs(v)}` : ""}`; })(), tipoDano: "contundente", propiedades: [], maestria: null });
  }

  // Magic
  const magia = { clase: null, otros: [] };
  if (clase.conjuros) {
    const cj = clase.conjuros;
    const c = cj.caracteristica;
    let espacios = [];
    if (clase.progresion.espacios) espacios = srd.espacios[clase.progresion.espacios][nivel - 1];
    if (clase.progresion.espaciosPacto) {
      espacios = [];
      espacios[clase.progresion.nivelPacto[nivel - 1] - 1] = clase.progresion.espaciosPacto[nivel - 1];
    }
    // Slots created with Font of Magic (sorcerer) last until the next long rest: estado.espaciosExtra[level - 1].
    const extra = hoja.estado?.espaciosExtra || [];
    if (extra.some(n => n > 0)) espacios = Array.from({ length: Math.max(espacios.length, extra.length) }, (_, k) => (espacios[k] || 0) + (extra[k] || 0));
    magia.clase = {
      caracteristica: c, cd: 8 + pb + m(c) + sumaMagica("cd_conjuro"), ataque: pb + m(c) + sumaMagica("ataque_conjuro"), espacios, pacto: !!clase.progresion.espaciosPacto,
      trucos: hoja.elecciones.trucos || [], preparados: hoja.elecciones.conjuros || [], libro: hoja.elecciones.libro || [],
      siempre: [...(cj.siemprePreparados || [])], grupos: []
    };
    for (const e of efectos) if (e.tipo === "conjuros_siempre") for (const id of e.conjuros) if (!magia.clase.siempre.includes(id)) magia.clase.siempre.push(id);
    for (const { def, valor } of elegidas) {
      if (def.tipo !== "conjuros_extra" || !Array.isArray(valor) || def.aLibro) continue;
      if (def.siemprePreparados) valor.forEach(id => { if (!magia.clase.siempre.includes(id)) magia.clase.siempre.push(id); });
      else {
        const g = magia.clase.grupos.find(x => x.id === def.id);
        if (g) g.conjuros.push(...valor);
        else magia.clase.grupos.push({ id: def.id, titulo: clase.rasgos.find(r => r.eleccion === def.id)?.nombre || "Conjuros extra", conjuros: [...valor],
          nota: def.usos ? "Cada uno se lanza una vez sin espacio por descanso largo." : "", gratis: !!def.usos, sinEspacios: !!def.usos && !!clase.progresion.espaciosPacto && (def.nivelConjuro || 0) > 5 });
      }
    }
    for (const { def, valor } of elegidas) {
      if (def.tipo === "dote_estilo" && valor?.trucos) magia.clase.trucos = [...new Set([...magia.clase.trucos, ...valor.trucos])];
    }
  }
  // species magic
  const trucosEspecie = [];
  const siempreEspecie = [];
  for (const op of Object.values(opEsp)) {
    if (op?.trucos) trucosEspecie.push(...op.trucos);
    if (op?.siempre) siempreEspecie.push(...op.siempre);
    if (op?.conjuros) for (const [nv, id] of Object.entries(op.conjuros)) if (nivel >= Number(nv)) siempreEspecie.push(id);
  }
  for (const r of especie.rasgos) if (r.trucos) trucosEspecie.push(...r.trucos);
  if (trucosEspecie.length || siempreEspecie.length) {
    const c = elecEsp.caracteristica_magia || "car";
    magia.otros.push({ fuente: especie.nombre, caracteristica: c, cd: 8 + pb + m(c), ataque: pb + m(c), trucos: trucosEspecie, conjuros: siempreEspecie, nota: "Los conjuros de especie se lanzan una vez sin espacio por descanso largo." });
  }
  for (const d of dotes) {
    if (d.id === "iniciado_en_la_magia") {
      const c = d.caracteristica || "int";
      magia.otros.push({ fuente: `${srd.dotes[d.id].nombre} (${{ Cleric: "clérigo", Wizard: "mago", Druid: "druida" }[d.lista] || d.lista})`, caracteristica: c, cd: 8 + pb + m(c), ataque: pb + m(c), trucos: d.trucos || [], conjuros: d.conjuro ? [d.conjuro] : [], nota: "El conjuro de nivel 1 se lanza una vez sin espacio por descanso largo." });
    }
  }

  // Traits list
  const usos = (u) => {
    if (u === "competencia") return pb;
    if (u === "car_min1") return Math.max(1, m("car"));
    if (u === "sab_min1") return Math.max(1, m("sab"));
    if (typeof u === "string" && u.startsWith("prog:")) return valorProgresion(clase, u.slice(5), nivel) || 0;
    return u;
  };
  const recargaDe = (r) => {
    let rec = r.recarga || null;
    for (const [nv, v] of Object.entries(r.recargaPorNivel || {})) if (nivel >= Number(nv)) rec = v;
    return rec;
  };
  const textoEleccion = (r) => {
    const d = elegidas.filter(x => (x.def.id || x.def.tipo) === r.eleccion);
    const partes = [];
    for (const { def, valor } of d) {
      if (def.tipo === "opcion") partes.push(def.opciones.find(o => o.id === valor)?.nombre);
      if (def.tipo === "pericia" || def.tipo === "habilidad") partes.push(...valor.map(h => srd.habilidades[h]?.nombre));
      if (def.tipo === "idiomas") partes.push(...valor);
      if (def.tipo === "conjuros_extra") partes.push(...valor.map(id => srd.conjuros[id]?.nombre || id));
      if (def.tipo === "dote_estilo") partes.push(typeof valor === "string" ? srd.dotes[valor]?.nombre : def.opcionesExtra?.find(o => o.id === valor.id)?.nombre);
    }
    const lista = partes.filter(Boolean);
    return lista.length ? ` Elegido: ${lista.join(", ")}.` : "";
  };
  const rasgos = [];
  for (const r of clase.rasgos.filter(r => (r.nivel || 1) <= nivel)) {
    let texto = rellenar(r.texto, clase, nivel);
    if (r.eleccion) {
      const el = clase.elecciones?.find(e => e.id === r.eleccion);
      const valor = hoja.elecciones.clase?.[r.eleccion];
      const op = el?.opciones?.find(o => o.id === valor);
      if (op) texto = `${op.nombre}: ${op.texto}`;
      if (el?.tipo === "dote_estilo" && srd.dotes[valor]) texto = `${srd.dotes[valor].nombre}: ${srd.dotes[valor].texto}`;
      if (el?.tipo === "pericia" && Array.isArray(valor)) texto += ` Elegidas: ${valor.map(h => srd.habilidades[h]?.nombre).join(", ")}.`;
      if (!el) texto += textoEleccion(r);
    }
    rasgos.push({ nombre: r.nombre, fuente: clase.nombre, nivel: r.nivel || 1, texto, usos: r.usos ? usos(r.usos) : null, recarga: recargaDe(r), reserva: r.reserva === "5xnivel" ? 5 * nivel : null, icono: r.icono || null });
  }
  for (const r of (sub?.rasgos || []).filter(r => (r.nivel || 1) <= nivel)) {
    const texto = rellenar(r.texto, clase, nivel) + (r.eleccion ? textoEleccion(r) : "");
    rasgos.push({ nombre: r.nombre, fuente: sub.nombre, nivel: r.nivel || 1, texto, usos: r.usos ? usos(r.usos) : null, recarga: recargaDe(r), reserva: null, icono: r.icono || null });
  }
  // Catalog picks (metamagic, invocations) show up as their own traits.
  const ALIAS = { pacto_del_tomo: "pacto_tomo" };
  const catalogo = (cat, id) => (clase.catalogos?.[cat] || []).find(o => o.id === (ALIAS[id] || id));
  const elegidosCat = [];
  if (hoja.elecciones.clase?.invocacion) elegidosCat.push(["invocaciones", hoja.elecciones.clase.invocacion]);
  for (const { def, valor } of elegidas) if (def.tipo === "catalogo" && Array.isArray(valor)) valor.forEach(id => elegidosCat.push([def.catalogo, id]));
  for (const [cat, id] of elegidosCat) {
    const o = catalogo(cat, id);
    if (o) rasgos.push({ nombre: o.nombre, fuente: cat === "metamagia" ? `Metamagia · ${o.coste} pt` : "Invocación", texto: o.texto, usos: null, recarga: null });
  }
  for (const r of especie.rasgos.filter(r => (r.nivel || 1) <= nivel)) {
    rasgos.push({ nombre: r.nombre, fuente: especie.nombre, texto: r.texto, usos: r.usos ? usos(r.usos) : null, recarga: r.recarga || null });
  }
  for (const [elId, op] of Object.entries(opEsp)) {
    if (op) rasgos.push({ nombre: op.nombre, fuente: especie.nombre, texto: op.texto || "", usos: null, recarga: null });
  }
  for (const d of dotes) {
    const dote = srd.dotes[d.id];
    if (!dote || (dote.categoria === "estilo" && !d.nivel)) continue;
    const mejoras = Object.entries(d.mejoras || {}).filter(([, n]) => n).map(([c, n]) => `${c.toUpperCase()} +${n}`).join(", ");
    rasgos.push({ nombre: dote.nombre, fuente: d.origen === "trasfondo" ? trasfondo.nombre : d.origen === "especie" ? especie.nombre : d.nivel ? `Dote · nivel ${d.nivel}` : "Dote",
      texto: dote.texto + (mejoras ? ` Elegido: ${mejoras}.` : ""), usos: null, recarga: null });
  }
  for (const r of hoja.rasgosPropios || []) rasgos.push({ ...r, fuente: r.fuente || "Personalizado", propio: true });

  // Resistances
  const resistencias = [];
  if (opEsp.ancestro) resistencias.push(opEsp.ancestro.dano);
  if (opEsp.legado?.resistencia) resistencias.push(opEsp.legado.resistencia);
  if (especie.id === "enano") resistencias.push("veneno");
  for (const e of [...efectos, ...magicos]) if (e.tipo === "resistencia" && !resistencias.includes(e.dano)) resistencias.push(e.dano);

  // Equipment warnings
  const avisosEquipo = [];
  if (armadura && !comp.armaduras.includes(armadura.d.categoria) && !(armadura.d.magico?.id === "m_elven_chain"))
    avisosEquipo.push(`Sin entrenamiento con ${armadura.d.nombre}: desventaja en pruebas, salvaciones y ataques de FUE y DES, y no puedes lanzar conjuros.`);
  if (escudo && !comp.armaduras.includes("escudo")) avisosEquipo.push("Sin entrenamiento con escudo: desventaja en pruebas, salvaciones y ataques de FUE y DES, y no puedes lanzar conjuros.");
  if (fuerzaInsuficiente) avisosEquipo.push(`${armadura.d.nombre} pide Fuerza ${armadura.d.fuerzaMinima}: tu velocidad baja 10 pies.`);
  if (sintonizados > MAX_SINTONIZADOS) avisosEquipo.push(`Tienes ${sintonizados} objetos sintonizados: solo funcionan ${MAX_SINTONIZADOS}.`);
  for (const i of ocup.conflictos) avisosEquipo.push(`${srd.objetos[hoja.inventario.objetos[i].id]?.nombre || "Un objeto"} no cabe en ninguna ranura libre: no cuenta como equipado.`);
  if (carga.nivel === "excedido") avisosEquipo.push(`Cargas ${carga.peso} lb y tu capacidad es ${carga.capacidad} lb: tu velocidad es como mucho 5 pies.`);
  if (carga.nivel === "muy") avisosEquipo.push("Muy cargado: −20 pies y desventaja en pruebas, salvaciones y ataques de FUE, DES y CON.");
  if (carga.nivel === "cargado") avisosEquipo.push("Cargado: −10 pies de velocidad.");
  for (const k of carga.contenedores) if (k.usado > k.capacidad) avisosEquipo.push(`${k.nombre} lleva ${k.usado} lb y aguanta ${k.capacidad} lb: se rompe si la sobrecargas.`);
  const desventajaSigilo = !!armadura?.d.desventajaSigilo && !sinPenalizacion;
  if (desventajaSigilo) { const h = habilidades.find(x => x.id === "sigilo"); if (h) h.desventaja = true; }

  const percepcion = habilidades.find(h => h.id === "percepcion").bono;
  return {
    nivel, competencia: pb, caracteristicas: car, habilidades, salvaciones, subclase: sub ? { id: sub.id, nombre: sub.nombre } : null,
    pgMax, pgCalculado: pgCalc, dadoGolpe: `d${dado}`, ca, caCalculada: caCalc, caDetalle: detallesCa.join(", "),
    velocidad, vision, iniciativa, percepcionPasiva: ajustes.percepcionPasiva ?? 10 + percepcion,
    ataques, magia, rasgos, resistencias,
    carga,
    equipo: { slots: ocup.slots, conflictos: ocup.conflictos, sintonizados, avisos: avisosEquipo, efectos: magicos, desventajaSigilo },
    competencias: {
      armas: comp.armas, armaduras: comp.armaduras,
      herramientas: hoja.elecciones.herramientas || [],
      idiomas: [...(hoja.elecciones.idiomas || []), ...elegidas.filter(x => x.def.tipo === "idiomas").flatMap(x => x.valor)]
    },
    tamano: hoja.identidad.tamano
  };
}

function promedio(dado) {
  const mm = /(\d+)d(\d+)/.exec(dado || "");
  return mm ? Number(mm[1]) * (Number(mm[2]) + 1) / 2 : Number(dado) || 0;
}

// Rolls 4d6 and drops the lowest, six times (the player may also type physical rolls in the builder).
export function tirarCaracteristicas() {
  const d6 = () => 1 + Math.floor(Math.random() * 6);
  return Array.from({ length: 6 }, () => {
    const tiradas = [d6(), d6(), d6(), d6()].sort((a, b) => a - b);
    return { tiradas, total: tiradas[1] + tiradas[2] + tiradas[3] };
  });
}

export function costoCompraPuntos(srd, caracteristicas) {
  const costos = srd.reglas.compraPuntos.costos;
  let total = 0;
  for (const c of CARS) {
    const v = caracteristicas[c];
    if (costos[v] == null) return null; // outside 8–15: not a point-buy array
    total += costos[v];
  }
  return total;
}
