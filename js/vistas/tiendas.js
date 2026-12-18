// Shops in the Comercio tab (phase D5). The DM opens a shop from a library active in the campaign (stock and prices come
// from the library; the campaign keeps its own copy, so selling lowers the stock here only), closes it, and answers
// purchase requests with an offer (the usual trade: the player accepts, pays and receives in one transaction).
// Players see the open shops, ask to buy, and can cancel a request.
import { esc, toast, conCarga } from "../ui.js?v=202612172239";
import { estado, nombreEnPerfil } from "../estado.js?v=202612172239";
import { fichaObjeto } from "../objetos.js?v=202612172239";
import { htmlFichaObjeto, activarFichas } from "./objetos.js?v=202612172239";
import { enviarAviso } from "../avisos.js?v=202612172239";
import { ofrecerCompra } from "../convoy.js?v=202612172239";
import { tiendasDe, abrirTienda, editarTienda, pedirEnTienda, pedidosDe, resolverPedido, devolverExistencias } from "../bibliotecas.js?v=202612172239";
import { prepararBibliotecas, tiendasDeCampana, revelarObjetos } from "./bibliotecaCampana.js?v=202612172239";

const objetoDe = (o, cantidad = 1) => ({ id: o.id, nombre: o.nombre, cantidad, ...(o.def ? { def: o.def } : {}),
  ...(o.descripcion ? { descripcion: o.descripcion } : {}), ...(o.consumible ? { consumible: true } : {}) });
const hayStock = (o, n = 1) => o.stock == null || o.stock >= n;

