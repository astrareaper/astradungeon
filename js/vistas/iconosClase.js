// Class icons for the encounter tokens (40×40, stroke only, Astra style). Own simple drawings.
export const ICONOS_CLASE = {
  barbaro: `<path d="M12 34 L26 12 M22 8 C30 6 35 11 33 19 C30 16 27 15 24 14 Z M24 14 C21 15 19 18 18 21"/>`, // axe
  bardo: `<path d="M11.5 30 A4.5 4 0 1 0 20.5 30 A4.5 4 0 1 0 11.5 30 Z M20.5 30 V7 L31 10 V15 L20.5 12"/>`, // note
  clerigo: `<path d="M20 13 A7 7 0 1 0 20.01 13 Z M20 3 V8 M20 32 V37 M3 20 H8 M32 20 H37 M8 8 L11.5 11.5 M28.5 28.5 L32 32 M32 8 L28.5 11.5 M11.5 28.5 L8 32"/>`, // sun
  druida: `<path d="M8 32 C8 16 18 7 33 7 C33 22 24 32 8 32 Z M8 32 L24 16"/>`, // leaf
  guerrero: `<path d="M9 31 L29 11 L32 8 L33 7 M26 8 L32 14 M9 31 L7 33 M12 28 L8 24 M8 9 L28 29 M11 8 L8 11 M28 29 L31 32"/>`, // crossed swords
  monje: `<path d="M13 34 V19 A2 2 0 0 1 17 19 V10 A2 2 0 0 1 21 10 V18 V8 A2 2 0 0 1 25 8 V18 V11 A2 2 0 0 1 29 11 V25 A9 9 0 0 1 20 34 Z"/>`, // open hand
  paladin: `<path d="M20 5 L32 9 V19 C32 27 26 32 20 35 C14 32 8 27 8 19 V9 Z M20 12 V27 M14 18 H26"/>`, // shield with cross
  explorador: `<path d="M10 33 C6 24 6 16 10 7 M10 7 L10 33 M10 20 H34 M30 16 L34 20 L30 24 M14 17 L10 20 L14 23"/>`, // bow and arrow
  picaro: `<path d="M27 5 L31 9 L17 25 L13 21 Z M12 22 L18 28 M15 25 L8 32 M8 32 L7 33"/>`, // dagger
  hechicero: `<path d="M20 4 L23.5 16.5 L36 20 L23.5 23.5 L20 36 L16.5 23.5 L4 20 L16.5 16.5 Z"/>`, // spark
  brujo: `<path d="M4 20 C10 11 30 11 36 20 C30 29 10 29 4 20 Z M20 15 A5 5 0 1 0 20.01 15 Z"/>`, // eye
  mago: `<path d="M20 10 C16 7 10 7 5 8 V31 C10 30 16 30 20 33 C24 30 30 30 35 31 V8 C30 7 24 7 20 10 Z M20 10 V33"/>` // book
};
export const svgClase = (clase) => `<svg viewBox="0 0 40 40" aria-hidden="true">${ICONOS_CLASE[clase] || `<path d="M20 6 A14 14 0 1 0 20.01 6 Z"/>`}</svg>`;
