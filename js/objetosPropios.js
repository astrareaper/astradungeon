// Custom objects with rules (pure): the creator's data → a definition with the same shape as the SRD ones, so the
// engine, the cards and the catalogs treat it like any other object (damage, AC, magic effects, slots, charges).
// The definition travels with the object (`o.def`) and is installed in srd.objetos when first seen (`registrarPropio`).
// Rules suggest, never block: impossible data are errors (a range of 0, no damage dice); unusual choices are warnings.

export const TIPOS_PROPIO = [["equipo", "Equipo"], ["consumible", "Consumible"], ["provisiones", "Provisiones (comida)"], ["municion", "Munición"],
  ["arma", "Arma"], ["armadura", "Armadura"], ["escudo", "Escudo"], ["accesorio", "Accesorio mágico (anillo, capa, botas…)"],
  ["herramienta", "Herramienta o instrumento"], ["foco", "Foco de conjuros"], ["pergamino", "Pergamino de conjuro"],
  ["contenedor", "Contenedor mágico"], ["tesoro", "Tesoro (gemas, arte, monedas raras)"], ["clave", "Objeto clave / de historia"],
  ["nota", "Nota (carta, mapa, diario: texto que se lee)"]];
export const MUNICIONES = [["flecha", "Flechas"], ["virote", "Virotes"], ["bala", "Balas"], ["aguja", "Agujas"]];
export const GRUPOS_HERRAMIENTA = [["artesano", "De artesano"], ["instrumento", "Instrumento musical"], ["juego", "Juego"], ["otras", "Otras"]];
export const FOCOS = [["arcano", "Arcano (hechicero, brujo, mago)"], ["druidico", "Druídico (druida, explorador)"], ["sagrado", "Sagrado (clérigo, paladín)"]];
export const DADOS = ["1", "1d4", "1d6", "1d8", "1d10", "1d12", "2d4", "2d6", "2d8", "2d10", "2d12", "3d6", "3d8", "4d6"];
export const TIPOS_DANO = ["contundente", "cortante", "perforante", "ácido", "frío", "fuego", "fuerza", "necrótico", "psíquico", "radiante", "relámpago", "trueno", "veneno"];
export const RAREZAS = [["", "Normal (no mágico)"], ["común", "Común"], ["poco común", "Poco común"], ["rara", "Rara"], ["muy rara", "Muy rara"], ["legendaria", "Legendaria"], ["artefacto", "Artefacto"]];
export const PRECIO_RAREZA = { "común": 100, "poco común": 400, "rara": 4000, "muy rara": 40000, "legendaria": 200000 };
// the magic bonus the SRD usually gives each rarity (+1 uncommon, +2 rare, +3 very rare)
const BONO_RAREZA = { 1: "poco común", 2: "rara", 3: "muy rara" };
export const RANURAS_ACCESORIO = [["anillo", "Anillo"], ["capa", "Capa"], ["cuello", "Cuello (amuleto, collar)"], ["cabeza", "Cabeza"], ["guantes", "Guantes"],
  ["brazales", "Brazales"], ["cinturon", "Cinturón"], ["botas", "Botas"], ["ropa", "Ropa"], ["", "No se equipa (se lleva encima)"]];
// Properties offered by the weapon form: [key, label, needs]
export const PROPIEDADES_ARMA = [["ligera", "Ligera"], ["sutil", "Sutil"], ["versátil", "Versátil", "dado"], ["a dos manos", "A dos manos"], ["pesada", "Pesada"],
  ["alcance", "Alcance"], ["arrojadiza", "Arrojadiza", "rango"], ["munición", "Munición", "rango"], ["carga", "Carga"]];
// Effects the engine calculates by itself, as the creator offers them: [tipo, label, field: "valor"|"car"|"dano"]
export const EFECTOS_PROPIO = [["ca", "+N a la CA"], ["salvaciones", "+N a las salvaciones"], ["pruebas", "+N a las pruebas de característica"],
  ["velocidad", "+N pies de velocidad"], ["vision", "Visión en la oscuridad (pies)"], ["resistencia", "Resistencia a un daño", "dano"],
  ["ataque_conjuro", "+N al ataque de conjuros"], ["cd_conjuro", "+N a la CD de conjuros"], ["car_fija", "Característica fija en N", "car"],
  ["car_suma", "+N a una característica (máx. 20)", "car"], ["pg_por_nivel", "+N PG por nivel"]];
