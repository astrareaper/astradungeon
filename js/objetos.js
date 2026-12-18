// Object information for cards and catalogs (pure): what each object is, its key line, the chips that explain
// weapon properties and masteries, and the "para ti" lines (proficiency, what it changes on a given sheet, weight).
// Used by the inventory, the Equipo tab and the catalogs (rewards, adding to a sheet, trade, convoy).
// The texts are AstraDungeon's own short summaries of the SRD 5.2.1 rules.
import { calcular, competenteConArma, pesoObjeto, conSigno } from "./reglas.js?v=202612180009";
import { registrarPropio } from "./objetosPropios.js?v=202612180009";
import { defDe, ranurasPara, equipar, NOMBRE_RANURA, MAX_SINTONIZADOS } from "./equipo.js?v=202612180009";

// Weapon properties, keyed by the start of the property text in equipo.json ("versátil (1d8)", "munición 80/320 (flecha)"…).
export const PROPIEDADES = {
  "ligera": "Si atacas con un arma ligera en una mano, puedes hacer un ataque extra como acción adicional con otra arma ligera en la otra mano. Ese ataque extra no suma tu modificador al daño (salvo que sea negativo).",
  "sutil": "Para el ataque y el daño usas Fuerza o Destreza, la que prefieras.",
  "versátil": "Se puede usar con una mano o con las dos. A dos manos hace el daño que aparece entre paréntesis.",
  "a dos manos": "Necesitas las dos manos para atacar con ella.",
  "arrojadiza": "Puedes lanzarla para hacer un ataque a distancia con la misma característica que usas cuerpo a cuerpo. Primer número: alcance normal; segundo: alcance máximo, con desventaja.",
  "munición": "Cada ataque gasta una pieza de la munición indicada. Primer número: alcance normal; segundo: alcance máximo, con desventaja. Tras el combate puedes recuperar la mitad de lo gastado si dedicas un minuto a buscar.",
  "carga": "Recargarla lleva tiempo: solo disparas una vez por acción, acción adicional o reacción, aunque tengas más ataques.",
  "alcance": "Llegas más lejos: atacas a criaturas a 10 pies en lugar de 5, también en los ataques de oportunidad.",
  "pesada": "Tienes desventaja en los ataques si tu Fuerza (cuerpo a cuerpo) o tu Destreza (a distancia) es menor que 13."
};
export function textoPropiedad(p) {
  const clave = Object.keys(PROPIEDADES).sort((a, b) => b.length - a.length).find(k => p.startsWith(k));
  let texto = clave ? PROPIEDADES[clave] : "";
  if (p.includes("salvo montado")) texto += " Excepción: si vas montado, te basta una mano.";
  return texto;
}

// Masteries: equipo.json keeps "Cleave: texto"; the card shows the Spanish part.
export const textoMaestria = (srd, m) => (srd.equipo.maestrias?.[m] || "").replace(/^[^:]+:\s*/, "");

// Tools and spellcasting foci (own short summaries: characteristic, what it's for, what it helps craft).
export const RESUMEN_OBJETO = {
  herramientas_de_ladron: "Destreza. Para abrir cerraduras y desactivar trampas.",
  utiles_de_herbolario: "Inteligencia. Para identificar plantas. Con ellos se preparan antitoxina, botiquines y pociones de curación.",
  utiles_de_caligrafo: "Destreza. Para escribir con letra elaborada o descifrar escritos. Con ellos se hacen tinta y pergaminos de conjuro.",
  herramientas_de_herrero: "Fuerza. Para forjar y reparar metal. Con ellas se fabrican armas y armaduras de metal.",
  herramientas_de_carpintero: "Fuerza. Para construir y reparar madera. Con ellas se fabrican garrotes, bastones, flechas y otros objetos de madera.",
  utiles_de_alquimista: "Inteligencia. Para identificar sustancias y encender fuego. Con ellos se preparan ácido, fuego de alquimista y aceite.",
  utensilios_de_cocinero: "Sabiduría. Para cocinar bien y notar la comida en mal estado. Con ellos se preparan raciones.",
  utiles_de_pintor: "Sabiduría. Para pintar algo reconocible o notar una falsificación.",
  juego_de_dados: "Sabiduría. Para jugar bien y descubrir si alguien hace trampa.",
  juego_de_cartas: "Sabiduría. Para jugar bien y descubrir si alguien hace trampa.",
  laud: "Carisma. Para tocar música. El bardo puede usarlo como foco de conjuros.",
  flauta: "Carisma. Para tocar música. El bardo puede usarla como foco de conjuros.",
  tambor: "Carisma. Para tocar música. El bardo puede usarlo como foco de conjuros.",
  lira: "Carisma. Para tocar música. El bardo puede usarla como foco de conjuros.",
  simbolo_sagrado: "Foco de conjuros para clérigos y paladines: reemplaza los componentes materiales que no tienen precio.",
  foco_druidico: "Foco de conjuros para druidas y exploradores: reemplaza los componentes materiales que no tienen precio.",
  foco_arcano: "Foco de conjuros para hechiceros, brujos y magos: reemplaza los componentes materiales que no tienen precio.",
  libro_de_conjuros: "Donde el mago guarda sus conjuros. Los necesita para prepararlos."
};
// Tool ids may differ from the keys above (accents removed); look them up by a normalised id.
const normal = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const resumenPropio = (id) => RESUMEN_OBJETO[id] || RESUMEN_OBJETO[normal(id)] || "";

