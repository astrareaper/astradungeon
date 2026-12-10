// Equipment slots: where each equipped object sits (hands, body, head…), two-handed and versatile weapons,
// magic items built on a base weapon/armor, attunement (max 3) and the magic effects that are active.
// Pure functions: the engine (js/reglas.js) and the sheet (js/vistas/hoja.js) use them.
import { registrarPropio } from "./objetosPropios.js?v=202612092018";

export const RANURAS = [
  ["mano_principal", "Mano principal"], ["mano_secundaria", "Mano secundaria"], ["cuerpo", "Armadura"],
  ["cabeza", "Cabeza"], ["capa", "Capa"], ["cuello", "Cuello"], ["guantes", "Guantes"], ["brazales", "Brazales"],
  ["cinturon", "Cinturón"], ["botas", "Botas"], ["anillo1", "Anillo 1"], ["anillo2", "Anillo 2"], ["ropa", "Ropa"]
];
export const NOMBRE_RANURA = Object.fromEntries(RANURAS);
const MANOS = ["mano_principal", "mano_secundaria"];
const ROPA = new Set(["ropa_de_viaje", "ropa_fina", "tunica", "disfraz"]);
const EN_MANO = new Set(["simbolo_sagrado", "foco_druidico", "foco_arcano", "antorcha", "lampara", "linterna_ojo_de_buey", "linterna_sorda"]);
export const MAX_SINTONIZADOS = 3;

// The rules definition an object plays as: a magic weapon/armor uses its base (chosen `o.base`, or its only option).
export function defDe(srd, o) {
  registrarPropio(srd, o);
  const d = srd.objetos[o.id];
  if (!d) return null;
  if (d.tipo !== "magico") return d;
  const baseId = o.base || (d.bases?.length === 1 ? d.bases[0] : null);
  const base = baseId ? srd.objetos[baseId] : null;
  if (base && (d.categoria === "arma" || d.categoria === "armadura")) return { ...base, id: o.id, nombre: d.nombre, magico: d, baseId };
  return { ...d, magico: d };
}

// Does it need a base chosen before it can be used (e.g. "Arma +1": which weapon)?
export const necesitaBase = (srd, o) => {
  const d = srd.objetos[o.id];
  return d?.tipo === "magico" && (d.categoria === "arma" || d.categoria === "armadura") && !o.base && (d.bases?.length || 0) > 1;
};

export const esDosManos = (d) => (d?.propiedades || []).some(p => p.startsWith("a dos manos"));
export const dadoVersatil = (d) => { const p = (d?.propiedades || []).find(x => x.startsWith("versátil")); return p ? /\((.+)\)/.exec(p)?.[1] : null; };

// Slots an object can go in ([] = not equippable).
export function ranurasPara(srd, o) {
  const d = defDe(srd, o);
  if (!d) return [];
  if (d.tipo === "arma") return MANOS;
  if (d.tipo === "armadura") return d.categoria === "escudo" ? MANOS : necesitaBase(srd, o) ? [] : ["cuerpo"];
  if (EN_MANO.has(o.id) || d.tipo === "foco") return MANOS;
  if (ROPA.has(o.id)) return ["ropa"];
  const r = d.magico?.ranura;
  if (!r || necesitaBase(srd, o)) return [];
  if (r === "mano") return MANOS;
  if (r === "anillo") return ["anillo1", "anillo2"];
  return [r];
}

const requiereSintonia = (srd, o) => !!srd.objetos[o.id]?.sintonizacion;