const CARS = ["fue", "des", "con", "int", "sab", "car"];

const num = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };

// datos: a plain object from the form (FormData entries; checkboxes "on"; arrays for propiedades/efectos).
// Returns { def, errores: [], avisos: [] }. `def` is null when there are errors.
export function construirDef(datos) {
  const errores = [], avisos = [];
  const tipo = datos.tipo || "equipo";
  const nombre = String(datos.nombre || "").trim();
  if (!nombre) errores.push("Escribe el nombre del objeto.");
  const descripcion = String(datos.descripcion || "").trim();
  const peso = Math.max(0, num(datos.peso));
  const rareza = datos.rareza || "";
  const bono = Math.max(0, Math.min(5, Math.floor(num(datos.bono))));
  const sintonizacion = !!datos.sintonizacion;
  const efectos = [];
  const efectosBase = []; // effects the type itself brings (a magic container)
  let base = null;
  let categoria = tipo === "accesorio" ? (datos.ranura === "anillo" ? "anillo" : "maravilloso") : tipo === "consumible" ? "maravilloso" : tipo;

  if (tipo === "arma") {
    const dano = datos.dano;
    if (!DADOS.includes(dano)) errores.push("Elige los dados de daño.");
    if (!TIPOS_DANO.includes(datos.tipoDano)) errores.push("Elige el tipo de daño.");
    const props = [].concat(datos.propiedades || []);
    const distancia = datos.alcanceArma === "a distancia";
    const propiedades = [];
    const rangoTexto = () => {
      const n = Math.floor(num(datos.rangoNormal)), m = Math.floor(num(datos.rangoMax));
      if (n <= 0 || m <= 0) { errores.push("Escribe el alcance en pies (normal y máximo)."); return ""; }
      if (m < n) errores.push("El alcance máximo no puede ser menor que el normal.");
      return `${n}/${m}`;
    };
    for (const p of props) {
      if (p === "versátil") {
        if (!DADOS.includes(datos.danoVersatil)) errores.push("Elige el daño a dos manos de la propiedad versátil.");
        propiedades.push(`versátil (${datos.danoVersatil})`);
      } else if (p === "arrojadiza") propiedades.push(`arrojadiza ${rangoTexto()}`);
      else if (p === "munición") propiedades.push(`munición ${rangoTexto()}${datos.municion ? ` (${datos.municion})` : ""}`);
      else propiedades.push(p);
    }
    if (distancia && !props.includes("munición") && !props.includes("arrojadiza")) avisos.push("Un arma a distancia suele tener «munición» o «arrojadiza» con su alcance.");
    if (props.includes("ligera") && props.includes("a dos manos")) avisos.push("«Ligera» y «a dos manos» no suelen ir juntas.");
    if (props.includes("versátil") && props.includes("a dos manos")) avisos.push("«Versátil» ya permite usarla a dos manos; sobra «a dos manos».");
    if (props.includes("sutil") && props.includes("pesada")) avisos.push("«Sutil» y «pesada» no suelen ir juntas.");
    base = { tipo: "arma", nombre, categoria: datos.categoriaArma === "marcial" ? "marcial" : "sencilla", alcance: distancia ? "a distancia" : "cuerpo a cuerpo",
      dano, tipoDano: datos.tipoDano, propiedades, ...(datos.maestria ? { maestria: datos.maestria } : {}), peso };
    if (bono) efectos.push({ tipo: "ataque_dano", valor: bono });
  } else if (tipo === "armadura") {
    const cat = ["ligera", "media", "pesada"].includes(datos.categoriaArmadura) ? datos.categoriaArmadura : "ligera";
    const caBase = Math.floor(num(datos.caBase));
    if (caBase < 10 || caBase > 25) errores.push("La CA base de una armadura va de 10 a 25.");
    else if ((cat === "ligera" && caBase > 12) || (cat === "media" && caBase > 15) || (cat === "pesada" && caBase > 18)) avisos.push(`Es más CA base de lo habitual para una armadura ${cat} del SRD.`);
    const fuerzaMinima = Math.floor(num(datos.fuerzaMinima));
    base = { tipo: "armadura", nombre, categoria: cat, caBase, maxDes: cat === "ligera" ? null : cat === "media" ? 2 : 0,
      ...(fuerzaMinima > 0 ? { fuerzaMinima } : {}), desventajaSigilo: !!datos.desventajaSigilo, peso };
    if (bono) efectos.push({ tipo: "ca", valor: bono });
  } else if (tipo === "escudo") {
    const bonoCa = Math.floor(num(datos.bonoCa, 2));
    if (bonoCa < 1 || bonoCa > 5) errores.push("Un escudo da de +1 a +5 a la CA.");
    else if (bonoCa !== 2) avisos.push("Los escudos del SRD dan +2 a la CA.");
    base = { tipo: "armadura", nombre, categoria: "escudo", bonoCa, peso };
    if (bono) efectos.push({ tipo: "ca", valor: bono });
    categoria = "armadura";
  }
  if (tipo === "armadura") categoria = "armadura";
  // types without combat numbers: what they are is a field of the definition
  const extra = {};
  if (tipo === "provisiones") {
    const puntos = Math.floor(num(datos.puntos));
    if (puntos < 1 || puntos > 100) errores.push("Los puntos de provisión van de 1 a 100 (100 = descanso largo de todo el grupo).");
    extra.provision = puntos;
  }
  if (tipo === "municion") extra.municion = MUNICIONES.some(([v]) => v === datos.municionTipo) ? datos.municionTipo : "flecha";
  if (tipo === "herramienta") extra.grupo = GRUPOS_HERRAMIENTA.some(([v]) => v === datos.grupoHerramienta) ? datos.grupoHerramienta : "otras";
  if (tipo === "foco") extra.foco = FOCOS.some(([v]) => v === datos.foco) ? datos.foco : "arcano";
  if (tipo === "pergamino") {
    if (!datos.conjuro) errores.push("Elige el conjuro del pergamino.");
    extra.conjuro = datos.conjuro;
  }
  if (tipo === "contenedor") {
    const cap = Math.floor(num(datos.capacidad));
    if (cap < 1) errores.push("Escribe cuánto guarda el contenedor (lb).");
    else efectosBase.push({ tipo: "contenedor", capacidad: cap });
  }
  if (tipo === "tesoro") extra.tesoro = true;
  // a note: its text stays behind "Leer" on the card (the description is what it looks like from outside)
  if (tipo === "nota") {
    const texto = String(datos.texto || "").trim().slice(0, 4000);
    if (!texto) errores.push("Escribe lo que dice la nota.");
    extra.nota = true; extra.texto = texto;
  }
  if (tipo === "clave" || datos.clave) extra.clave = true;

  // effects from the builder (any type; on weapons and armour they add to the bonus)
  for (const e of [].concat(datos.efectos || [])) {
    if (!e?.tipo) continue;
    const def = EFECTOS_PROPIO.find(x => x[0] === e.tipo);
    if (!def) continue;
    const valor = Math.floor(num(e.valor));
    const efecto = { tipo: e.tipo };
    if (def[2] === "dano") { if (!TIPOS_DANO.includes(e.dano)) { errores.push("Elige el tipo de daño de la resistencia."); continue; } efecto.dano = e.dano; }
    else {
      if (!valor) { errores.push(`Escribe el valor de «${def[1]}».`); continue; }
      efecto.valor = valor;
      if (def[2] === "car") { if (!CARS.includes(e.car)) { errores.push("Elige la característica del efecto."); continue; } efecto.car = e.car; if (e.tipo === "car_suma") efecto.max = 20; }
    }
    if (["ca", "salvaciones", "pruebas", "ataque_conjuro", "cd_conjuro"].includes(e.tipo) && valor > 3) avisos.push(`${def[1].replace("N", valor)}: el SRD rara vez pasa de +3.`);
    if (e.tipo === "car_fija" && (valor < 1 || valor > 30)) errores.push("Una característica va de 1 a 30.");
    efectos.push(efecto);
  }

  efectos.push(...efectosBase);
  const magico = !!(rareza || bono || efectos.length || sintonizacion || tipo === "pergamino");
  if (bono && rareza && BONO_RAREZA[bono] && BONO_RAREZA[bono] !== rareza) avisos.push(`En el SRD un +${bono} suele ser ${BONO_RAREZA[bono]}; lo marcaste ${rareza}.`);
  if (magico && !rareza && tipo !== "pergamino") avisos.push("Tiene efectos mágicos: elige su rareza para el precio sugerido.");
  if (tipo === "accesorio" && !efectos.length && !descripcion) avisos.push("Un accesorio sin efectos ni descripción no hará nada en la hoja.");
  let precio = datos.precio === "" || datos.precio == null ? null : Math.max(0, num(datos.precio));
  if (precio == null && rareza && PRECIO_RAREZA[rareza]) precio = tipo === "consumible" ? PRECIO_RAREZA[rareza] / 2 : PRECIO_RAREZA[rareza];
  if (precio != null && rareza && PRECIO_RAREZA[rareza] && (precio < PRECIO_RAREZA[rareza] / 10 || precio > PRECIO_RAREZA[rareza] * 10))
    avisos.push(`El precio sugerido para un objeto ${rareza} ronda ${PRECIO_RAREZA[rareza].toLocaleString("es-MX")} PO.`);

  // charges (optional, any magic object)
  const cargasMax = Math.floor(num(datos.cargas));
  const cargas = cargasMax > 0 ? { max: cargasMax, recarga: "amanecer", recupera: datos.recupera === "todas" || !datos.recupera ? "todas" : String(datos.recupera).trim(), ...(datos.agota ? { agota: true } : {}) } : null;
  if (cargas && cargas.recupera !== "todas" && !/^\d+(d\d+)?([+-]\d+)?$/.test(cargas.recupera)) errores.push("Las cargas se recuperan con «todas» o una tirada como 1d6+1.");

  if (errores.length) return { def: null, errores, avisos };
  const consumible = ["consumible", "provisiones", "municion", "pergamino"].includes(tipo) || !!datos.consumible;
  const comun = { nombre, peso, ...(precio != null ? { precio, costo: `${precio.toLocaleString("es-MX")} PO` } : {}), ...(descripcion ? { resumen: descripcion } : {}),
    ...(consumible ? { consumible: true } : {}), propio: true };
  let def;
  if (!magico && base) def = { ...base, ...comun };
  else if (!magico) def = { tipo: tipo === "herramienta" ? "herramienta" : tipo === "foco" ? "foco" : "equipo", ...extra, ...comun };
  else def = { tipo: "magico", categoria: tipo === "consumible" ? "poción" : tipo === "pergamino" ? "pergamino" : tipo === "contenedor" ? "maravilloso" : categoria,
    rareza: rareza || (tipo === "pergamino" ? "común" : "poco común"), sintonizacion, ...extra,
    ...(sintonizacion && datos.sintonizacionPor ? { sintonizacionPor: String(datos.sintonizacionPor).trim() } : {}),
    ...(tipo === "accesorio" && datos.ranura ? { ranura: datos.ranura } : {}), efectos, ...(cargas ? { cargas } : {}),
    ...(base ? { baseDef: base } : {}), ...comun };
  return { def, errores, avisos };
}

// Installs a custom definition (once) so srd.objetos knows it; a magic weapon/armour also installs its base.
export function registrarPropio(srd, o) {
  if (!o?.def || !o.id || srd.objetos[o.id]) return;
  const def = { ...o.def, id: o.id };
  if (def.baseDef) {
    const idBase = `${o.id}__base`;
    srd.objetos[idBase] = { ...def.baseDef, id: idBase };
    def.bases = [idBase];
  }
  srd.objetos[o.id] = def;
}
export const registrarPropios = (srd, objetos = []) => { for (const o of objetos) registrarPropio(srd, o); };