// Magic effects the engine applies by itself, as short chips ("+1 CA").
const CAR_ABREV = { fue: "FUE", des: "DES", con: "CON", int: "INT", sab: "SAB", car: "CAR" };
export function textoEfecto(e) {
  const v = e.valor;
  switch (e.tipo) {
    case "ca": return `${conSigno(v)} CA`;
    case "ca_sin_armadura": return `${conSigno(v)} CA sin armadura ni escudo`;
    case "ca_base": return `CA base ${v} sin armadura`;
    case "ataque_dano": return `${conSigno(v)} ataque y daño`;
    case "salvaciones": return `${conSigno(v)} salvaciones`;
    case "pruebas": return `${conSigno(v)} pruebas de característica`;
    case "car_fija": return `${CAR_ABREV[e.car]} ${v}`;
    case "car_suma": return `${conSigno(v)} ${CAR_ABREV[e.car]}${e.max ? ` (máx. ${e.max})` : ""}`;
    case "velocidad": return `${conSigno(v)} pies de velocidad`;
    case "velocidad_minima": return `velocidad mínima ${v} pies`;
    case "vision": return `visión en la oscuridad ${v} pies`;
    case "resistencia": return `resistencia: ${e.dano}`;
    case "ataque_conjuro": return `${conSigno(v)} ataque de conjuros`;
    case "cd_conjuro": return `${conSigno(v)} CD de conjuros`;
    case "pg_por_nivel": return `${conSigno(v)} PG por nivel`;
    case "iniciativa": return `${conSigno(v)} iniciativa`;
    case "habilidad": return `competencia: ${String(e.hab || "").replaceAll("_", " ")}`;
    case "salvacion_comp": return `competencia en salvación de ${CAR_ABREV[e.car]}`;
    case "contenedor": return `guarda ${e.capacidad} lb sin peso`;
    case "carga_sin_penalizacion": return "sin penalización por carga";
    case "sin_penalizacion_armadura": return "sin penalización de Fuerza ni Sigilo";
    default: return "";
  }
}

// Catalog groups (the order the filters show them) and the group of each object.
export const GRUPOS = [["armas", "Armas"], ["armaduras", "Armaduras"], ["aventura", "Aventura"], ["provisiones", "Provisiones"], ["herramientas", "Herramientas"],
  ["paquetes", "Paquetes"], ["objetos", "Focos"], ["magicos", "Mágicos"]];
export function grupoDe(srd, id) {
  for (const [g] of GRUPOS) if ((srd.equipo[g] || []).some(x => x.id === id)) return g;
  return "propio";
}

const NOMBRE_HERR = { artesano: "Herramientas de artesano", juego: "Juego", instrumento: "Instrumento musical", otras: "Herramientas" };
const decimal = (n) => String(Math.round(n * 100) / 100).replace(".", ",");
export function textoPrecio(d) {
  if (!d) return "";
  if (d.costo) return d.costo;
  return d.precio != null ? `${decimal(d.precio)} PO` : "";
}
export const textoPeso = (lb) => lb ? `${decimal(lb)} lb` : "";

