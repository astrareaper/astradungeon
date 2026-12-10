// Import kit (phase D4), pure: CSV templates a DM fills in a spreadsheet, the CSV/JSON reader with checks, and export.
// Objects: one row per object; effects as "ca+1; salvaciones+1; resistencia fuego; car_fija fue 19".
// Monsters: one row per monster; actions as "Mordisco: +5, 2d6+3 perforante | Aullido: los aliados tienen ventaja".
// JSON: {formato: "astradungeon-biblioteca", version: 1, nombre, descripcion, elementos: [{tipo, nombre, datos, entrada?}]}.
import { construirDef, EFECTOS_PROPIO } from "./objetosPropios.js?v=202612100150";
import { construirMonstruo } from "./monstruosPropios.js?v=202612100150";
import { copiaElemento } from "./homebrew.js?v=202612100150";

export const FORMATO = "astradungeon-biblioteca";

export const COLUMNAS = {
  objeto: ["tipo", "nombre", "descripcion", "rareza", "precio", "peso", "consumible", "categoria", "dano", "tipoDano", "propiedades",
    "caBase", "bonoCa", "bono", "sintonizacion", "ranura", "efectos", "cargas", "recupera", "puntos"],
  monstruo: ["nombre", "descripcion", "tamano", "tipo", "alineamiento", "ca", "pg", "pgDados", "caminar", "volar", "nadar",
    "fue", "des", "con", "int", "sab", "car", "vd", "sentidos", "idiomas", "resistencias", "inmunidades", "rasgos", "acciones", "reacciones"],
};
export const EJEMPLOS = {
  objeto: [
    ["arma", "Espada de la marea", "Gotea agua salada.", "poco común", "", "3", "", "marcial", "1d8", "cortante", "versátil", "", "", "1", "", "", "", "", "", ""],
    ["accesorio", "Anillo del vigía", "Nunca te sorprenden dormido.", "rara", "", "0", "", "", "", "", "", "", "", "", "sí", "anillo", "ca+1; salvaciones+1", "", "", ""],
    ["consumible", "Tónico de pantano", "Sabe a musgo.", "común", "50", "0.5", "sí", "", "", "", "", "", "", "", "", "", "", "", "", ""],
    ["provisiones", "Pescado ahumado", "", "", "2", "1", "", "", "", "", "", "", "", "", "", "", "", "", "", "15"],
  ],
  monstruo: [
    ["Lobo sombra", "Un lobo de humo con ojos rojos.", "Grande", "Monstruosidad", "Neutral malvado", "14", "", "5d10+5", "50", "", "",
      "16", "14", "12", "6", "12", "8", "2", "Visión en la oscuridad 60", "—", "necrótico", "", "Olfato agudo: ventaja en Percepción por olfato",
      "Mordisco: +5, 2d6+3 perforante | Aullido: salvación de SAB CD 12, 2d6 psíquico", ""],
  ],
};

