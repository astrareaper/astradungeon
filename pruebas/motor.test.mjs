// Runs the automatic build for every class × species × background and checks the results.
// Usage: node pruebas/motor.test.mjs
import { readFileSync } from "node:fs";
import { indexar } from "../js/srd.js";
import { construirAutomatico, calcular, cambiarPaquete } from "../js/reglas.js";

const leer = (n) => JSON.parse(readFileSync(new URL(`../datos/srd/${n}.json`, import.meta.url)));
const srd = indexar({ clases: leer("clases"), origenes: leer("origenes"), conjuros: leer("conjuros"), equipo: leer("equipo"), reglas: leer("reglas") });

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