// Everything a card shows about one object. `o`: an inventory/convoy object ({id, cantidad, nombre?, descripcion?,
// peso?, consumible?, base?}) or just {id}. Options:
//  - `hoja` (+ `r`, its calcular result): adds the "para ti" lines for that character;
//  - `indice`: the object already sits at that index of hoja.inventario (otherwise it's measured as if added).
export function fichaObjeto(srd, o, { hoja = null, r = null, indice = null, reglas = null } = {}) {
  registrarPropio(srd, o);
  const base = srd.objetos[o.id];
  const d = base ? defDe(srd, o) : null;
  const f = {
    id: o.id, nombre: base?.nombre || o.nombre || o.id, grupo: base ? grupoDe(srd, o.id) : "propio",
    tipo: "", linea: [], chips: [], resumen: "", detalles: [], paraTi: [],
    peso: pesoObjeto(srd, o), precio: base?.precio ?? null, costo: textoPrecio(base),
    consumible: o.consumible ?? base?.consumible ?? false, rareza: null, sintonizacion: false, textoOriginal: base?.textoOriginal || ""
  };
  if (!base) {
    f.tipo = "Objeto propio";
    f.resumen = o.descripcion || "";
  } else if (base.tipo === "magico") {
    f.rareza = base.rareza;
    f.sintonizacion = !!base.sintonizacion;
    f.tipo = `Objeto mágico · ${base.categoria}${base.rareza ? ` · ${base.rareza}` : ""}`;
    f.resumen = base.resumen || "";
    f.chips.push({ t: base.rareza, clase: `rareza rareza-${normal(base.rareza).replace(/\s+/g, "-")}` });
    if (base.sintonizacion) f.chips.push({ t: base.sintonizacionPor ? `sintonización (${base.sintonizacionPor})` : "sintonización", explica: "Solo funciona si te sintonizas con él durante un descanso corto. Puedes estar sintonizado con 3 objetos a la vez." });
    if (base.cargas) f.linea.push(`${base.cargas.max} cargas`);
    for (const e of base.efectos || []) {
      const t = textoEfecto(e);
      if (t) f.chips.push({ t, clase: "auto", explica: `La hoja lo calcula sola cuando lo llevas${base.sintonizacion ? " y estás sintonizado" : ""}.` });
    }
    if (base.bases?.length > 1 && !o.base) f.detalles.push({ t: "Sirve para", texto: base.bases.map(b => srd.objetos[b]?.nombre || b).join(", ") });
    if (base.precio != null) f.costo = `${textoPrecio(base)} (sugerido)`;
  }
  // a magic weapon/armour on a chosen base also shows the base's numbers
  const arma = d?.tipo === "arma" ? d : null;
  const armadura = d?.tipo === "armadura" ? d : null;
  if (arma) {
    if (!base || base.tipo !== "magico") f.tipo = `Arma ${arma.categoria} · ${arma.alcance}`;
    f.linea.unshift(`${arma.dano} ${arma.tipoDano}`);
    for (const p of arma.propiedades || []) f.chips.push({ t: p, explica: textoPropiedad(p) });
    if (arma.maestria) f.chips.push({ t: `maestría: ${arma.maestria}`, clase: "maestria", explica: textoMaestria(srd, arma.maestria) + " Solo si tienes la maestría con esta arma." });
  } else if (armadura) {
    if (!base || base.tipo !== "magico") f.tipo = armadura.categoria === "escudo" ? "Escudo" : `Armadura ${armadura.categoria}`;
    f.linea.unshift(armadura.categoria === "escudo" ? `CA +${armadura.bonoCa}` : `CA ${armadura.caBase}${armadura.categoria === "pesada" ? "" : armadura.maxDes != null ? ` + DES (máx. ${armadura.maxDes})` : " + DES"}`);
    if (armadura.fuerzaMinima) f.chips.push({ t: `Fuerza ${armadura.fuerzaMinima}`, explica: `Si tu Fuerza es menor que ${armadura.fuerzaMinima}, tu velocidad baja 10 pies mientras la llevas.` });
    if (armadura.desventajaSigilo) f.chips.push({ t: "desventaja en Sigilo", explica: "Tienes desventaja en las pruebas de Destreza (Sigilo) mientras la llevas." });
    f.chips.push({ t: armadura.categoria === "escudo" ? "se lleva en una mano" : `${armadura.categoria === "ligera" ? "1" : armadura.categoria === "media" ? "5" : "10"} min para ponértela`,
      explica: armadura.categoria === "escudo" ? "Ponerte o quitarte el escudo te cuesta una acción." : armadura.categoria === "ligera" ? "Ponértela lleva 1 minuto y quitártela, otro." : armadura.categoria === "media" ? "Ponértela lleva 5 minutos y quitártela, 1." : "Ponértela lleva 10 minutos y quitártela, 5." });
  } else if (base?.tipo === "herramienta") {
    f.tipo = NOMBRE_HERR[base.grupo] || "Herramienta";
    f.resumen = resumenPropio(base.id) || base.resumen || "";
  } else if (base?.tipo === "foco") {
    f.tipo = base.id === "libro_de_conjuros" ? "Libro de conjuros" : `Foco de conjuros${base.foco ? ` · ${{ arcano: "arcano", druidico: "druídico", sagrado: "sagrado" }[base.foco]}` : ""}`;
    f.resumen = resumenPropio(base.id) || base.resumen || "";
  } else if (base?.tipo === "paquete") {
    f.tipo = "Paquete de equipo";
    f.resumen = base.contenido || "";
  } else if (base && base.tipo !== "magico") {
    // adventuring gear says what kind of thing it is: ammunition, potion, food, other consumable, gear
    f.tipo = base.lote ? "Munición" : /^pocion/.test(base.id) ? "Consumible · poción" : /racion|comida/.test(base.id) ? "Consumible · comida"
      : base.consumible ? "Consumible" : "Equipo de aventura";
    f.resumen = base.resumen || "";
    if (base.lote) f.linea.push(`se vende de ${base.lote} en ${base.lote}`);
  }
  // custom kinds: ammunition, treasure, key objects, spell scrolls
  if (base?.municion && !base.lote) f.tipo = `Munición · ${{ flecha: "flechas", virote: "virotes", bala: "balas", aguja: "agujas" }[base.municion] || base.municion}`;
  if (base?.tesoro) { f.tipo = "Tesoro"; f.chips.push({ t: "se vende por su valor", explica: "No hace nada en la hoja: vale lo que dice su precio." }); }
  if (base?.clave) { if (base.tipo !== "magico") f.tipo = "Objeto clave"; f.chips.unshift({ t: "objeto clave", clase: "clave", explica: "Importante para la historia. Si lo vendes o lo quitas, tu DM recibe un aviso." }); }
  if (base?.conjuro && srd.conjuros?.[base.conjuro]) {
    const c = srd.conjuros[base.conjuro];
    f.linea.unshift(`${c.nombre} (${c.nivel === 0 ? "truco" : `nivel ${c.nivel}`})`);
    f.detalles.push({ t: "Al leerlo", texto: `Lanzas ${c.nombre} sin gastar espacio ni componentes; el pergamino se gasta. ${c.resumen || ""}` });
  }
  // provisions: their points for rests (100 = a long rest of the whole party, 25 = a short one)
  const puntos = base?.provision || o.def?.provision;
  if (puntos) {
    if (!base || base.tipo !== "magico") f.tipo = base?.id === "raciones" ? "Consumible · comida · provisión" : "Provisión";
    f.chips.unshift({ t: `${puntos} pts de descanso`, clase: "provision", explica: "Si la campaña pide provisiones para descansar: el descanso largo del grupo cuesta 100 puntos y el corto 25. El DM elige qué comida se gasta." });
  }
  if (base?.nota) { f.tipo = "Nota"; f.texto = base.texto || ""; }
  if (base?.propio) { f.tipo = `${f.tipo} · propio`; f.grupo = "propio"; }
  if (f.consumible) f.chips.unshift({ t: "consumible", clase: "consumible", explica: "Se gasta al usarlo." });
  if (base?.cargas && base.tipo !== "magico") f.linea.push(`${base.cargas.max} usos`);
  if (f.peso) f.linea.push(textoPeso(f.peso));
  if (f.costo) f.linea.push(f.costo);
  if (hoja) f.paraTi = paraTi(srd, o, d, hoja, r || calcular(srd, hoja, reglas || { carga: "srd" }), indice, reglas);
  return f;
}

