// Always-on numbers of homebrew traits (pure). A feat, species, background or subclass from a library — or a DM's custom
// trait — may carry up to MAX_EFECTOS_RASGO effects that the engine adds to the sheet all the time (rasgosPropios[].efectos).
// Design guide (plan-y-pendientes.md, "Guía de cálculos"): only numbers that are always on and always visible are
// automated (AC, saves, checks, initiative, speed, darkvision, resistances, spell DC/attack, ability scores, HP, skill and
// save proficiency). Anything situational (advantage, "once per turn", riders, reactions, conditions, damage dice of a
// homebrew attack) stays as text and is played at the table.

// [tipo, label, field]: field "valor" (default) | "car" (ability + value) | "car_sola" (ability, no value) | "dano" | "hab"
export const EFECTOS_RASGO = [
  ["ca", "+N a la CA"], ["salvaciones", "+N a todas las salvaciones"], ["pruebas", "+N a las pruebas de característica"],
  ["iniciativa", "+N a la iniciativa"], ["velocidad", "+N pies de velocidad"], ["vision", "Visión en la oscuridad (pies)"],
  ["resistencia", "Resistencia a un daño", "dano"], ["habilidad", "Competencia en una habilidad", "hab"],
  ["salvacion_comp", "Competencia en una salvación", "car_sola"], ["car_suma", "+N a una característica (máx. 20)", "car"],
  ["pg_por_nivel", "+N PG por nivel"], ["ataque_conjuro", "+N al ataque de conjuros"], ["cd_conjuro", "+N a la CD de conjuros"]
];
export const MAX_EFECTOS_RASGO = 3;
const CARS = ["fue", "des", "con", "int", "sab", "car"];
const DANOS = ["contundente", "cortante", "perforante", "ácido", "frío", "fuego", "fuerza", "necrótico", "psíquico", "radiante", "relámpago", "trueno", "veneno"];

// Typed rows ({tipo, valor, car, dano, hab}) → clean effects + errors (rules suggest: big numbers only warn).
export function validarEfectos(filas = [], habilidades = []) {
  const efectos = [], errores = [], avisos = [];
  for (const e of [].concat(filas || []).slice(0, MAX_EFECTOS_RASGO)) {
    const def = EFECTOS_RASGO.find(x => x[0] === e?.tipo);
    if (!def) continue;
    const campo = def[2] || "valor";
    const out = { tipo: e.tipo };
    if (campo === "dano") { if (!DANOS.includes(e.dano)) { errores.push("Elige el tipo de daño de la resistencia."); continue; } out.dano = e.dano; }
    else if (campo === "hab") { if (!habilidades.includes(e.hab)) { errores.push("Elige la habilidad."); continue; } out.hab = e.hab; }
    else if (campo === "car_sola") { if (!CARS.includes(e.car)) { errores.push("Elige la salvación."); continue; } out.car = e.car; }
    else {
      const valor = Math.floor(Number(e.valor));
      if (!valor) { errores.push(`Escribe el valor de «${def[1]}».`); continue; }
      out.valor = valor;
      if (campo === "car") { if (!CARS.includes(e.car)) { errores.push("Elige la característica."); continue; } out.car = e.car; out.max = 20; }
      if (["ca", "salvaciones", "pruebas", "iniciativa", "ataque_conjuro", "cd_conjuro", "car_suma"].includes(e.tipo) && Math.abs(valor) > 3) avisos.push(`${def[1].replace("N", valor)}: es mucho para un rasgo.`);
    }
    efectos.push(out);
  }
  return { efectos, errores, avisos };
}

// The effects of every custom trait on the sheet, each tagged with its source (shown in the breakdowns).
export const efectosDeRasgos = (hoja) => (hoja.rasgosPropios || [])
  .flatMap(r => (Array.isArray(r.efectos) ? r.efectos : []).filter(e => EFECTOS_RASGO.some(x => x[0] === e?.tipo)).map(e => ({ ...e, fuente: r.nombre || "Rasgo" })));
