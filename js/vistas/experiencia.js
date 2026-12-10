// XP levelling, screens (A9): the party's XP card and "+ PX" on the DM's Grupo, how each sheet levels, giving XP
// (by hand or from an encounter) with notices, and the XP bar of a sheet. Rules in js/experiencia.js.
import { esc } from "../ui.js?v=202612100150";
import { guardarXpGrupo } from "../datos.js?v=202612100150";
import { guardarHojaCampana, controlDe } from "../personajes.js?v=202612100150";
import { enviarAviso } from "../avisos.js?v=202612100150";
import { umbral, nivelPorXp, progreso, progresionDe, listaParaSubir, subenConElGrupo, PROGRESIONES, xpDe, opcionesProgresion, xpConTope, nivelesDetras, limiteNivel, nivelesSobreLimite } from "../experiencia.js?v=202612100150";

const num = (n) => Number(n || 0).toLocaleString("es-MX");
// Without a stored value the party starts at the threshold of its highest level (nobody loses anything).
export const xpGrupoDe = (c, activas) => c.xpGrupo ?? umbral(Math.max(1, ...subenConElGrupo(activas).map(h => h.sheet.identidad.nivel || 1)));
export const grupoListo = (c, activas) => subenConElGrupo(activas).some(h => listaParaSubir({ ...c, xpGrupo: xpGrupoDe(c, activas) }, h, activas));

export function htmlBarraXp(p, etiqueta = "") {
  return `<div class="barra-xp" role="img" aria-label="Experiencia: ${num(p.xp)} de ${num(p.hasta)} PX">
    <div class="barra-xp-texto"><span>${esc(etiqueta || "Experiencia")}</span><span>${num(p.xp)} / ${num(p.hasta)} PX</span></div>
    <div class="barra-xp-pista"><span style="--pct:${p.pct}%"></span></div></div>`;
}

export function htmlExperienciaGrupo(c, activas) {
  const xp = xpGrupoDe(c, activas);
  const nivel = Math.max(1, ...subenConElGrupo(activas).map(h => h.sheet.identidad.nivel || 1));
  const p = progreso(xp, nivel);
  const individuales = activas.filter(h => progresionDe(h) === "individual");
  return `<section class="experiencia-grupo">
    <h3 class="titulo-seccion">Experiencia</h3>
    ${htmlBarraXp(p, `Grupo · nivel ${nivel}${nivelPorXp(xp) > nivel ? ` · ¡listos para nivel ${nivelPorXp(xp)}!` : ""}`)}
    <form id="form-xp" class="formulario en-linea">
      <label>PX por personaje <input name="cantidad" type="number" min="1" max="100000" required inputmode="numeric" placeholder="Ej. 150"></label>
      <label>Para <select name="destino"><option value="grupo">Todo el grupo</option>
        ${individuales.map(h => `<option value="${esc(h.id)}">${esc(h.name)} (experiencia propia)</option>`).join("")}</select></label>
      <label>Motivo <input name="motivo" maxlength="80" placeholder="Ej. Resolvieron el acertijo"></label>
      <button class="btn btn-primario" type="submit">+ PX</button>
    </form>
  </section>`;
}

// Under each party card (DM): its XP or rule, "Lista para subir" and the rule picker.
export function htmlProgresionPj(c, h, activas) {
  const p = progresionDe(h);
  const opciones = opcionesProgresion(h);
  if (!opciones.some(([v]) => v === p)) opciones.push(PROGRESIONES.find(([v]) => v === p));
  const atras = nivelesDetras(c, h, activas), sobre = nivelesSobreLimite(c, h, activas);
  const xp = p === "individual" ? xpDe(c, h) : null;
  const dueno = p === "dueno" ? activas.find(x => x.id === h.acompanaA) : null;
  return `<div class="progresion-pj">
    ${listaParaSubir({ ...c, xpGrupo: xpGrupoDe(c, activas) }, h, activas) ? `<span class="etiqueta etiqueta-lista">Lista para subir</span>` : ""}
    ${atras ? `<span class="etiqueta etiqueta-atras">${atras} niveles detrás del grupo</span>` : ""}
    ${sobre ? `<span class="etiqueta etiqueta-atras">${sobre} ${sobre === 1 ? "nivel" : "niveles"} sobre el límite</span>` : ""}
    <small>${p === "individual" ? `${num(xp)} PX propios` : p === "fijo" ? "Nivel fijo" : dueno ? `Sube con ${esc(dueno.name)}` : ""}</small>
    <label class="sr-only" for="prog-${esc(h.id)}">Cómo sube de nivel</label>
    <select id="prog-${esc(h.id)}" data-progresion="${esc(h.id)}" class="select-chico">${opciones.map(([v, t]) => `<option value="${v}" ${v === p ? "selected" : ""}>${t}</option>`).join("")}</select>
  </div>`;
}