// "Para ti": what this object means for one character. Weapons and armour are measured by running the rules engine
// on a copy of the sheet with the object in hand / worn, so magic bonuses, styles and monk dice all count.
function paraTi(srd, o, d, hoja, r, indice, reglas) {
  const lineas = [];
  const base = srd.objetos[o.id];
  if (!base) return lineas;
  const comp = r.competencias;
  const conObjeto = () => {
    const h = structuredClone(hoja);
    h.inventario = h.inventario || { oro: 0, objetos: [] };
    let i = indice;
    if (i == null) { h.inventario.objetos.push({ id: o.id, cantidad: 1, equipado: false, ...(o.base ? { base: o.base } : {}) }); i = h.inventario.objetos.length - 1; }
    return { h, i };
  };
  const opciones = reglas || { carga: "srd" };
  if (d?.tipo === "arma") {
    let a = indice != null ? r.ataques.find(x => x.indice === indice) : null;
    if (!a) { const { h, i } = conObjeto(); a = calcular(srd, h, opciones).ataques.find(x => x.indice === i); }
    if (a) {
      lineas.push({ texto: `Ataque ${conSigno(a.bono)} · daño ${a.versatil ? `${a.dano} (a dos manos ${a.danoDos})` : a.dano} ${a.tipoDano}` });
      if (!a.competente) lineas.push({ texto: "No eres competente: no sumas tu bonificador de competencia al ataque.", aviso: true });
      if ((hoja.elecciones?.maestrias || []).includes(d.baseId || o.id)) lineas.push({ texto: `Tienes su maestría (${d.maestria}).` });
    } else if (!competenteConArma(comp, d)) lineas.push({ texto: "No eres competente con esta arma.", aviso: true });
  } else if (d?.tipo === "armadura") {
    const escudo = d.categoria === "escudo";
    const competente = comp.armaduras.includes(escudo ? "escudo" : d.categoria);
    const puesta = indice != null && hoja.inventario.objetos[indice]?.equipado;
    let ca = r.ca;
    if (!puesta) {
      const { h, i } = conObjeto();
      equipar(srd, h, i, escudo ? "mano_secundaria" : "cuerpo");
      ca = calcular(srd, h, opciones).ca;
    }
    lineas.push({ texto: puesta ? `La llevas puesta: CA ${r.ca}.` : `Con ${escudo ? "él" : "ella"}: CA ${ca} (ahora ${r.ca})${ca > r.ca ? " ▲" : ca < r.ca ? " ▼" : ""}.` });
    if (!competente) lineas.push({ texto: "No eres competente: desventaja en pruebas, salvaciones y ataques de FUE y DES, y no puedes lanzar conjuros.", aviso: true });
    if (d.fuerzaMinima && r.caracteristicas.fue.valor < d.fuerzaMinima) lineas.push({ texto: `Tu Fuerza (${r.caracteristicas.fue.valor}) es menor que ${d.fuerzaMinima}: −10 pies de velocidad.`, aviso: true });
  } else if (base.tipo === "herramienta") {
    lineas.push(comp.herramientas.includes(o.id) ? { texto: "Eres competente con ella." } : { texto: "No eres competente con ella.", aviso: true });
  }
  if (base.tipo === "magico" && base.sintonizacion) {
    const llevas = (hoja.inventario?.objetos || []).filter(x => x.sintonizado).length;
    lineas.push({ texto: `Requiere sintonización: llevas ${llevas} de ${MAX_SINTONIZADOS}.`, aviso: llevas >= MAX_SINTONIZADOS && !(indice != null && hoja.inventario.objetos[indice]?.sintonizado) });
  }
  const ranuras = ranurasPara(srd, o);
  if (ranuras.length && !(d?.tipo === "arma" || d?.tipo === "armadura")) {
    lineas.push({ texto: `Se lleva en: ${[...new Set(ranuras.map(x => NOMBRE_RANURA[x].replace(/ \d$/, "")))].join(" o ").toLowerCase()}.` });
  }
  const c = r.carga;
  if (c && c.modo !== "libre" && !c.ilimitado && indice == null) {
    const peso = pesoObjeto(srd, o);
    if (peso) {
      const total = Math.round((c.peso + peso) * 10) / 10;
      lineas.push({ texto: `Tu carga quedaría en ${decimal(total)} / ${c.capacidad} lb.`, aviso: total > c.capacidad });
    }
  }
  return lineas;
}

