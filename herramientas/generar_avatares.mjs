// Writes every default avatar (js/avatares.js) as an SVG file in img/avatares/<grupo>-<id>.svg.
// Run: node herramientas/generar_avatares.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { AVATARES, archivoAvatar } from "../js/avatares.js";

const dir = new URL("../img/avatares/", import.meta.url);
mkdirSync(dir, { recursive: true });
for (const a of AVATARES) writeFileSync(new URL(`${a.id.replace(":", "-")}.svg`, dir), archivoAvatar(a));
console.log(`${AVATARES.length} avatares en img/avatares/`);
