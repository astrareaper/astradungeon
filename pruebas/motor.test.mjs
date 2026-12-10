// Runs the automatic build for every class × species × background and checks the results.
// Usage: node pruebas/motor.test.mjs
import { readFileSync } from "node:fs";
import { indexar } from "../js/srd.js";
import { construirAutomatico, calcular, cambiarPaquete } from "../js/reglas.js";
import { sugerir, aplicarNivel, nivelesPendientes } from "../js/subida.js";
import { generarPregenerado } from "../js/pregenerado.js";

const leer = (n) => JSON.parse(readFileSync(new URL(`../datos/srd/${n}.json`, import.meta.url)));
const srd = indexar({ clases: leer("clases"), origenes: leer("origenes"), conjuros: leer("conjuros"), equipo: leer("equipo"), reglas: leer("reglas"), niveles: leer("niveles"), magicos: leer("magicos") });

let n = 0, errores = [];
for (const c of srd.listaClases) for (const e of srd.listaEspecies) for (const t of srd.listaTrasfondos) {
  n++;
  try {
    const hoja = construirAutomatico(srd, { clase: c.id, especie: e.id, trasfondo: t.id });
    const r = calcular(srd, hoja);
    const pref = `${c.id}/${e.id}/${t.id}`;
    const comp = r.habilidades.filter(h => h.competente).length;
    const esperado = c.habilidades.elegir + 2 + (e.elecciones || []).filter(x => x.tipo === "habilidad").length
      + hoja.elecciones.dotes.filter(d => d.habilidades).reduce((s, d) => s + d.habilidades.length, 0);
    if (comp !== esperado) errores.push(`${pref}: ${comp} habilidades, esperaba ${esperado}`);
    if (!(r.ca >= 10 && r.ca <= 20)) errores.push(`${pref}: CA ${r.ca}`);
    if (!(r.pgMax >= 6)) errores.push(`${pref}: PG ${r.pgMax}`);
    if (c.conjuros) {
      const mc = r.magia.clase;
      if (mc.trucos.length < (c.progresion.trucos?.[0] || 0)) errores.push(`${pref}: faltan trucos`);
      if (mc.preparados.length !== c.progresion.preparados[0]) errores.push(`${pref}: preparados ${mc.preparados.length}`);
      if (new Set(mc.trucos).size !== mc.trucos.length) errores.push(`${pref}: trucos repetidos`);
    }
    for (const id of [...(r.magia.clase?.trucos || []), ...(r.magia.clase?.preparados || [])]) if (!srd.conjuros[id]) errores.push(`${pref}: conjuro ${id}`);
    for (const o of r.magia.otros) for (const id of [...o.trucos, ...o.conjuros]) if (!srd.conjuros[id]) errores.push(`${pref}: conjuro ${id}`);
    if (!r.ataques.length && c.id !== "mago") errores.push(`${pref}: sin ataques`);
    cambiarPaquete(srd, hoja, "clase", "B");
    calcular(srd, hoja);
  } catch (err) { errores.push(`${c.id}/${e.id}/${t.id}: ${err.stack.split("\n").slice(0, 2).join(" ")}`); }
}
console.log(`${n} combinaciones, ${errores.length} errores`);
errores.slice(0, 25).forEach(e => console.log(" -", e));

// Show two sample characters
for (const ej of [{ clase: "guerrero", especie: "enano", trasfondo: "soldado" }, { clase: "mago", especie: "elfo", trasfondo: "sabio" }, { clase: "monje", especie: "humano", trasfondo: "acolito" }]) {
  const h = construirAutomatico(srd, ej); const r = calcular(srd, h);
  console.log(`\n${ej.clase}/${ej.especie}/${ej.trasfondo}: CA ${r.ca} (${r.caDetalle}), PG ${r.pgMax}, Ini ${r.iniciativa}, Vel ${r.velocidad}, PP ${r.percepcionPasiva}`);
  console.log("  car:", Object.entries(r.caracteristicas).map(([k, v]) => `${k}${v.valor}`).join(" "));
  console.log("  hab:", r.habilidades.filter(x => x.competente).map(x => `${x.id}${x.bono >= 0 ? "+" : ""}${x.bono}${x.pericia ? "*" : ""}`).join(" "));
  console.log("  atq:", r.ataques.map(a => `${a.nombre} +${a.bono} ${a.dano}${a.maestria ? " [" + a.maestria + "]" : ""}`).join(" | "));
  if (r.magia.clase) console.log("  magia:", r.magia.clase.cd, r.magia.clase.trucos.join(","), "/", r.magia.clase.preparados.join(","), "slots", r.magia.clase.espacios);
  r.magia.otros.forEach(o => console.log("  otros:", o.fuente, o.trucos.join(","), o.conjuros.join(",")));
  console.log("  dotes:", h.elecciones.dotes.map(d => d.id + (d.habilidades ? "(" + d.habilidades + ")" : "")).join(", "), "| idiomas:", h.elecciones.idiomas.join(", "), "| oro", h.inventario.oro);
}