export async function montarTiendas(caja, { cid, c, srd, soyDm, miHoja = null, grupo = [] }) {
  if (!caja) return;
  let tiendas, pedidos;
  try {
    if (soyDm) await prepararBibliotecas(c);
    tiendas = await tiendasDe(cid, soyDm);
    if (soyDm) await devolverExistencias(cid, tiendas).catch(e => console.warn(e)); // turned-down offers give their stock back
    pedidos = (await Promise.all(tiendas.map(t => pedidosDe(cid, t.id, soyDm).catch(() => [])))).flat();
  } catch (e) { caja.innerHTML = `<p class="nota">No se pudieron cargar las tiendas.</p>`; console.warn(e); return; }
  const deLibreria = soyDm ? tiendasDeCampana(cid) : [];
  const sinAbrir = deLibreria.filter(el => !tiendas.some(t => t.id === `${el.bid}_${el.id}`));
  const abiertas = tiendas.filter(t => t.abierta);
  const pend = (tid) => pedidos.filter(p => p.tid === tid && p.estado === "pendiente");
  const linea = (t, o, i) => {
    const f = fichaObjeto(srd, objetoDe(o));
    const mio = !soyDm && miHoja ? pedidos.find(p => p.tid === t.id && p.itemId === o.id && p.estado === "pendiente") : null;
    const lado = `<strong class="precio-tienda">${o.precio != null ? `${o.precio} PO` : "a convenir"}</strong>${o.stock != null ? `<small>quedan ${o.stock}</small>` : ""}`;
    const cuerpo = soyDm ? "" : mio ? `<p class="nota">Pedido enviado · <button type="button" class="btn-texto" data-cancelar-pedido="${esc(mio.id)}" data-tid="${esc(t.id)}">Cancelar</button></p>`
      : hayStock(o) && miHoja ? `<div class="acciones"><input type="number" class="cantidad-corta" data-cuantos min="1" max="${o.stock ?? 20}" value="1" aria-label="Cuántos">
          <button type="button" class="btn btn-chico btn-primario" data-pedir="${esc(t.id)}" data-i="${i}">Pedir</button></div>`
      : !hayStock(o) ? `<p class="nota">Agotado</p>` : "";
    return htmlFichaObjeto(f, { lado, cuerpo, clave: `tienda:${t.id}:${o.id}` });
  };
  caja.innerHTML = `<section class="tarjeta tiendas">
    <h2 class="titulo-seccion">Tiendas</h2>
    ${soyDm ? `${tiendas.length ? `<ul class="lista">${tiendas.map(t => `<li data-tienda="${esc(t.id)}">
        <div><strong>${esc(t.nombre)}</strong><small>${(t.objetos || []).length} objetos · ${t.abierta ? "abierta" : "cerrada"}${pend(t.id).length ? ` · ${pend(t.id).length} pedidos` : ""}</small></div>
        <div class="acciones"><button type="button" class="btn btn-chico ${t.abierta ? "btn-activo" : ""}" data-alternar-tienda="${esc(t.id)}">${t.abierta ? "Abierta · cerrar" : "Cerrada · abrir"}</button></div>
        ${pend(t.id).map(p => `<div class="pedido" data-pedido="${esc(p.id)}" data-tid="${esc(t.id)}"><span><strong>${esc(p.nombrePj)}</strong> quiere ${p.cantidad} × ${esc(p.objeto.nombre)} · ${p.precio != null ? `${p.precio} PO` : "precio a convenir"}</span>
          <input type="number" class="cantidad-corta" data-precio-pedido min="0" step="1" value="${p.precio ?? ""}" aria-label="Precio en PO">
          <button type="button" class="btn btn-chico btn-primario" data-ofrecer-pedido>Ofrecer</button><button type="button" class="btn btn-chico" data-rechazar-pedido>No</button></div>`).join("")}
      </li>`).join("")}</ul>` : ""}
      ${sinAbrir.length ? `<div class="acciones">${sinAbrir.map(el => `<button type="button" class="btn btn-chico" data-abrir-tienda="${esc(el.id)}">Abrir «${esc(el.nombre)}»</button>`).join("")}</div>` : ""}
      ${!tiendas.length && !sinAbrir.length ? `<p class="nota">Crea una tienda en tu Biblioteca (+ Tienda) y activa esa biblioteca en ⚙ → Bibliotecas.</p>` : ""}`
    : abiertas.length ? abiertas.map(t => `<div class="tienda" data-tienda="${esc(t.id)}"><h3>${esc(t.nombre)}</h3>${t.descripcion ? `<p class="nota">${esc(t.descripcion)}</p>` : ""}
        <div class="lista-tienda-jugador">${(t.objetos || []).map((o, i) => linea(t, o, i)).join("")}</div></div>`).join("")
      : `<p class="nota">No hay tiendas abiertas donde está el grupo.</p>`}
  </section>`;
  activarFichas(caja);
  const recargar = () => montarTiendas(caja, { cid, c, srd, soyDm, miHoja, grupo });

  caja.querySelectorAll("[data-abrir-tienda]").forEach(b => {
    b.onclick = () => conCarga(b, async () => {
      const el = sinAbrir.find(x => x.id === b.dataset.abrirTienda);
      await abrirTienda(cid, el);
      await enviarAviso(cid, { tipo: "comercio", titulo: `Tienda abierta: ${el.nombre}`, texto: "Mira lo que vende en Comercio.", para: "todos" }).catch(e => console.warn(e));
      revelarObjetos(c, el.datos?.objetos || []);
      toast(`${el.nombre} abierta`); recargar();
    });
  });
  caja.querySelectorAll("[data-alternar-tienda]").forEach(b => {
    b.onclick = () => conCarga(b, async () => { const t = tiendas.find(x => x.id === b.dataset.alternarTienda); await editarTienda(cid, t.id, { abierta: !t.abierta }); recargar(); });
  });
  caja.querySelectorAll("[data-ofrecer-pedido]").forEach(b => {
    b.onclick = () => conCarga(b, async () => {
      const fila = b.closest("[data-pedido]");
      const t = tiendas.find(x => x.id === fila.dataset.tid), p = pedidos.find(x => x.id === fila.dataset.pedido);
      const precio = Math.floor(Number(fila.querySelector("[data-precio-pedido]").value));
      if (!Number.isFinite(precio) || precio < 0) return toast("Escribe un precio en PO", "error");
      const para = grupo.find(x => x.sid === p.sheetId);
      if (!para) return toast("Ese personaje ya no está en el grupo.", "error");
      const objetos = (t.objetos || []).map(o => ({ ...o }));
      const o = objetos.find(x => x.id === p.itemId);
      if (o && !hayStock(o, p.cantidad)) return toast(`Solo quedan ${o.stock}.`, "error");
      await ofrecerCompra(cid, para, p.objeto, precio, `De ${t.nombre}`, { tid: t.id, itemId: p.itemId, cantidad: p.cantidad });
      if (o && o.stock != null) { o.stock -= p.cantidad; await editarTienda(cid, t.id, { objetos }); }
      await resolverPedido(cid, t.id, p.id, "ofertado");
      toast(`Oferta enviada a ${p.nombrePj}`); recargar();
    });
  });
  caja.querySelectorAll("[data-rechazar-pedido]").forEach(b => {
    b.onclick = () => conCarga(b, async () => {
      const fila = b.closest("[data-pedido]"); const p = pedidos.find(x => x.id === fila.dataset.pedido);
      await resolverPedido(cid, fila.dataset.tid, p.id, "rechazado");
      await enviarAviso(cid, { tipo: "comercio", titulo: `No te venden ${p.objeto.nombre}`, texto: "", para: [p.deUid] }).catch(e => console.warn(e));
      recargar();
    });
  });
  caja.querySelectorAll("[data-pedir]").forEach(b => {
    b.onclick = () => {
      const t = abiertas.find(x => x.id === b.dataset.pedir), o = t.objetos[Number(b.dataset.i)];
      const max = o.stock ?? 20;
      const n = Number(b.parentElement.querySelector("[data-cuantos]")?.value || 1);
      if (!Number.isInteger(n) || n < 1) return;
      if (n > max) return toast(`Solo quedan ${max}.`, "error");
      conCarga(b, async () => {
        await pedirEnTienda(cid, t.id, { deNombre: nombreEnPerfil("jugador"), sheetId: miHoja.id, nombrePj: miHoja.name, itemId: o.id, objeto: objetoDe(o, n), cantidad: n,
          precio: o.precio != null ? o.precio * n : null });
        await enviarAviso(cid, { tipo: "comercio", titulo: `${miHoja.name} quiere comprar ${n} × ${o.nombre}`, texto: t.nombre, para: "dm", enlace: `#/dm/c/${cid}/comercio` }).catch(e => console.warn(e));
        toast("Pedido enviado al DM: te llegará la oferta"); recargar();
      });
    };
  });
  caja.querySelectorAll("[data-cancelar-pedido]").forEach(b => {
    b.onclick = () => conCarga(b, async () => { await resolverPedido(cid, b.dataset.tid, b.dataset.cancelarPedido, "cancelado"); recargar(); });
  });
}