// ---------- CSV ----------
export function parsearCsv(texto) {
  const t = String(texto || "").replace(/^﻿/, "");
  const sep = (t.split("\n")[0].match(/;/g) || []).length > (t.split("\n")[0].match(/,/g) || []).length ? ";" : ",";
  const filas = []; let fila = [], campo = "", comillas = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (comillas) {
      if (ch === '"' && t[i + 1] === '"') { campo += '"'; i++; }
      else if (ch === '"') comillas = false;
      else campo += ch;
    } else if (ch === '"') comillas = true;
    else if (ch === sep) { fila.push(campo); campo = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && t[i + 1] === "\n") i++; fila.push(campo); filas.push(fila); fila = []; campo = ""; }
    else campo += ch;
  }
  if (campo || fila.length) { fila.push(campo); filas.push(fila); }
  return filas.filter(f => f.some(c => c.trim()));
}
const celda = (v) => { const s = String(v ?? ""); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const aCsv = (filas) => filas.map(f => f.map(celda).join(",")).join("\n") + "\n";
export const plantillaCsv = (tipo) => aCsv([COLUMNAS[tipo], ...EJEMPLOS[tipo]]);

const SUBE = { "1d4": "1d6", "1d6": "1d8", "1d8": "1d10", "1d10": "1d12", "1d12": "2d8" };
const si = (v) => /^(s[ií]|x|true|1|yes)$/i.test(String(v || "").trim());
const normal = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

// "ca+1; salvaciones+1; resistencia fuego; car_fija fue 19" → the form's efectos rows
export function parsearEfectos(texto) {
  const res = [], errores = [];
  for (const parte of String(texto || "").split(";").map(x => x.trim()).filter(Boolean)) {
    const r = parte.match(/^resistencia\s+(\p{L}+)$/iu);
    if (r) { res.push({ tipo: "resistencia", dano: r[1].toLowerCase() }); continue; }
    const m = parte.match(/^([a-z_]+)\s*(?:([a-z]{3})\s*)?([+-]?\s*\d+)?\s*(\p{L}+)?$/iu);
    const tipo = m && EFECTOS_PROPIO.find(([v]) => v === normal(m[1]));
    if (!tipo) { errores.push(`Efecto no reconocido: «${parte}»`); continue; }
    if (tipo[2] === "dano") res.push({ tipo: tipo[0], dano: (m[4] || m[2] || "").toLowerCase() });
    else if (tipo[2] === "car") res.push({ tipo: tipo[0], car: (m[2] || "").toLowerCase(), valor: String(m[3] || "").replace(/\s/g, "") });
    else res.push({ tipo: tipo[0], valor: String(m[3] || "").replace(/[\s+]/g, "") });
  }
  return { efectos: res, errores };
}

// A CSV row (as an object by column) → the custom object form data.
export function filaAObjeto(f) {
  const tipo = normal(f.tipo) || "equipo";
  const { efectos, errores } = parsearEfectos(f.efectos);
  const d = { tipo, nombre: f.nombre, descripcion: f.descripcion, rareza: normal(f.rareza) === "normal" ? "" : String(f.rareza || "").toLowerCase().trim(),
    precio: f.precio, peso: f.peso || 0, cantidad: 1, bono: f.bono || 0, sintonizacion: si(f.sintonizacion), ranura: normal(f.ranura) || "anillo",
    efectos, cargas: f.cargas || 0, recupera: f.recupera || "", puntos: f.puntos || 5, consumible: si(f.consumible) };
  if (tipo === "arma") Object.assign(d, { categoriaArma: normal(f.categoria) || "sencilla", alcanceArma: "cuerpo a cuerpo", dano: String(f.dano || "1d6").trim(),
    tipoDano: String(f.tipoDano || "cortante").toLowerCase().trim(), propiedades: String(f.propiedades || "").split(/[,|]/).map(x => x.trim().toLowerCase()).filter(Boolean),
    danoVersatil: f.danoVersatil || SUBE[String(f.dano || "1d6").trim()] || "1d10", rangoNormal: f.rangoNormal || 20, rangoMax: f.rangoMax || 60 });
  if (tipo === "armadura") Object.assign(d, { categoriaArmadura: normal(f.categoria) || "ligera", caBase: f.caBase || 11, fuerzaMinima: 0 });
  if (tipo === "escudo") d.bonoCa = f.bonoCa || 2;
  return { datos: d, errores };
}

function filas(texto) {
  const [cab, ...resto] = parsearCsv(texto);
  const cols = (cab || []).map(c => c.trim());
  return { cols, filas: resto.map(r => Object.fromEntries(cols.map((c, i) => [c, (r[i] ?? "").trim()]))) };
}

// Reads a CSV (objects or monsters, told apart by their columns) or a JSON export.
// Returns {nombre?, elementos: [{tipo, nombre, datos, entrada?}], errores: [], avisos: []}; rows with errors are left out.
export function leerArchivo(texto) {
  const t = String(texto || "").trim();
  const res = { elementos: [], errores: [], avisos: [] };
  if (!t) { res.errores.push("El archivo está vacío."); return res; }
  if (t.startsWith("{") || t.startsWith("[")) {
    let j;
    try { j = JSON.parse(t); } catch { res.errores.push("No es un JSON válido."); return res; }
    const lista = Array.isArray(j) ? j : j.elementos;
    if (!Array.isArray(lista)) { res.errores.push("El JSON no trae una lista de «elementos»."); return res; }
    if (!Array.isArray(j) && j.formato && j.formato !== FORMATO) res.avisos.push(`Formato «${j.formato}»: se intenta leer igual.`);
    res.nombre = j.nombre; res.descripcion = j.descripcion;
    lista.forEach((e, i) => {
      if (!e || !e.tipo || !e.nombre) { res.errores.push(`Elemento ${i + 1}: falta el tipo o el nombre.`); return; }
      if (e.tipo === "objeto" && e.entrada) {
        const { def, errores } = construirDef(e.entrada);
        if (!def) { res.errores.push(`${e.nombre}: ${errores[0]}`); return; }
        res.elementos.push({ ...copiaElemento(e), datos: { def } });
      } else if (e.tipo === "monstruo" && e.entrada) {
        const { monstruo, errores } = construirMonstruo(e.entrada);
        if (!monstruo) { res.errores.push(`${e.nombre}: ${errores[0]}`); return; }
        res.elementos.push({ ...copiaElemento(e), datos: monstruo });
      } else res.elementos.push(copiaElemento(e));
    });
    return res;
  }
  const { cols, filas: lista } = filas(t);
  const esMonstruo = cols.includes("ca") && (cols.includes("pg") || cols.includes("pgDados"));
  if (!cols.includes("nombre")) { res.errores.push("Falta la columna «nombre» (usa la plantilla)."); return res; }
  lista.forEach((f, i) => {
    const fila = `Fila ${i + 2}${f.nombre ? ` (${f.nombre})` : ""}`;
    if (esMonstruo) {
      const { monstruo, errores, avisos } = construirMonstruo(f);
      if (!monstruo) return res.errores.push(`${fila}: ${errores.join(" ")}`);
      avisos.forEach(a => res.avisos.push(`${fila}: ${a}`));
      res.elementos.push({ tipo: "monstruo", nombre: monstruo.nombre, datos: monstruo, entrada: f });
    } else {
      const { datos, errores: errEf } = filaAObjeto(f);
      errEf.forEach(a => res.avisos.push(`${fila}: ${a} (se ignora)`));
      const { def, errores, avisos } = construirDef(datos);
      if (!def) return res.errores.push(`${fila}: ${errores.join(" ")}`);
      avisos.forEach(a => res.avisos.push(`${fila}: ${a}`));
      res.elementos.push({ tipo: "objeto", nombre: def.nombre, datos: { def }, entrada: datos });
    }
  });
  if (!lista.length) res.errores.push("No hay filas debajo de los encabezados.");
  return res;
}

// ---------- Export ----------
export function exportarJson(b, elementos) {
  return JSON.stringify({ formato: FORMATO, version: 1, nombre: b.nombre, descripcion: b.descripcion || "",
    ...(b.origen ? { origen: b.origen } : {}), elementos: elementos.map(e => copiaElemento(e)) }, null, 2);
}
// CSV of one kind, from what was typed (entrada) when there is one.
export function exportarCsv(tipo, elementos) {
  const cols = COLUMNAS[tipo];
  const fila = (e) => {
    const x = e.entrada || {};
    if (tipo === "objeto") {
      const ef = (x.efectos || []).map(f => f.dano ? `${f.tipo} ${f.dano}` : f.car ? `${f.tipo} ${f.car} ${f.valor}` : `${f.tipo}+${f.valor}`).join("; ");
      return cols.map(c => c === "efectos" ? ef : c === "categoria" ? (x.categoriaArma || x.categoriaArmadura || "") : c === "propiedades" ? (x.propiedades || []).join(", ")
        : c === "consumible" || c === "sintonizacion" ? (x[c] ? "sí" : "") : c === "nombre" ? e.nombre : x[c] ?? "");
    }
    const m = e.datos || {};
    const lineas = (l = []) => l.map(a => `${a.nombre}: ${a.resumen || a.texto || ""}`).join(" | ");
    const val = { nombre: m.nombre, descripcion: m.descripcion, tamano: m.tamano, tipo: m.tipo, alineamiento: m.alineamiento, ca: m.ca, pg: m.pg, pgDados: m.pgDados,
      caminar: m.velocidad?.caminar, volar: m.velocidad?.volar, nadar: m.velocidad?.nadar, ...m.car, vd: m.vd,
      sentidos: (m.sentidos || []).map(s => `${s.tipo} ${s.pies}`).join(", "), idiomas: m.idiomas, resistencias: (m.resistencias || []).join(", "),
      inmunidades: (m.inmunidades || []).join(", "), rasgos: lineas(m.rasgos), acciones: lineas(m.acciones), reacciones: lineas(m.reacciones) };
    return cols.map(c => x[c] ?? val[c] ?? "");
  };
  return aCsv([cols, ...elementos.filter(e => e.tipo === tipo).map(fila)]);
}
