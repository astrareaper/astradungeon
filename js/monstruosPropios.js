// Custom monsters (phase D1b), pure: from a simple form (or a CSV row, D4) to a stat block with the same shape as
// datos/srd/monstruos.json, so encounters and htmlFichaMonstruo use it unchanged.
// Mini-syntax for actions, one per line:  "Mordisco: +5, 1d8+3 perforante, alcance 5"  ·  "Aliento: salvación DES CD 13, 6d6 fuego"
// Lines without numbers are plain traits/actions: "Olfato agudo: ventaja en Percepción por olfato".

export const TAMANOS = ["Diminuto", "Pequeño", "Mediano", "Grande", "Enorme", "Gargantuesco"];
export const TIPOS_CRIATURA = ["Aberración", "Bestia", "Celestial", "Constructo", "Dragón", "Elemental", "Feérico", "Infernal", "Gigante",
  "Humanoide", "Monstruosidad", "Cieno", "Planta", "No muerto"];
export const VDS = ["0", "1/8", "1/4", "1/2", ...Array.from({ length: 30 }, (_, i) => String(i + 1))];
const PX = { "0": 10, "1/8": 25, "1/4": 50, "1/2": 100, 1: 200, 2: 450, 3: 700, 4: 1100, 5: 1800, 6: 2300, 7: 2900, 8: 3900, 9: 5000, 10: 5900,
  11: 7200, 12: 8400, 13: 10000, 14: 11500, 15: 13000, 16: 15000, 17: 18000, 18: 20000, 19: 22000, 20: 25000, 21: 33000, 22: 41000,
  23: 50000, 24: 62000, 25: 75000, 26: 90000, 27: 105000, 28: 120000, 29: 135000, 30: 155000 };
export const pxDeVd = (vd) => PX[vd] ?? PX[Number(vd)] ?? 0;
export function competenciaDeVd(vd) {
  const n = { "1/8": 0, "1/4": 0, "1/2": 0 }[vd] ?? Number(vd) ?? 0;
  return n >= 29 ? 9 : n >= 25 ? 8 : n >= 21 ? 7 : n >= 17 ? 6 : n >= 13 ? 5 : n >= 9 ? 4 : n >= 5 ? 3 : 2;
}
const mod = (v) => Math.floor((v - 10) / 2);
const CARS = ["fue", "des", "con", "int", "sab", "car"];
const DANOS = ["contundente", "cortante", "perforante", "ácido", "acido", "frío", "frio", "fuego", "fuerza", "necrótico", "necrotico", "psíquico",
  "psiquico", "radiante", "relámpago", "relampago", "trueno", "veneno"];
const SIN_TILDE = { acido: "ácido", frio: "frío", necrotico: "necrótico", psiquico: "psíquico", relampago: "relámpago" };

// "2d6+3" → average (rounded down, as the SRD does).
export function mediaDados(dados) {
  const m = String(dados).replace(/\s/g, "").match(/^(\d+)d(\d+)([+-]\d+)?$/i);
  if (!m) return Number(dados) || 0;
  return Math.floor(Number(m[1]) * (Number(m[2]) + 1) / 2 + Number(m[3] || 0));
}