// Where everything sits. Honors `o.ranura` when valid and free; equipped objects without one (older sheets) take
// the first free slot that fits; what doesn't fit is a conflict (treated as not equipped and reported).
export function ocupacion(srd, hoja) {
  const objetos = hoja.inventario?.objetos || [];
  const slots = {};
  const conflictos = [];
  const colocar = (i, r) => {
    const o = objetos[i];
    const d = defDe(srd, o);
    const dos = d?.tipo === "arma" && (esDosManos(d) || (o.dosManos && dadoVersatil(d)));
    if (MANOS.includes(r) && dos) {
      if (slots.mano_principal != null || slots.mano_secundaria != null) return false;
      slots.mano_principal = i; slots.mano_secundaria = i;
      return true;
    }
    if (slots[r] != null) return false;
    slots[r] = i;
    return true;
  };
  const equipados = objetos.map((o, i) => ({ o, i })).filter(x => x.o.equipado);
  // first the ones with a saved slot, then the rest in inventory order
  for (const { o, i } of equipados.filter(x => x.o.ranura)) {
    if (!ranurasPara(srd, o).includes(o.ranura) || !colocar(i, o.ranura)) conflictos.push(i);
  }
  for (const { o, i } of equipados.filter(x => !x.o.ranura)) {
    const libre = ranurasPara(srd, o).find(r => slots[r] == null && colocar(i, r));
    if (!libre) conflictos.push(i);
  }
  const activos = new Set(Object.values(slots));
  return { slots, activos, conflictos };
}

// Equip object i: into `ranura` if given (else the first free fitting slot, else the first fitting one),
// unequipping whatever was there. Mutates the sheet. Returns the names of what was taken off.
export function equipar(srd, hoja, i, ranura = null) {
  const objetos = hoja.inventario.objetos;
  const o = objetos[i];
  const posibles = ranurasPara(srd, o);
  if (!posibles.length) return [];
  const { slots } = ocupacion(srd, hoja);
  const destino = ranura || posibles.find(r => slots[r] == null) || posibles[0];
  const d = defDe(srd, o);
  const dos = d?.tipo === "arma" && (esDosManos(d) || (o.dosManos && dadoVersatil(d)));
  const liberar = dos ? MANOS : [destino];
  const quitados = [];
  for (const r of liberar) {
    const j = slots[r];
    if (j != null && j !== i && objetos[j].equipado) {
      objetos[j].equipado = false; delete objetos[j].ranura;
      quitados.push(objetos[j]);
    }
  }
  o.equipado = true;
  o.ranura = dos ? "mano_principal" : destino;
  return quitados;
}

// "Reacomodar equipo" (older sheets): keeps what fits, saving its slot on the object, and takes off what doesn't fit
// (it goes back to the pack). Mutates the sheet. Returns the objects taken off.
export function reacomodar(srd, hoja) {
  const objetos = hoja.inventario.objetos;
  const { slots, conflictos } = ocupacion(srd, hoja);
  for (const i of conflictos) { objetos[i].equipado = false; delete objetos[i].ranura; }
  for (const [r, i] of Object.entries(slots)) {
    if (r === "mano_secundaria" && slots.mano_principal === i) continue; // two-handed: saved as the main hand
    objetos[i].ranura = r;
  }
  return conflictos.map(i => objetos[i]);
}

export function desequipar(hoja, i) {
  const o = hoja.inventario.objetos[i];
  o.equipado = false;
  delete o.ranura;
  delete o.dosManos;
}

// Magic effects in play: from equipped objects in a slot, or carried slotless ones (luckstone, bag of holding…);
// objects that require attunement only work while attuned (and only the first 3 count).
export function efectosActivos(srd, hoja, ocup = ocupacion(srd, hoja)) {
  const objetos = hoja.inventario?.objetos || [];
  const res = [];
  let sintonizados = 0;
  objetos.forEach((o, i) => {
    const d = srd.objetos[o.id];
    if (d?.tipo !== "magico") return;
    if (d.sintonizacion) {
      if (!o.sintonizado) return;
      sintonizados++;
      if (sintonizados > MAX_SINTONIZADOS) return;
    }
    const enUso = ranurasPara(srd, o).length ? ocup.activos.has(i) : true;
    if (!enUso) return;
    for (const e of d.efectos || []) res.push({ ...e, fuente: d.nombre, indice: i });
  });
  return { efectos: res, sintonizados };
}

// Ammunition a ranged weapon uses, as the inventory id.
export function municionDe(d) {
  const p = (d?.propiedades || []).find(x => x.startsWith("munición"));
  if (!p) return null;
  const tipo = /\((.+)\)/.exec(p)?.[1];
  if (tipo === "flecha") return "flechas";
  if (tipo === "virote") return "virotes";
  if (tipo === "aguja") return "agujas";
  if (tipo === "bala") return d.id === "honda" || d.baseId === "honda" ? "balas_de_honda" : "balas_de_fuego";
  return null;
}
