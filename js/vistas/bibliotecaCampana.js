// Libraries in a campaign (phase D2): which of the DM's libraries the campaign uses, what players may see of each kind
// (Oculta / Solo lo revelado / Consultable), the DM's ⚙ → Bibliotecas screen (activation, reveal, player proposals),
// and the helpers the DM's tools use: library objects in the catalogs, library monsters in encounters, and revealing
// what reached the table.
import { esc, toast, conCarga, mensajeError } from "../ui.js?v=202612100300";
import { estado } from "../estado.js?v=202612100300";
import { cargarSrd } from "../srd.js?v=202612100300";
import { enviarAviso } from "../avisos.js?v=202612100300";
import { TIPOS_ELEMENTO, TIPOS_CON_VISIBILIDAD, VISIBILIDADES, visDe, nombreTipoElemento, objetoDeElemento, eidDeObjeto, resumenCuentas } from "../homebrew.js?v=202612100300";
import { LIBRO, misBibliotecas, elementosDe, activarEnCampana, copiasDeCampana, publicarEnCampana, quitarDeCampana, propuestasDe, resolverPropuesta, guardarElemento } from "../bibliotecas.js?v=202612100300";
import { htmlElemento } from "./misBibliotecas.js?v=202612100300";

// ---------- What the DM's tools can use (cached per campaign for a couple of minutes) ----------
const cache = new Map(); // cid → { en, elementos }
export async function prepararBibliotecas(c, forzar = false) {
  const activas = c?.bibliotecas || {};
  const k = cache.get(c.id);
  if (!forzar && k && Date.now() - k.en < 120000 && k.firma === JSON.stringify(Object.keys(activas).sort())) return k.elementos;
  const listas = await Promise.all(Object.keys(activas).map(bid => elementosDe(bid).then(l => l.map(e => ({ ...e, bid }))).catch(() => [])));
  const elementos = listas.flat();
  cache.set(c.id, { en: Date.now(), elementos, firma: JSON.stringify(Object.keys(activas).sort()) });
  return elementos;
}
const elementosCache = (cid) => cache.get(cid)?.elementos || [];
// Library objects for the catalogs (reward, offer, "+ Añadir objetos" on the DM's sheet).
export const objetosDeCampana = (cid) => elementosCache(cid).filter(e => e.tipo === "objeto").map(objetoDeElemento).filter(Boolean);
// Library monsters merged with the SRD bestiary for encounters (ids "lib_<eid>").
export function bestiarioConBiblioteca(b, cid) {
  const propios = elementosCache(cid).filter(e => e.tipo === "monstruo" && e.datos?.ca).map(e => ({ ...e.datos, id: `lib_${e.id}`, nombre: e.datos.nombre || e.nombre, en: "", propio: true, _el: e }));
  if (!propios.length) return b;
  const lista = [...propios, ...b.lista];
  return { lista, porId: { ...b.porId, ...Object.fromEntries(propios.map(m => [m.id, m])) } };
}
export const elementosDeCampana = (cid) => elementosCache(cid);
export const tiendasDeCampana = (cid) => elementosCache(cid).filter(e => e.tipo === "tienda");

// What reached the table becomes visible to the players when its kind is "Solo lo revelado".
async function revelar(c, elementos) {
  const porBib = new Map();
  for (const el of elementos) {
    if (!el || visDe(c.bibliotecas?.[el.bid], el.tipo) !== "revelado") continue;
    if (!porBib.has(el.bid)) porBib.set(el.bid, []);
    porBib.get(el.bid).push(el);
  }
  for (const [bid, els] of porBib) await publicarEnCampana(c.id, bid, els, "revelado");
}
export function revelarObjetos(c, objetos = []) {
  const els = objetos.map(o => eidDeObjeto(o.id)).filter(Boolean).map(eid => elementosCache(c.id).find(e => e.id === eid));
  return revelar(c, els).catch(e => console.warn(e));
}
export function revelarMonstruos(c, ids = []) {
  const els = ids.filter(id => String(id).startsWith("lib_")).map(id => elementosCache(c.id).find(e => e.id === id.slice(4)));
  return revelar(c, els).catch(e => console.warn(e));
}

