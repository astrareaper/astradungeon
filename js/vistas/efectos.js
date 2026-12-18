// "Números que la hoja calcula sola": up to 3 optional rows inside a closed fold, shared by the library editors (feat,
// species, background, subclass) and the DM's custom trait form. Everything else about the trait stays as text.
import { esc } from "../ui.js?v=202612172250";
import { EFECTOS_RASGO, MAX_EFECTOS_RASGO, validarEfectos } from "../efectos.js?v=202612172250";
import { textoEfecto } from "../objetos.js?v=202612172250";

const CARS = ["fue", "des", "con", "int", "sab", "car"];
const DANOS = ["contundente", "cortante", "perforante", "ácido", "frío", "fuego", "fuerza", "necrótico", "psíquico", "radiante", "relámpago", "trueno", "veneno"];

export function htmlEfectosRasgo(srd, efectos = []) {
  const fila = (i, e = {}) => `<div class="fila-efecto" data-ef="${i}">
    <select name="ef_tipo_${i}" aria-label="Número ${i + 1}"><option value="">—</option>${EFECTOS_RASGO.map(([v, t]) => `<option value="${v}" ${e.tipo === v ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>
    <input name="ef_valor_${i}" type="number" class="cantidad-corta" aria-label="Valor" placeholder="N" value="${e.valor ?? ""}">
    <select name="ef_car_${i}" aria-label="Característica">${CARS.map(k => `<option value="${k}" ${e.car === k ? "selected" : ""}>${k.toUpperCase()}</option>`).join("")}</select>
    <select name="ef_dano_${i}" aria-label="Tipo de daño">${DANOS.map(d => `<option value="${d}" ${e.dano === d ? "selected" : ""}>${d}</option>`).join("")}</select>
    <select name="ef_hab_${i}" aria-label="Habilidad">${srd.listaHabilidades.map(h => `<option value="${h.id}" ${e.hab === h.id ? "selected" : ""}>${esc(h.nombre)}</option>`).join("")}</select>
  </div>`;
  return `<details class="efectos-rasgo" ${efectos.length ? "open" : ""}><summary>Números que la hoja calcula sola (opcional)</summary>
    <p class="nota">Solo lo que vale siempre: CA, salvaciones, iniciativa, velocidad, visión, resistencias, competencias, características, PG.
      Lo que depende de la situación (ventaja, una vez por turno, reacciones, daño extra) déjalo en el texto: se juega en la mesa.</p>
    ${Array.from({ length: MAX_EFECTOS_RASGO }, (_, i) => fila(i, efectos[i])).join("")}
  </details>`;
}

export const filasEfectos = (form) => Array.from({ length: MAX_EFECTOS_RASGO }, (_, i) => {
  const v = (k) => form.elements[`ef_${k}_${i}`]?.value;
  return { tipo: v("tipo"), valor: v("valor"), car: v("car"), dano: v("dano"), hab: v("hab") };
}).filter(e => e.tipo);

// → {efectos, error}
export function leerEfectosRasgo(srd, form) {
  const { efectos, errores } = validarEfectos(filasEfectos(form), srd.listaHabilidades.map(h => h.id));
  return { efectos, error: errores[0] || null };
}

// Shows only the field each row needs.
export function activarEfectosRasgo(form) {
  const ajustar = () => form.querySelectorAll("[data-ef]").forEach(f => {
    const t = f.querySelector("select[name^=ef_tipo]").value;
    const campo = EFECTOS_RASGO.find(x => x[0] === t)?.[2] || "valor";
    f.querySelector("input").hidden = !t || !["valor", "car"].includes(campo);
    f.querySelector("select[name^=ef_car]").hidden = !t || !["car", "car_sola"].includes(campo);
    f.querySelector("select[name^=ef_dano]").hidden = campo !== "dano";
    f.querySelector("select[name^=ef_hab]").hidden = campo !== "hab";
  });
  form.addEventListener("change", ajustar);
  ajustar();
}

export const textoEfectos = (efectos = []) => efectos.map(textoEfecto).filter(Boolean).join(" · ");