// destino: "grupo" or a sheet id with its own XP. `porHoja`: extra sheet ids that get the same amount (encounters).
export async function darExperiencia({ cid, c, activas, cantidad, destino = "grupo", motivo = "", porHoja = [] }) {
  const texto = motivo ? ` · ${motivo}` : "";
  if (destino === "grupo") {
    const antes = xpGrupoDe(c, activas), despues = antes + cantidad;
    await guardarXpGrupo(cid, despues);
    await enviarAviso(cid, { tipo: "nivel", titulo: `El grupo ganó ${num(cantidad)} PX`, texto: `${num(despues)} PX cada uno${texto}`, para: "todos" }).catch(e => console.warn(e));
    const c2 = { ...c, xpGrupo: despues };
    const listos = subenConElGrupo(activas).filter(h => !listaParaSubir({ ...c, xpGrupo: antes }, h, activas) && listaParaSubir(c2, h, activas));
    if (listos.length) await enviarAviso(cid, { tipo: "nivel", titulo: `El grupo puede subir a nivel ${nivelPorXp(despues)}`, texto: "Súbelos desde Grupo cuando la historia lo permita.", para: "dm", enlace: `#/dm/c/${cid}/grupo` }).catch(e => console.warn(e));
  }
  const ids = [...new Set([...(destino !== "grupo" ? [destino] : []), ...porHoja])];
  for (const sid of ids) {
    const h = activas.find(x => x.id === sid);
    if (!h || progresionDe(h) !== "individual") continue;
    const hoja = structuredClone(h.sheet);
    const antes = xpDe(c, h);
    hoja.identidad.xp = Math.max(antes, xpConTope(c, activas, antes + cantidad, hoja.identidad.nivel || 1)); // gap safeguard
    const tope = hoja.identidad.xp < antes + cantidad ? ` (tope: nivel ${limiteNivel(c, activas)})` : "";
    await guardarHojaCampana(cid, h.id, hoja, h.sheet, { rol: "dm", tipo: "edit", motivo: `+${cantidad} PX${texto}${tope}` });
    if (controlDe(h) !== c.dmUid) await enviarAviso(cid, { tipo: "nivel", titulo: `${h.name} ganó ${num(cantidad)} PX`, texto: `${num(hoja.identidad.xp)} PX${texto}`, para: [controlDe(h)] }).catch(e => console.warn(e));
    if (nivelPorXp(hoja.identidad.xp) > (hoja.identidad.nivel || 1) && nivelPorXp(antes) <= (hoja.identidad.nivel || 1))
      await enviarAviso(cid, { tipo: "nivel", titulo: `${h.name} puede subir a nivel ${(hoja.identidad.nivel || 1) + 1}`, texto: "Súbelo desde Grupo.", para: "dm", enlace: `#/dm/c/${cid}/grupo` }).catch(e => console.warn(e));
  }
}

// What the sheet's XP bar shows (null when the sheet doesn't use XP here).
export function infoXp(c, h, activas) {
  if (!c || !h || !(c.reglas?.nivelacion === "experiencia" || c.levelingType === "xp")) return null;
  const p = progresionDe(h);
  if (p !== "grupo" && p !== "individual") return null;
  const xp = p === "grupo" ? xpGrupoDe(c, activas) : xpDe(c, h);
  return { p: progreso(xp, h.sheet.identidad.nivel || 1), etiqueta: p === "grupo" ? "Experiencia del grupo" : "Experiencia propia" };
}