// The key line as one string ("1d8 cortante · 3 lb · 15 PO").
export const lineaDe = (f) => f.linea.join(" · ");

// ---------- Catalog: search, filters and order ----------

// Subfilters per group: [id, label, options [[value, text]], test(def, value)].
export const SUBFILTROS = {
  armas: [["categoria", "Tipo", [["sencilla", "Sencillas"], ["marcial", "Marciales"]], (d, v) => d.categoria === v],
    ["alcance", "Alcance", [["cuerpo a cuerpo", "Cuerpo a cuerpo"], ["a distancia", "A distancia"]], (d, v) => d.alcance === v]],
  armaduras: [["categoria", "Tipo", [["ligera", "Ligeras"], ["media", "Medias"], ["pesada", "Pesadas"], ["escudo", "Escudos"]], (d, v) => d.categoria === v]],
  aventura: [["consumible", "Uso", [["si", "Consumibles"], ["no", "Duraderos"]], (d, v) => !!d.consumible === (v === "si")]],
  herramientas: [["grupo", "Tipo", [["artesano", "De artesano"], ["instrumento", "Instrumentos"], ["juego", "Juegos"], ["otras", "Otras"]], (d, v) => d.grupo === v]],
  magicos: [["categoria", "Tipo", [["arma", "Armas"], ["armadura", "Armaduras"], ["poción", "Pociones"], ["anillo", "Anillos"], ["varita", "Varitas"], ["vara", "Varas"], ["bastón", "Bastones"], ["maravilloso", "Maravillosos"], ["pergamino", "Pergaminos"]], (d, v) => d.categoria === v],
    ["rareza", "Rareza", [["común", "Común"], ["poco común", "Poco común"], ["rara", "Rara"], ["muy rara", "Muy rara"], ["legendaria", "Legendaria"], ["artefacto", "Artefacto"], ["variable", "Variable"]], (d, v) => d.rareza === v],
    ["sintonizacion", "Sintonización", [["si", "La requiere"], ["no", "No la requiere"]], (d, v) => !!d.sintonizacion === (v === "si")]]
};
export const ORDENES = [["nombre", "Nombre"], ["precio", "Precio ↑"], ["precio_desc", "Precio ↓"], ["peso", "Peso"]];

