// Provisions (pure): food the party carries, with "provision points". A long rest of the whole party costs 100 points,
// a short rest 25 (a quarter), when the campaign's rules ask for provisions. "Provisiones" (the party pack) covers a long
// rest by itself; smaller things add up. AstraDungeon's own starting list (not SRD text) to build on; the SRD's
// "Raciones (1 día)" count too. Each object is ordinary otherwise: it's carried, moved and traded like any other.
export const COSTE_DESCANSO = { largo: 100, corto: 25 };

// [id, nombre, puntos, peso lb, precio PO, resumen]
const LISTA = [
  ["provisiones", "Provisiones", 100, 10, 5, "Paquete de víveres para que todo el grupo haga un descanso largo."],
  ["prov_galleta", "Galleta de viaje", 3, 0.25, 0.05, "Dura y seca, aguanta semanas."],
  ["prov_pan", "Pan", 5, 0.5, 0.02, "Una hogaza del día o de ayer."],
  ["prov_queso", "Queso", 6, 0.5, 0.1, "Una cuña curada."],
  ["prov_manzana", "Manzana", 3, 0.3, 0.01, "Fruta fresca."],
  ["prov_bayas", "Bayas silvestres", 2, 0.2, 0.01, "Un puñado recogido en el camino."],
  ["prov_nueces", "Nueces", 3, 0.2, 0.02, "Una bolsita."],
  ["prov_setas", "Setas comestibles", 2, 0.2, 0.01, "Bien identificadas, mejor."],
  ["prov_huevos", "Huevos", 3, 0.3, 0.02, "Media docena con cuidado."],
  ["prov_verduras", "Verduras", 4, 0.5, 0.02, "Raíces y hojas para la olla."],
  ["prov_miel", "Miel", 4, 0.5, 0.1, "Un tarro pequeño."],
  ["prov_pescado_chico", "Pescado pequeño", 4, 0.5, 0.05, "Del arroyo, para uno."],
  ["prov_pescado_mediano", "Pescado mediano", 8, 1.5, 0.1, "Da para un par."],
  ["prov_pescado_grande", "Pescado grande", 15, 4, 0.3, "Una buena pieza de río o de mar."],
  ["prov_carne_seca", "Carne seca", 10, 1, 0.5, "Tiras saladas que no se echan a perder."],
  ["prov_carne_chica", "Carne (presa pequeña)", 8, 2, 0.1, "Conejo, ave… recién cazada."],
  ["prov_carne_mediana", "Carne (presa mediana)", 15, 5, 0.3, "Una porción de venado o jabalí."],
  ["prov_carne_grande", "Carne (presa grande)", 30, 20, 1, "Media pieza de caza mayor; hay que cargarla."],
  ["prov_estofado", "Estofado (olla)", 25, 6, 0.3, "Comida caliente para el campamento."],
  ["prov_vino", "Vino", 3, 2, 0.2, "Una botella para el ánimo."]
];
export const PROVISIONES = LISTA.map(([id, nombre, provision, peso, precio, resumen]) =>
  ({ id, nombre, tipo: "equipo", provision, peso, precio, resumen, consumible: true }));
// SRD items that also count as provisions
export const PROVISION_SRD = { raciones: 20 };

// Points of one object ({id, def?}) per unit.
export const puntosProvision = (srd, o) => srd.objetos[o.id]?.provision ?? o.def?.provision ?? 0;
