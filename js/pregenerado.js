// Pregenerated characters (DM): the DM picks class and level; species, background, lineage, size, name, age,
// looks and personality are random among the valid options; the class build and every level-up use the
// recommended picks (the same ones the builder and the level-up assistant suggest). Pure: no Firestore.
import { construirAutomatico, calcular } from "./reglas.js?v=202612091826";
import { sugerir, aplicarNivel } from "./subida.js?v=202612091826";

const NOMBRES = {
  draconido: ["Arjhan", "Balasar", "Kriv", "Medrash", "Nadarr", "Akra", "Biri", "Kava", "Sora", "Thava"],
  enano: ["Adrik", "Baern", "Dain", "Harbek", "Thorin", "Amber", "Bardryn", "Eldeth", "Gunnloda", "Vistra"],
  elfo: ["Adran", "Erevan", "Ivellios", "Soveliss", "Thamior", "Adrie", "Birel", "Lia", "Naivara", "Shava"],
  gnomo: ["Alston", "Boddynock", "Dimble", "Fonkin", "Zook", "Bimpnottin", "Carlin", "Ellyjobell", "Nissa", "Roywyn"],
  goliat: ["Aukan", "Eglath", "Gauthak", "Keothi", "Thotham", "Gae-Al", "Kuori", "Manneo", "Orilo", "Vaunea"],
  mediano: ["Alton", "Cade", "Merric", "Perrin", "Roscoe", "Andry", "Callie", "Kithri", "Lidda", "Seraphina"],
  humano: ["Alonso", "Darío", "Esteban", "Ramiro", "Tomás", "Alba", "Elena", "Inés", "Lucía", "Marisol"],
  orco: ["Dench", "Feng", "Holg", "Krusk", "Shump", "Baggi", "Emen", "Ovak", "Sutha", "Volen"],
  tiflin: ["Akmenos", "Damakos", "Kallista", "Mordai", "Skamos", "Bryseis", "Criella", "Nemeia", "Orianna", "Rieta"]
};
const APELLIDOS = ["de la Colina", "Piedraluna", "Vientoclaro", "del Río Gris", "Forjaferro", "Hojaserena", "Brasaviva",
  "Pasoligero", "Altomonte", "Sombraquieta", "Martillohondo", "de Puertoalba"];
// Typical adult age range per species (years).
const EDAD = { draconido: [15, 60], enano: [50, 250], elfo: [100, 500], gnomo: [40, 300], goliat: [18, 70],
  mediano: [20, 120], humano: [18, 60], orco: [14, 50], tiflin: [18, 80] };
const ALINEAMIENTOS = ["Legal bueno", "Neutral bueno", "Caótico bueno", "Legal neutral", "Neutral", "Caótico neutral"];
const PELO = ["negro", "castaño", "rubio", "pelirrojo", "canoso", "plateado", "rapado", "trenzado"];
const OJOS = ["oscuros", "grises", "verdes", "ámbar", "azules", "color miel"];
const RASGO = ["una cicatriz en la ceja", "manos llenas de callos", "voz grave", "un tatuaje en el brazo", "pecas",
  "un pendiente de plata", "postura muy recta", "sonrisa torcida", "ropa remendada con cuidado", "un colgante familiar"];
const PERSONALIDAD = ["Curioso hasta la imprudencia.", "Habla poco y observa mucho.", "Siempre tiene una broma a mano.",
  "Leal a quien se gana su confianza.", "Desconfía de los nobles.", "No soporta ver a alguien en apuros.",
  "Cuenta historias exageradas de sus hazañas.", "Ordenado y metódico en todo.", "Le cuesta pedir ayuda.",
  "Busca demostrar su valía ante su familia."];

const al = (lista, azar) => lista[Math.floor(azar() * lista.length)];

export function generarPregenerado(srd, { clase, nivel = 1 }, azar = Math.random) {
  nivel = Math.max(1, Math.min(20, Number(nivel) || 1));
  const especie = al(srd.listaEspecies, azar);
  const trasfondo = al(srd.listaTrasfondos, azar);
  // Species choices with a list of options (lineage, ancestry, legacy) are random; the spellcasting ability and
  // skills stay with the builder's recommendation, since they follow the class.
  const eleccionesEspecie = {};
  for (const el of especie.elecciones || []) {
    if (Array.isArray(el.opciones) && typeof el.opciones[0] === "object") eleccionesEspecie[el.id] = al(el.opciones, azar).id;
  }
  let hoja = construirAutomatico(srd, { clase, especie: especie.id, trasfondo: trasfondo.id, eleccionesEspecie });
  hoja.identidad.tamano = al(especie.tamano, azar);
  hoja.identidad.alineamiento = al(ALINEAMIENTOS, azar);

  for (let n = 2; n <= nivel; n++) {
    hoja.identidad.nivel = n;
    hoja = aplicarNivel(srd, hoja, n, sugerir(srd, hoja, n));
  }
  hoja.estado.pg = calcular(srd, hoja).pgMax;

  const [min, max] = EDAD[especie.id] || [18, 60];
  const edad = min + Math.floor(azar() * (max - min + 1));
  hoja.historia.nombre = `${al(NOMBRES[especie.id] || NOMBRES.humano, azar)} ${al(APELLIDOS, azar)}`;
  hoja.historia.apariencia = `${edad} años. Pelo ${al(PELO, azar)}, ojos ${al(OJOS, azar)} y ${al(RASGO, azar)}.`;
  hoja.historia.personalidad = al(PERSONALIDAD, azar);
  hoja.historia.notas = "Personaje pregenerado.";
  return hoja;
}