// One action line → {nombre, resumen, texto, ataque?}.
export function parsearEntrada(linea) {
  const l = String(linea || "").trim();
  if (!l) return null;
  const i = l.indexOf(":");
  const nombre = (i > 0 ? l.slice(0, i) : l).trim();
  const resto = i > 0 ? l.slice(i + 1).trim() : "";
  const entrada = { nombre, resumen: resto, texto: "", propio: true };
  const danos = [...resto.matchAll(/(\d+d\d+(?:\s*[+-]\s*\d+)?|\b\d+\b)\s+(\p{L}+)/gu)]
    .filter(m => DANOS.includes(m[2].toLowerCase()))
    .map(m => { const dados = m[1].replace(/\s/g, ""); const tipo = m[2].toLowerCase(); return { media: mediaDados(dados), dados: /d/.test(dados) ? dados : "", tipo: SIN_TILDE[tipo] || tipo }; });
  const salv = resto.match(/salvaci[oó]n\s+(?:de\s+)?(FUE|DES|CON|INT|SAB|CAR)\s+CD\s*(\d+)/i);
  const bono = resto.match(/^([+-]\d+)/) || resto.match(/(?:ataque|golpe)\s*([+-]\d+)/i);
  const alcance = resto.match(/alcance\s+(\d+)/i);
  const rango = resto.match(/(?:rango|distancia)\s+(\d+)\s*\/\s*(\d+)/i);
  if (salv) entrada.ataque = { salvacion: salv[1].toLowerCase(), cd: Number(salv[2]), dano: danos };
  else if (bono && (danos.length || alcance || rango)) entrada.ataque = { tipo: rango && !alcance ? "a distancia" : "cuerpo a cuerpo", bono: Number(bono[1]),
    ...(alcance ? { alcance: Number(alcance[1]) } : rango ? {} : { alcance: 5 }), ...(rango ? { rango: [Number(rango[1]), Number(rango[2])] } : {}), dano: danos };
  return entrada;
}
export const parsearEntradas = (texto) => String(texto || "").split(/\n|\s\|\s/).map(parsearEntrada).filter(Boolean);
const lista = (t) => String(t || "").split(/[,;]/).map(x => x.trim()).filter(Boolean);
function sentidosDe(t) {
  return lista(t).map(s => { const m = s.match(/^(.*?)\s*(\d+)\s*(?:pies)?$/); return m ? { tipo: m[1].trim(), pies: Number(m[2]) } : null; }).filter(Boolean);
}

// d: {nombre, descripcion, tamano, tipo, alineamiento, ca, pg, pgDados, caminar, volar, nadar, trepar, fue…car, vd, sentidos,
//     idiomas, resistencias, inmunidades, vulnerabilidades, rasgos, acciones, reacciones} (strings, as a form or CSV gives them)
export function construirMonstruo(d) {
  const errores = [], avisos = [];
  const nombre = String(d.nombre || "").trim();
  if (!nombre) errores.push("Ponle un nombre.");
  const car = Object.fromEntries(CARS.map(k => [k, Math.max(1, Math.min(30, Number(d[k]) || 10))]));
  const vd = VDS.includes(String(d.vd)) ? String(d.vd) : "1";
  if (!VDS.includes(String(d.vd))) avisos.push("VD no reconocido: se usa 1.");
  const pgDados = String(d.pgDados || "").replace(/\s/g, "");
  const pg = Number(d.pg) || (pgDados ? mediaDados(pgDados) : 0);
  if (!pg) errores.push("Indica sus puntos de golpe (o los dados de golpe).");
  const ca = Number(d.ca) || 0;
  if (!ca) errores.push("Indica su CA.");
  const velocidad = Object.fromEntries([["caminar", d.caminar ?? 30], ["volar", d.volar], ["nadar", d.nadar], ["trepar", d.trepar]]
    .filter(([, v]) => Number(v) > 0).map(([k, v]) => [k, Number(v)]));
  if (!Object.keys(velocidad).length) velocidad.caminar = 0;
  const acciones = parsearEntradas(d.acciones);
  if (!acciones.length) avisos.push("Sin acciones: en el encuentro solo tendrá CA y PG.");
  const sentidos = sentidosDe(d.sentidos);
  const pasiva = 10 + mod(car.sab);
  const monstruo = {
    nombre, propio: true, descripcion: String(d.descripcion || "").trim(),
    tamano: TAMANOS.includes(d.tamano) ? d.tamano : "Mediano", tipo: String(d.tipo || "Monstruosidad").trim(),
    alineamiento: String(d.alineamiento || "Sin alineamiento").trim(),
    ca, iniciativa: mod(car.des), pg, pgDados, velocidad, car,
    salvaciones: Object.fromEntries(CARS.map(k => [k, mod(car[k])])), habilidades: {},
    resistencias: lista(d.resistencias), vulnerabilidades: lista(d.vulnerabilidades), inmunidades: lista(d.inmunidades), inmunidadesCondicion: [],
    sentidos, percepcionPasiva: pasiva, idiomas: String(d.idiomas || "—").trim() || "—",
    vd, px: pxDeVd(vd), bonoComp: competenciaDeVd(vd),
    rasgos: parsearEntradas(d.rasgos), acciones, reacciones: parsearEntradas(d.reacciones),
  };
  return { monstruo: errores.length ? null : monstruo, errores, avisos };
}
