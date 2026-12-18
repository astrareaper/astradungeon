// Default profile avatars (pure): one per class (the class icons) and a few easy creatures, all own line drawings on a
// 40×40 grid, stroke only, drawn in the profile's accent colour. No uploaded images (owner's decision).
// `herramientas/generar_avatares.mjs` writes them as files to img/avatares/ (same drawings).
import { ICONOS_CLASE } from "./vistas/iconosClase.js?v=202612180009";
import { PALETA_PJ } from "./colores.js?v=202612180009";

const NOMBRES_CLASE = { barbaro: "Bárbaro", bardo: "Bardo", clerigo: "Clérigo", druida: "Druida", guerrero: "Guerrero", monje: "Monje",
  paladin: "Paladín", explorador: "Explorador", picaro: "Pícaro", hechicero: "Hechicero", brujo: "Brujo", mago: "Mago" };

export const CRIATURAS = {
  dragon: ["Dragón", `<path d="M5 30 C9 25 12 22 14 19 L11 9 L18 15 L21 6 L24 15 C30 15 35 18 36 22 L30 23 L33 27 L25 26 C20 31 12 32 5 30 Z M27 19 L28.5 19 M30 23 L26 23 M15 25 C18 26 20 25 22 23"/>`],
  calavera: ["Calavera", `<path d="M20 5 C11 5 7 11 7 17 C7 22 10 25 12 26 V32 H28 V26 C30 25 33 22 33 17 C33 11 29 5 20 5 Z M13.5 17 A3 3 0 1 0 13.51 17 Z M26.5 17 A3 3 0 1 0 26.51 17 Z M20 21 L18 25 H22 Z M16 32 V29 M20 32 V29 M24 32 V29"/>`],
  lobo: ["Lobo", `<path d="M8 6 L14 15 H26 L32 6 L33 20 L20 35 L7 20 Z M15 21 L17 22 M25 21 L23 22 M18 29 H22 L20 31 Z"/>`],
  arana: ["Araña", `<path d="M20 15 A4 4 0 1 0 20.01 15 Z M20 19 C14 19 13 25 13 27 C13 32 27 32 27 27 C27 25 26 19 20 19 Z M14 22 L6 18 L4 12 M14 25 L5 25 L3 30 M15 28 L8 33 M26 22 L34 18 L36 12 M26 25 L35 25 L37 30 M25 28 L32 33"/>`],
  fantasma: ["Fantasma", `<path d="M9 34 V17 C9 10 14 5 20 5 C26 5 31 10 31 17 V34 L27 30 L24 34 L20 30 L16 34 L13 30 Z M15.5 16 A1.5 2 0 1 0 15.51 16 Z M24.5 16 A1.5 2 0 1 0 24.51 16 Z M17 23 C18.5 25 21.5 25 23 23"/>`],
  cubo: ["Cubo gelatinoso", `<path d="M8 13 L20 7 L32 13 V27 L20 33 L8 27 Z M8 13 L20 19 L32 13 M20 19 V33 M14 22 A1.5 1.5 0 1 0 14.01 22 Z M25 24 A2.5 2.5 0 1 0 25.01 24 Z M13 15 A1 1 0 1 0 13.01 15 Z"/>`],
  murcielago: ["Murciélago", `<path d="M20 14 L22 10 L23 15 C27 13 33 12 37 15 C33 17 32 21 33 25 C30 22 27 22 24 24 L20 28 L16 24 C13 22 10 22 7 25 C8 21 7 17 3 15 C7 12 13 13 17 15 L18 10 Z"/>`],
  seta: ["Seta", `<path d="M5 20 C5 11 12 6 20 6 C28 6 35 11 35 20 Z M15 20 C15 26 14 31 13 34 H27 C26 31 25 26 25 20 M12 14 A2 2 0 1 0 12.01 14 Z M22 11 A2.5 2.5 0 1 0 22.01 11 Z M29 15 A1.5 1.5 0 1 0 29.01 15 Z"/>`],
  serpiente: ["Serpiente", `<path d="M30 8 C25 6 19 9 21 14 C23 19 31 18 31 24 C31 31 21 33 15 31 C10 29 7 25 8 22 C11 25 15 27 19 26 C23 25 24 22 20 20 C14 17 11 12 15 8 C19 4 26 4 30 8 Z M27 8 L27.5 8 M32 9 L35 8 M32 9 L35 11"/>`],
  dado: ["Dado", `<path d="M20 4 L34 12 V28 L20 36 L6 28 V12 Z M6 12 L20 20 L34 12 M20 20 V36 M20 12 L13 24 H27 Z"/>`]
};

// [{id, nombre, grupo, trazo}] — ids "clase:<id>" and "criatura:<id>".
export const AVATARES = [
  ...Object.entries(ICONOS_CLASE).map(([id, trazo]) => ({ id: `clase:${id}`, nombre: NOMBRES_CLASE[id], grupo: "clase", trazo })),
  ...Object.entries(CRIATURAS).map(([id, [nombre, trazo]]) => ({ id: `criatura:${id}`, nombre, grupo: "criatura", trazo }))
];
export const AVATAR_POR_DEFECTO = "criatura:dado";
export const avatarDe = (id) => AVATARES.find(a => a.id === id) || AVATARES.find(a => a.id === AVATAR_POR_DEFECTO);

// The avatar inline (stroke = currentColor, so the accent class sets it). `color` is an index into PALETA_PJ.
export function htmlAvatar(id, color = 0, { tamano = "", etiqueta = "" } = {}) {
  const a = avatarDe(id);
  const c = Number.isInteger(color) && color >= 0 && color < PALETA_PJ.length ? color : 0;
  return `<span class="avatar color-pj-${c} ${tamano ? `avatar-${tamano}` : ""}" ${etiqueta ? `role="img" aria-label="${etiqueta}"` : `aria-hidden="true"`}>
    <svg viewBox="0 0 40 40">${a.trazo}</svg></span>`;
}

// A standalone SVG file of an avatar (for img/avatares/).
export const archivoAvatar = (a, trazo = "#b4e7ea") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -6 52 52" width="104" height="104">
  <title>${a.nombre}</title>
  <circle cx="20" cy="20" r="25" fill="#101416" stroke="${trazo}" stroke-opacity=".45" stroke-width="1.5"/>
  <g fill="none" stroke="${trazo}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${a.trazo}</g>
</svg>
`;