// Level every class from 1 to 20 with the assistant's suggested picks and check the result.
let erroresNivel = [];
for (const c of srd.listaClases) {
  let hoja = construirAutomatico(srd, { clase: c.id, especie: "humano", trasfondo: "soldado" });
  try {
    for (let n = 2; n <= 20; n++) {
      hoja.identidad.nivel = n;
      hoja = aplicarNivel(srd, hoja, n, sugerir(srd, hoja, n));
      const r = calcular(srd, hoja);
      for (const x of r.rasgos) if (/\{\w+\}/.test(x.texto)) erroresNivel.push(`${c.id} ${n}: placeholder in ${x.nombre}`);
      for (const x of r.rasgos) if (x.usos != null && !(x.usos >= 1)) erroresNivel.push(`${c.id} ${n}: ${x.nombre} uses ${x.usos}`);
      for (const k of Object.keys(r.caracteristicas)) if (r.caracteristicas[k].valor > 30) erroresNivel.push(`${c.id} ${n}: ${k} ${r.caracteristicas[k].valor}`);
      for (const id of [...(r.magia.clase?.trucos || []), ...(r.magia.clase?.preparados || []), ...(r.magia.clase?.siempre || [])]) if (!srd.conjuros[id]) erroresNivel.push(`${c.id} ${n}: conjuro ${id}`);
    }
    const r = calcular(srd, hoja);
    if (!r.subclase) erroresNivel.push(`${c.id}: no subclass at 20`);
    if (nivelesPendientes(srd, hoja).length) erroresNivel.push(`${c.id}: pending levels ${nivelesPendientes(srd, hoja)}`);
    if (c.conjuros && r.magia.clase.preparados.length !== c.progresion.preparados[19]) erroresNivel.push(`${c.id}: ${r.magia.clase.preparados.length} prepared at 20`);
  } catch (err) { erroresNivel.push(`${c.id}: ${err.stack.split("\n").slice(0, 2).join(" ")}`); }
}
console.log(`\nSubida 1→20 de ${srd.listaClases.length} clases: ${erroresNivel.length} errores`);
erroresNivel.slice(0, 25).forEach(e => console.log(" -", e));

// Pregenerated characters: every class at several levels, random origins (fixed seed so runs repeat).
let semilla = 7;
const azar = () => ((semilla = (semilla * 16807) % 2147483647) - 1) / 2147483646;
const erroresPre = [];
for (const c of srd.listaClases) for (const nivel of [1, 3, 5, 9, 11, 17, 20]) for (let i = 0; i < 4; i++) {
  try {
    const h = generarPregenerado(srd, { clase: c.id, nivel }, azar);
    const r = calcular(srd, h);
    if (h.identidad.nivel !== nivel) erroresPre.push(`${c.id} ${nivel}: nivel ${h.identidad.nivel}`);
    if (nivelesPendientes(srd, h).length) erroresPre.push(`${c.id} ${nivel}: pending ${nivelesPendientes(srd, h)}`);
    if (!(h.estado.pg === r.pgMax && r.pgMax > 0)) erroresPre.push(`${c.id} ${nivel}: pg ${h.estado.pg}/${r.pgMax}`);
    if (!h.historia.nombre || !h.historia.apariencia) erroresPre.push(`${c.id} ${nivel}: sin nombre o apariencia`);
    if (nivel >= 3 && !r.subclase) erroresPre.push(`${c.id} ${nivel}: sin subclase`);
    if (JSON.stringify(h).includes("undefined")) erroresPre.push(`${c.id} ${nivel}: undefined`);
  } catch (err) { erroresPre.push(`${c.id} ${nivel}: ${err.stack.split("\n").slice(0, 2).join(" ")}`); }
}
console.log(`Pregenerados (12 clases × 7 niveles × 4): ${erroresPre.length} errores`);
erroresPre.slice(0, 25).forEach(e => console.log(" -", e));
if (errores.length || erroresNivel.length || erroresPre.length) process.exitCode = 1;

// Playground: level a character to 6 with the suggested picks, then back to 2 — the extra picks and spells go away.
{
  const { bajarNivel, aplicarNivel: aplicar, sugerir: sug, nivelesPendientes: pend } = await import("../js/subida.js");
  let h = construirAutomatico(srd, { clase: "mago", especie: "humano", trasfondo: srd.listaTrasfondos[0].id });
  const base = { trucos: [...h.elecciones.trucos], libro: [...h.elecciones.libro] };
  for (let n = 2; n <= 6; n++) { h.identidad.nivel = n; h = aplicar(srd, h, n, sug(srd, h, n)); }
  const b2 = bajarNivel(srd, h, 2);
  const ok = b2.identidad.nivel === 2 && !b2.elecciones.porNivel[3] && b2.elecciones.porNivel[2]
    && b2.elecciones.trucos.length <= h.elecciones.trucos.length && b2.elecciones.libro.length < h.elecciones.libro.length
    && base.libro.every(x => b2.elecciones.libro.includes(x)) && !pend(srd, b2).length;
  console.log(ok ? "Bajar de nivel: 0 errores" : `Bajar de nivel: ERROR ${JSON.stringify({ n: b2.identidad.nivel, pn: Object.keys(b2.elecciones.porNivel), libro: b2.elecciones.libro.length })}`);
  if (!ok) process.exitCode = 1;
  const b1 = bajarNivel(srd, h, 1);
  if (b1.identidad.nivel !== 1 || Object.keys(b1.elecciones.porNivel).length || b1.elecciones.trucos.join() !== base.trucos.join()) { console.log("Volver a nivel 1: ERROR"); process.exitCode = 1; }
}