// Text a search matches: Spanish and English names, summary, properties, type.
export function textoBusqueda(srd, o) {
  const d = srd.objetos[o.id];
  return normal([o.nombre, d?.nombre, d?.en, d?.resumen, o.descripcion, d?.categoria, d?.tipoDano, ...(d?.propiedades || []), d?.maestria, d?.rareza].filter(Boolean).join(" "));
}
export const normalizar = normal;

// Filters and orders a list of objects ({id, …}). `filtro`: { texto, grupo, sub: {id: value} , orden }.
export function filtrarObjetos(srd, lista, { texto = "", grupo = "", sub = {}, orden = "nombre" } = {}) {
  const q = normal(texto).trim().split(/\s+/).filter(Boolean);
  const subs = SUBFILTROS[grupo] || [];
  const salida = lista.filter(o => {
    const d = srd.objetos[o.id];
    if (grupo && (d ? grupoDe(srd, o.id) : "propio") !== grupo) return false;
    for (const [id, , , prueba] of subs) if (sub[id] && (!d || !prueba(d, sub[id]))) return false;
    if (q.length) { const t = textoBusqueda(srd, o); if (!q.every(p => t.includes(p))) return false; }
    return true;
  });
  const nombre = (o) => srd.objetos[o.id]?.nombre || o.nombre || o.id;
  const precio = (o) => srd.objetos[o.id]?.precio ?? Infinity;
  const cmp = {
    nombre: (a, b) => nombre(a).localeCompare(nombre(b), "es"),
    precio: (a, b) => precio(a) - precio(b) || nombre(a).localeCompare(nombre(b), "es"),
    precio_desc: (a, b) => (precio(b) === Infinity ? -1 : precio(b)) - (precio(a) === Infinity ? -1 : precio(a)) || nombre(a).localeCompare(nombre(b), "es"),
    peso: (a, b) => pesoObjeto(srd, a) - pesoObjeto(srd, b) || nombre(a).localeCompare(nombre(b), "es")
  }[orden] || (() => 0);
  return salida.sort(cmp);
}

// Every SRD object, as catalog entries.
export const todosLosObjetos = (srd) => GRUPOS.flatMap(([g]) => (srd.equipo[g] || []).map(d => ({ id: d.id })));
