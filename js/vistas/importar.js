// "Importar personaje" (paste or upload a JSON → preview with what was recognised → save as a personal original)
// and "Exportar JSON" (download a character's sheet).
import { esc, toast, conCarga } from "../ui.js?v=202612060317";
import { crearPersonaje } from "../personajes.js?v=202612060317";
import { leerImportacion, exportarPersonaje, nombreArchivo } from "../importar.js?v=202612060317";

export function descargarPersonaje(hoja, extra = {}) {
  const datos = exportarPersonaje(hoja, extra);
  const url = URL.createObjectURL(new Blob([JSON.stringify(datos, null, 2)], { type: "application/json" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: nombreArchivo(datos.nombre) });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function htmlImportar() {
  return `<section id="importar" class="tarjeta" hidden>
    <h2>Importar personaje</h2>
    <p class="sub">Pega el JSON del personaje o sube el archivo. Antes de guardar verás qué se reconoció y qué falta.</p>
    <div class="formulario">
      <label>Archivo <input type="file" id="importar-archivo" accept=".json,application/json"></label>
      <label>O pega el texto <textarea id="importar-texto" rows="6" spellcheck="false" placeholder='{ "formato": "astradungeon", "version": 1, … }'></textarea></label>
      <div class="acciones">
        <button class="btn btn-primario" id="importar-revisar">Revisar</button>
        <button class="btn" id="importar-cancelar" type="button">Cancelar</button>
      </div>
    </div>
    <div id="importar-vista"></div>
  </section>`;
}

// Wires the panel; the button that opens it is the caller's (`abrir`). perfil: "player" | "dm".
export function montarImportar(vista, srd, { perfil, abrir, destino }) {
  const panel = vista.querySelector("#importar");
  const texto = panel.querySelector("#importar-texto");
  const salida = panel.querySelector("#importar-vista");
  abrir.onclick = () => { panel.hidden = false; texto.focus(); };
  panel.querySelector("#importar-cancelar").onclick = () => { panel.hidden = true; salida.innerHTML = ""; };
  panel.querySelector("#importar-archivo").onchange = async (ev) => {
    const f = ev.target.files?.[0];
    if (f) texto.value = await f.text();
  };
  panel.querySelector("#importar-revisar").onclick = () => {
    const res = leerImportacion(srd, texto.value);
    const lista = (titulo, items, clase = "") => items.length ? `<h3>${titulo}</h3><ul class="lista-importar ${clase}">${items.map(t => `<li>${esc(t)}</li>`).join("")}</ul>` : "";
    if (!res.hoja) {
      salida.innerHTML = `<div class="importar-resultado">${lista("No se puede importar", res.errores, "errores")}${lista("Avisos", res.avisos)}</div>`;
      return;
    }
    const r = res.resumen;
    salida.innerHTML = `<div class="importar-resultado">
      <p><strong>${esc(res.nombre)}</strong> · ${esc(r.especie || "")} · ${esc(r.clase)} ${r.nivel}${r.subclase ? ` (${esc(r.subclase)})` : ""}</p>
      <p class="nota">PG ${r.pg} · CA ${r.ca} · FUE ${r.car.fue} · DES ${r.car.des} · CON ${r.car.con} · INT ${r.car.int} · SAB ${r.car.sab} · CAR ${r.car.car}</p>
      ${lista("Notas de la conversión", res.notas)}
      ${lista("Avisos", res.avisos)}
      <div class="acciones"><button class="btn btn-primario" id="importar-guardar">Guardar personaje</button></div>
    </div>`;
    salida.querySelector("#importar-guardar").onclick = (ev) => conCarga(ev.currentTarget, async () => {
      const id = await crearPersonaje(res.hoja, { importado: true, notasImportacion: res.notas }, perfil);
      toast(`${res.nombre} importado`);
      location.hash = destino(id);
    });
  };
}
