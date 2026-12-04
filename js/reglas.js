// Rules engine: builds a level-1 character automatically and computes every derived value of a sheet.
// A sheet ("hoja") stores choices and state only; everything else is calculated here.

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
  // ranged backup (e.g. bows) stays available but not "equipped" so it doesn't change AC rules
  armas.slice(1).forEach(x => { if (x.d.alcance === "a distancia") x.o.equipado = true; });
}

// Changes the starting equipment package and rebuilds the inventory.
export function cambiarPaquete(srd, hoja, cual, opcion) {
  const clase = srd.clases[hoja.identidad.clase];
  const trasfondo = srd.trasfondos[hoja.identidad.trasfondo];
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

function efectosElegidos(srd, hoja) {
  const clase = srd.clases[hoja.identidad.clase];
  const efectos = [];
  for (const el of clase.elecciones || []) {
    const op = el.opciones?.find(o => o.id === hoja.elecciones.clase?.[el.id]);
    if (op?.efectos) efectos.push(...op.efectos);
  }
  for (const r of clase.rasgos) if (r.efectos) efectos.push(...r.efectos);
  for (const d of hoja.elecciones.dotes) {
    const dote = srd.dotes[d.id];
    if (dote?.efectos) efectos.push(...dote.efectos);
  }
  const especie = srd.especies[hoja.identidad.especie];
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

function competenteConArma(comp, arma) {
  if (comp.armas.includes(arma.categoria === "sencilla" ? "sencillas" : "marciales")) return true;
  if (arma.categoria !== "marcial") return false;
  const ligera = arma.propiedades.includes("ligera");
  const sutil = arma.propiedades.includes("sutil");
  if (comp.armas.includes("marciales_ligeras") && ligera && arma.alcance === "cuerpo a cuerpo") return true;
  if (comp.armas.includes("marciales_sutiles_o_ligeras") && (ligera || sutil)) return true;
  return false;
}

export function caracteristicasFinales(hoja) {
  const res = {};
  for (const c of CARS) {
    const base = Number(hoja.caracteristicas[c]) || 10;
    const bono = hoja.identidad.bonosTrasfondo?.[c] || 0;
    const ajuste = hoja.ajustes?.[`car.${c}`];
    const valor = ajuste ?? base + bono;
    res[c] = { base, bono, valor, mod: mod(valor), ajustado: ajuste != null };
  }
  return res;
}

export function calcular(srd, hoja) {
  const clase = srd.clases[hoja.identidad.clase];
  const especie = srd.especies[hoja.identidad.especie];
  const trasfondo = srd.trasfondos[hoja.identidad.trasfondo];
  const nivel = hoja.identidad.nivel || 1;
  const pb = srd.competencia[nivel - 1];
  const ajustes = hoja.ajustes || {};
  const car = caracteristicasFinales(hoja);
  const m = (c) => car[c].mod;
  const efectos = efectosElegidos(srd, hoja);
  const elecEsp = hoja.identidad.eleccionesEspecie || {};
  const opEsp = opcionesEspecie(especie, elecEsp);
  const comp = competencias(srd, hoja);

  // Skills
  const competentes = new Set([...trasfondo.habilidades, ...(hoja.elecciones.habilidadesClase || [])]);
  for (const el of especie.elecciones || []) if (el.tipo === "habilidad" && elecEsp[el.id]) competentes.add(elecEsp[el.id]);
  for (const d of hoja.elecciones.dotes) (d.habilidades || []).forEach(h => competentes.add(h));
  const pericia = new Set(hoja.elecciones.clase?.pericia || []);
  const bonosHab = {};
  for (const e of efectos) {
    if (e.tipo === "bono_habilidad") for (const h of e.habilidades) bonosHab[h] = (bonosHab[h] || 0) + Math.max(1, m("sab"));
  }
  const habilidades = srd.listaHabilidades.map(h => {
    const esComp = competentes.has(h.id);
    const esPericia = esComp && pericia.has(h.id);
    let bono = m(h.caracteristica) + (esComp ? pb : 0) + (esPericia ? pb : 0) + (bonosHab[h.id] || 0);
    const aj = ajustes[`hab.${h.id}`];
    return { ...h, competente: esComp, pericia: esPericia, bono: aj ?? bono, ajustado: aj != null };
  });

  // Saving throws
  const salvaciones = Object.fromEntries(CARS.map(c => {
    const esComp = clase.salvaciones.includes(c);
    const aj = ajustes[`salv.${c}`];
    return [c, { competente: esComp, bono: aj ?? m(c) + (esComp ? pb : 0), ajustado: aj != null }];
  }));

  // Hit points
  const dado = clase.dadoGolpe;
  const enano = efectos.filter(e => e.tipo === "pg_por_nivel").reduce((s, e) => s + e.valor * nivel, 0);
  const pgCalc = Math.max(1, dado + m("con") + (nivel - 1) * (Math.floor(dado / 2) + 1 + m("con")) + enano);
  const pgMax = ajustes.pgMax ?? pgCalc;

  // Armor Class
  const inv = (hoja.inventario?.objetos || []).map(o => ({ ...o, d: srd.objetos[o.id] })).filter(o => o.d);
  const armadura = inv.find(o => o.equipado && o.d.tipo === "armadura" && o.d.categoria !== "escudo");
  const escudo = inv.find(o => o.equipado && o.d.categoria === "escudo");
  const opcionesCa = [];
  if (armadura) {
    const d = armadura.d;
    const des = d.maxDes === 0 ? 0 : d.maxDes == null ? m("des") : Math.min(m("des"), d.maxDes);
    opcionesCa.push({ valor: d.caBase + des, detalle: `${d.nombre}` });
  } else {
    opcionesCa.push({ valor: 10 + m("des"), detalle: "Sin armadura" });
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
  const ca = ajustes.ca ?? caCalc;

  // Speed, vision, initiative
  let velocidad = especie.velocidad;
  let vision = especie.vision;
  for (const op of Object.values(opEsp)) {
    if (op?.velocidad) velocidad = op.velocidad;
    if (op?.vision) vision = op.vision;
  }
  let iniciativa = m("des");
  for (const e of efectos) if (e.tipo === "iniciativa" && e.valor === "competencia") iniciativa += pb;
  iniciativa = ajustes.iniciativa ?? iniciativa;
  velocidad = ajustes.velocidad ?? velocidad;

  // Attacks
  const estilos = new Set(hoja.elecciones.dotes.map(d => d.id));
  const esMonje = clase.id === "monje";
  const dadoMonje = esMonje ? clase.progresion.dadoArtesMarciales[nivel - 1] : null;
  const ataques = inv.filter(o => o.d.tipo === "arma").map(o => {
    const a = o.d;
    const distancia = a.alcance === "a distancia";
    const sutil = a.propiedades.includes("sutil");
    const armaMonje = esMonje && !distancia && (a.categoria === "sencilla" || a.propiedades.includes("ligera"));
    const carAtaque = distancia ? "des" : (sutil || armaMonje) ? (m("des") > m("fue") ? "des" : "fue") : "fue";
    const competente = competenteConArma(comp, a);
    let bono = m(carAtaque) + (competente ? pb : 0) + (distancia && estilos.has("tiro_con_arco") ? 2 : 0);
    let dadoDano = a.dano;
    if (armaMonje && dadoMonje && promedio(dadoMonje) > promedio(dadoDano)) dadoDano = dadoMonje;
    const md = m(carAtaque);
    return {
      id: o.id, nombre: a.nombre, bono, competente, equipado: o.equipado,
      dano: `${dadoDano}${md ? ` ${md > 0 ? "+" : "−"} ${Math.abs(md)}` : ""}`, tipoDano: a.tipoDano,
      propiedades: a.propiedades, maestria: (hoja.elecciones.maestrias || []).includes(o.id) ? a.maestria : null
    };
  });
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
    magia.clase = {
      caracteristica: c, cd: 8 + pb + m(c), ataque: pb + m(c), espacios, pacto: !!clase.progresion.espaciosPacto,
      trucos: hoja.elecciones.trucos || [], preparados: hoja.elecciones.conjuros || [], libro: hoja.elecciones.libro || [],
      siempre: [...(cj.siemprePreparados || [])]
    };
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
  for (const d of hoja.elecciones.dotes) {
    if (d.id === "iniciado_en_la_magia") {
      const c = d.caracteristica || "int";
      magia.otros.push({ fuente: `${srd.dotes[d.id].nombre} (${{ Cleric: "clérigo", Wizard: "mago", Druid: "druida" }[d.lista] || d.lista})`, caracteristica: c, cd: 8 + pb + m(c), ataque: pb + m(c), trucos: d.trucos || [], conjuros: d.conjuro ? [d.conjuro] : [], nota: "El conjuro de nivel 1 se lanza una vez sin espacio por descanso largo." });
    }
  }

  // Traits list
  const usos = (u) => u === "competencia" ? pb : u === "car_min1" ? Math.max(1, m("car")) : u;
  const rasgos = [];
  for (const r of clase.rasgos.filter(r => (r.nivel || 1) <= nivel)) {
    let texto = r.texto;
    if (r.eleccion) {
      const el = clase.elecciones?.find(e => e.id === r.eleccion);
      const valor = hoja.elecciones.clase?.[r.eleccion];
      const op = el?.opciones?.find(o => o.id === valor);
      if (op) texto = `${op.nombre}: ${op.texto}`;
      if (el?.tipo === "dote_estilo" && srd.dotes[valor]) texto = `${srd.dotes[valor].nombre}: ${srd.dotes[valor].texto}`;
      if (el?.tipo === "pericia" && Array.isArray(valor)) texto += ` Elegidas: ${valor.map(h => srd.habilidades[h]?.nombre).join(", ")}.`;
    }
    rasgos.push({ nombre: r.nombre, fuente: clase.nombre, texto, usos: r.usos ? usos(r.usos) : null, recarga: r.recarga || null, reserva: r.reserva === "5xnivel" ? 5 * nivel : null });
  }
  for (const r of especie.rasgos.filter(r => (r.nivel || 1) <= nivel)) {
    rasgos.push({ nombre: r.nombre, fuente: especie.nombre, texto: r.texto, usos: r.usos ? usos(r.usos) : null, recarga: r.recarga || null });
  }
  for (const [elId, op] of Object.entries(opEsp)) {
    if (op) rasgos.push({ nombre: op.nombre, fuente: especie.nombre, texto: op.texto || "", usos: null, recarga: null });
  }
  for (const d of hoja.elecciones.dotes) {
    const dote = srd.dotes[d.id];
    if (!dote || dote.categoria === "estilo") continue;
    rasgos.push({ nombre: dote.nombre, fuente: d.origen === "trasfondo" ? trasfondo.nombre : d.origen === "especie" ? especie.nombre : "Dote", texto: dote.texto, usos: null, recarga: null });
  }
  for (const r of hoja.rasgosPropios || []) rasgos.push({ ...r, fuente: r.fuente || "Personalizado", propio: true });

  // Resistances
  const resistencias = [];
  if (opEsp.ancestro) resistencias.push(opEsp.ancestro.dano);
  if (opEsp.legado?.resistencia) resistencias.push(opEsp.legado.resistencia);
  if (especie.id === "enano") resistencias.push("veneno");

  const percepcion = habilidades.find(h => h.id === "percepcion").bono;
  return {
    nivel, competencia: pb, caracteristicas: car, habilidades, salvaciones,
    pgMax, pgCalculado: pgCalc, dadoGolpe: `d${dado}`, ca, caCalculada: caCalc, caDetalle: detallesCa.join(", "),
    velocidad, vision, iniciativa, percepcionPasiva: ajustes.percepcionPasiva ?? 10 + percepcion,
    ataques, magia, rasgos, resistencias,
    competencias: {
      armas: comp.armas, armaduras: comp.armaduras,
      herramientas: hoja.elecciones.herramientas || [], idiomas: hoja.elecciones.idiomas || []
    },
    tamano: hoja.identidad.tamano
  };
}

function promedio(dado) {
  const mm = /(\d+)d(\d+)/.exec(dado || "");
  return mm ? Number(mm[1]) * (Number(mm[2]) + 1) / 2 : Number(dado) || 0;
}

// Rolls 4d6 and drops the lowest, six times.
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