// ---------- ⚙ → Bibliotecas (DM) ----------
export async function montarAjustesBibliotecas(contenedor, c, soyDmDe = () => true) {
  if (!contenedor) return;
  let libs, copias, propuestas, srd;
  try {
    [libs, copias, propuestas, srd] = await Promise.all([misBibliotecas(), copiasDeCampana(c.id), propuestasDe(c.id, true), cargarSrd()]);
  } catch (e) { contenedor.innerHTML = `<p class="error">${esc(mensajeError(e))}</p>`; return; }
  libs = [...libs.sort((a, b) => a.nombre.localeCompare(b.nombre)), { id: LIBRO, nombre: "Del libro", libro: true, cuentas: null }];
  const activas = c.bibliotecas || {};
  const pendientes = propuestas.filter(p => p.estado === "pendiente");
  const elementos = new Map(await Promise.all(Object.keys(activas).map(async bid => [bid, await elementosDe(bid).catch(() => [])])));
  const copiaDe = (bid, eid) => copias.find(x => x.bid === bid && x.eid === eid);
  contenedor.innerHTML = `
    ${pendientes.length ? `<section class="tarjeta destacada"><h2>Propuestas de jugadores</h2>
      ${pendientes.map(p => `<div class="propuesta" data-propuesta="${esc(p.id)}">
        <p><strong>${esc(p.deNombre)}</strong> propone:</p>${htmlElemento(srd, { ...p.elemento, id: p.id })}
        <div class="acciones"><label>Guardar en <select data-destino>${libs.filter(b => !b.origen).map(b => `<option value="${esc(b.id)}">${esc(b.nombre)}</option>`).join("")}</select></label>
          <button type="button" class="btn btn-chico btn-primario" data-aceptar-propuesta>Aceptar</button>
          <button type="button" class="btn btn-chico btn-peligro" data-rechazar-propuesta>Rechazar</button></div></div>`).join("")}
    </section>` : ""}
    <section class="tarjeta">
      <h2>Bibliotecas de esta campaña</h2>
      <p class="nota">Lo que actives lo usas en recompensas, ofertas, tiendas y encuentros. Los jugadores nunca leen tu biblioteca: solo ven copias de lo que tú
        dejes — <strong>Solo lo revelado</strong> (lo que ya apareció en la partida), <strong>Consultable</strong> (todo ese tipo) u <strong>Oculta</strong> (nada).
        Las notas privadas no se copian nunca.</p>
      <ul class="lista lista-activar">${libs.map(b => {
        const a = activas[b.id];
        const tipos = TIPOS_ELEMENTO.filter(([t]) => TIPOS_CON_VISIBILIDAD.includes(t) && (b.cuentas ? b.cuentas[t] : (elementos.get(b.id) || []).some(e => e.tipo === t) || !a));
        return `<li data-bib="${esc(b.id)}"><div class="fila-activar">
          <label class="casilla"><input type="checkbox" data-activar ${a ? "checked" : ""}> <strong>${esc(b.nombre)}</strong></label>
          <small>${esc(b.cuentas ? resumenCuentas(b.cuentas) || "vacía" : "solo tú")}</small></div>
          ${a ? `<div class="vis-tipos">${tipos.map(([t, p]) => `<label>${esc(p)} <select data-vis="${t}">${VISIBILIDADES.map(([v, txt]) => `<option value="${v}" ${visDe(a, t) === v ? "selected" : ""}>${txt}</option>`).join("")}</select></label>`).join("")}</div>
            ${(elementos.get(b.id) || []).filter(e => TIPOS_CON_VISIBILIDAD.includes(e.tipo) && visDe(a, e.tipo) === "revelado").length ? `<details class="revelar-lista"><summary>Revelar o esconder a mano</summary>
              <ul class="lista-simple">${(elementos.get(b.id) || []).filter(e => TIPOS_CON_VISIBILIDAD.includes(e.tipo) && visDe(a, e.tipo) === "revelado").map(e => `<li>${esc(nombreTipoElemento(e.tipo))}: ${esc(e.nombre)}
                ${copiaDe(b.id, e.id) ? `<button type="button" class="btn btn-chico" data-esconder="${esc(`${b.id}_${e.id}`)}">Esconder</button>` : `<button type="button" class="btn btn-chico" data-revelar-el="${esc(e.id)}">Revelar</button>`}</li>`).join("")}</ul></details>` : ""}` : ""}
        </li>`;
      }).join("")}</ul>
      <p class="nota">Los jugadores ven ${copias.length} ${copias.length === 1 ? "elemento" : "elementos"} de tus bibliotecas en Biblioteca › De tus campañas.</p>
    </section>`;

  const recargar = async () => { const { leerCampana } = await import("../datos.js?v=202612100300"); const nueva = await leerCampana(c.id); Object.assign(c, nueva); cache.delete(c.id); montarAjustesBibliotecas(contenedor, c); };
  // Applying a kind's visibility: consultable copies everything of that kind; oculta removes it; revelado keeps what was revealed.
  async function aplicar(bid, a, antes) {
    const els = elementos.get(bid) || await elementosDe(bid);
    for (const t of TIPOS_CON_VISIBILIDAD) {
      const ahora = a ? visDe(a, t) : "oculta", era = antes ? visDe(antes, t) : "oculta";
      if (ahora === era && a && antes) continue;
      const deTipo = els.filter(e => e.tipo === t);
      if (ahora === "consultable") await publicarEnCampana(c.id, bid, deTipo, "consultable");
      const quitar = copias.filter(x => x.bid === bid && x.tipo === t && (ahora === "oculta" || (ahora === "revelado" && x.motivo === "consultable"))).map(x => x.id);
      if (quitar.length) await quitarDeCampana(c.id, quitar);
    }
  }
  contenedor.querySelectorAll("[data-activar]").forEach(ch => {
    ch.onchange = async () => {
      const li = ch.closest("[data-bib]"), bid = li.dataset.bib;
      const b = libs.find(x => x.id === bid);
      ch.disabled = true;
      try {
        const nueva = ch.checked ? { nombre: b.nombre, ver: {} } : null;
        await activarEnCampana(c.id, bid, nueva);
        await aplicar(bid, nueva, activas[bid]);
        toast(ch.checked ? `«${b.nombre}» activa en la campaña` : `«${b.nombre}» ya no se usa aquí`);
        await recargar();
      } catch (e) { ch.disabled = false; toast(mensajeError(e), "error"); }
    };
  });
  contenedor.querySelectorAll("[data-vis]").forEach(sel => {
    sel.onchange = async () => {
      const bid = sel.closest("[data-bib]").dataset.bib;
      const antes = activas[bid];
      const nueva = { ...antes, ver: { ...(antes.ver || {}), [sel.dataset.vis]: sel.value } };
      sel.disabled = true;
      try { await activarEnCampana(c.id, bid, nueva); await aplicar(bid, nueva, antes); toast("Visibilidad guardada"); await recargar(); }
      catch (e) { sel.disabled = false; toast(mensajeError(e), "error"); }
    };
  });
  contenedor.querySelectorAll("[data-revelar-el]").forEach(bt => {
    bt.onclick = () => conCarga(bt, async () => {
      const bid = bt.closest("[data-bib]").dataset.bib;
      const el = (elementos.get(bid) || []).find(e => e.id === bt.dataset.revelarEl);
      await publicarEnCampana(c.id, bid, [el], "revelado");
      toast(`«${el.nombre}» revelado`); await recargar();
    });
  });
  contenedor.querySelectorAll("[data-esconder]").forEach(bt => {
    bt.onclick = () => conCarga(bt, async () => { await quitarDeCampana(c.id, [bt.dataset.esconder]); toast("Escondido"); await recargar(); });
  });
  contenedor.querySelectorAll("[data-propuesta]").forEach(caja => {
    const p = propuestas.find(x => x.id === caja.dataset.propuesta);
    caja.querySelector("[data-aceptar-propuesta]").onclick = (ev) => conCarga(ev.currentTarget, async () => {
      const bid = caja.querySelector("[data-destino]").value;
      const todos = await elementosDe(bid);
      await guardarElemento(bid, { ...p.elemento, propuestoPor: p.deNombre }, todos);
      await resolverPropuesta(c.id, p.id, "aceptada");
      await enviarAviso(c.id, { tipo: "biblioteca", titulo: `${p.elemento.nombre}: tu DM lo aceptó`, texto: "Ya forma parte de sus bibliotecas.", para: [p.deUid] }).catch(e => console.warn(e));
      toast("Aceptado en tu biblioteca"); await recargar();
    });
    caja.querySelector("[data-rechazar-propuesta]").onclick = (ev) => conCarga(ev.currentTarget, async () => {
      await resolverPropuesta(c.id, p.id, "rechazada");
      await enviarAviso(c.id, { tipo: "biblioteca", titulo: `${p.elemento.nombre}: tu DM no lo usará`, texto: "", para: [p.deUid] }).catch(e => console.warn(e));
      toast("Rechazada"); await recargar();
    });
  });
}
