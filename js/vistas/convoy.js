// Convoy section of the campaign space (players and DM): the party's storages (the convoy, always open, and the ones the
// DM creates: bank, house…, opened and closed by the DM), inbox "Por recibir", requests waiting for approval,
// trade, DM rewards and undo, and each storage's history.
import { htmlPlegable, activarPlegables } from "./plegable.js?v=202612172239";
import { montarTiendas } from "./tiendas.js?v=202612172239";
import { prepararBibliotecas, objetosDeCampana, revelarObjetos } from "./bibliotecaCampana.js?v=202612172239";
import { guardarNotasObjetos } from "../notasDm.js?v=202612172239";
import { esc, toast, conCarga } from "../ui.js?v=202612172239";
import { controlDe } from "../personajes.js?v=202612172239";
import { estado } from "../estado.js?v=202612172239";
import { db, doc, collection } from "../firebase.js?v=202612172239";
import { escuchar, refrescarVista } from "../vivo.js?v=202612172239";
import { nombreDeObjeto, esConsumible } from "./hoja.js?v=202612172239";
import { htmlFichaObjeto, activarFichas, abrirCatalogoObjetos, objetoDeCesta } from "./objetos.js?v=202612172239";
import { fichaObjeto } from "../objetos.js?v=202612172239";
import { pesoObjeto } from "../reglas.js?v=202612172239";
import {
  almacenes as listaAlmacenes, crearAlmacen, configurarAlmacen, moverEntreAlmacenes, envios, solicitudes, movimientos, pendientesPara, textoObjetos, textoSolicitud, partes, DESHACIBLES,
  cambiarModo, darRecompensa, moverAlConvoy, deshacer, tomar, depositar, enviar, repartir,
  aceptarEnvio, rechazarEnvio, pedir, cancelarSolicitud, resolverSolicitud,
  tratos, precioSugerido, textoSugerido, responderVenta, ofrecerCompra, aceptarTrato, cerrarTrato
} from "../convoy.js?v=202612172239";

const MODOS = {
  libre: ["Libre", "Cualquiera puede tomar, enviar o repartir sin pedir permiso. Todos reciben un aviso de quién tomó qué."],
  aprobacion: ["Con aprobación", "Para tomar, enviar o repartir del convoy, otro jugador tiene que aprobarlo (basta con uno). Dejar cosas en el convoy no necesita aprobación."]
};
export const nombreObjeto = nombreDeObjeto;
// An object as it travels (keeps the custom description, consumable flag and unit weight).
const viaje = (srd, o, cantidad) => ({ id: o.id, nombre: nombreObjeto(srd, o), ...(o.descripcion ? { descripcion: o.descripcion } : {}),
  ...(o.consumible !== undefined ? { consumible: o.consumible } : {}), ...(o.def ? { def: o.def } : {}), peso: pesoObjeto(srd, o), cantidad });
// Which storage each person is looking at (per campaign, kept while the app is open).
const elegido = {};
const limite = (v, unidad) => v == null ? `sin límite` : `${v} ${unidad}`;
// uid: whoever plays the sheet now (its owner, the player it's lent to, or the DM for a PNJ).
const personaje = (h) => ({ sid: h.id, uid: controlDe(h), nombre: h.name || "Sin nombre", ...(h.caido ? { caido: true } : {}) });

function fechaHora(ts) {
  const d = ts?.toDate ? ts.toDate() : null;
  return d ? d.toLocaleString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
}

// Fills `contenedor` with the convoy. `hojas`: the campaign's active sheets; `miHoja`: the player's own sheet (null for the DM).
// `comercio`: draws only the trade screen (its own route, reached from the Convoy; shops will live there later).
export async function montarConvoy(vista, contenedor, { cid, c, srd, soyDm, miHoja = null, hojas = [], comercio = false }) {
  const todos = await listaAlmacenes(cid);
  const aid = todos.some(a => a.aid === elegido[cid]) ? elegido[cid] : "estado";
  const conv = todos.find(a => a.aid === aid);
  const [listaEnvios, listaSolTodas, movs, listaTratos] = await Promise.all([envios(cid), solicitudes(cid), movimientos(cid, aid), tratos(cid)]);
  const listaSol = listaSolTodas.filter(s => (s.aid || "estado") === aid);
  const cerrado = !conv.abierto && !soyDm;
  const otros = todos.filter(a => a.aid !== aid);
  const pesoAlmacen = Math.round(conv.contenido.objetos.reduce((t, o) => t + pesoObjeto(srd, o) * o.cantidad, 0) * 10) / 10;
  const rol = soyDm ? "dm" : "player";
  const yoUid = estado.user.uid;
  const grupo = hojas.map(personaje);
  const yo = miHoja ? personaje(miHoja) : null;
  if (soyDm && c) await prepararBibliotecas(c).catch(e => console.warn(e)); // D2: library objects in the DM's catalogs
  const companeros = grupo.filter(p => p.sid !== yo?.sid);
  const conAprobacion = conv.modo === "aprobacion" && !soyDm;
  const { porRecibir, porAprobar } = pendientesPara(listaEnvios, listaSolTodas, soyDm, listaTratos);
  const abiertos = listaTratos.filter(t => ["pendiente", "ofertado"].includes(t.estado) && (soyDm || t.uid === yoUid));
  const pendientes = listaSol.filter(s => s.estado === "pendiente");
  const misPendientes = pendientes.filter(s => s.deUid === yoUid);
  const enCamino = listaEnvios.filter(e => e.estado === "por_recibir" && !porRecibir.includes(e));

  // What pending requests hold back, so nobody else takes it meanwhile.
  const reservado = { oro: 0, objetos: {} };
  for (const s of pendientes) {
    reservado.oro += s.oro || 0;
    for (const o of s.objetos || []) reservado.objetos[o.id] = (reservado.objetos[o.id] || 0) + o.cantidad;
  }
  const libre = (o) => Math.max(0, o.cantidad - (reservado.objetos[o.id] || 0));
  const oroLibre = Math.max(0, conv.contenido.oro - reservado.oro);
  const opciones = (lista, vacia) => `${vacia ? `<option value="">${esc(vacia)}</option>` : ""}${lista.map(p => `<option value="${esc(p.sid)}">${esc(p.nombre)}</option>`).join("")}`;
  const destinos = soyDm ? grupo : companeros;
  // destination options for objects: characters and (DM) other storages
  const opcionesDestino = (vacia) => `${opciones(destinos, vacia)}${soyDm && otros.length ? `<optgroup label="Otro almacén">${otros.map(a => `<option value="almacen:${a.aid}">${esc(a.nombre)}</option>`).join("")}</optgroup>` : ""}`;

  const htmlAlmacenes = `
    ${todos.length > 1 || soyDm ? `<nav class="filtros almacenes" aria-label="Almacenes">
      ${todos.map(a => `<button class="filtro ${a.aid === aid ? "activo" : ""}" data-almacen="${a.aid}" aria-pressed="${a.aid === aid}">${esc(a.nombre)}${a.abierto ? "" : " · cerrado"}</button>`).join("")}
    </nav>` : ""}
    ${soyDm ? `<p class="nota enlace-ajustes"><a href="#/dm/c/${esc(cid)}/ajustes/almacenes">⚙ Crear y editar almacenes</a></p>` : ""}`;

  const htmlCabeza = `
    <section class="tarjeta convoy-cabeza">
      <div class="convoy-titulo">
        <h2>${esc(conv.nombre)}</h2>
        <span class="estado ${conv.modo === "libre" ? "ok" : "pendiente"}">${esc(MODOS[conv.modo][0])}</span>
      </div>
      ${!conv.abierto ? `<p class="aviso-texto">${soyDm ? "Cerrado para los jugadores: ven lo que hay, pero no pueden moverlo." : "Cerrado: tienen que ir al lugar para usarlo. Puedes ver lo que hay."}</p>` : ""}
      <div class="convoy-oro"><span>Oro</span><strong>${conv.contenido.oro} PO</strong>
        <small>${conv.capacidadOro != null ? `de ${conv.capacidadOro} PO` : "sin límite"}${reservado.oro ? ` · ${reservado.oro} PO reservados` : ""}</small></div>
      <p class="nota centro">Objetos: ${conv.capacidadObjetos === 0 ? "este almacén no guarda objetos" : `${pesoAlmacen} lb${conv.capacidadObjetos != null ? ` de ${conv.capacidadObjetos} lb` : ""}`}</p>
      <p class="nota">${esc(MODOS[conv.modo][1])}</p>
      ${soyDm && aid !== "estado" ? `<div class="acciones"><button class="btn btn-chico ${conv.abierto ? "btn-activo" : ""}" data-abrir="${aid}" data-valor="${!conv.abierto}">${conv.abierto ? "Abierto · cerrar" : "Cerrado · abrir"}</button></div>` : ""}
    </section>`;

  const htmlRecompensa = soyDm ? `
    <section class="tarjeta recompensa" id="recompensa">
      <h2>Dar recompensa</h2>
      <p class="nota">Elige en el catálogo (cada objeto dice qué es y qué hace), con cantidades, oro y objetos propios, y entrégalo de una vez.</p>
      <button class="btn btn-primario" id="abrir-recompensa">Preparar recompensa</button>
    </section>` : "";

  const htmlPorRecibir = porRecibir.length ? `
    <section class="tarjeta destacada">
      <h2>Por recibir <span class="insignia">${porRecibir.length}</span></h2>
      <ul class="lista">${porRecibir.map(e => `
        <li><div><strong>${esc(e.deEtiqueta || e.deNombre)}</strong>
          <small>${esc(textoObjetos(e.objetos, e.oro))}${e.paraNombre && companeros.some(p => p.sid === e.paraSheetId) ? ` · para ${esc(e.paraNombre)}` : ""}</small>
          ${e.nota ? `<small>«${esc(e.nota)}»</small>` : ""}</div>
          <div class="acciones">
            <button class="btn btn-chico btn-primario" data-aceptar="${esc(e.id)}">Aceptar</button>
            ${e.origen !== "devuelto" ? `<button class="btn btn-chico" data-rechazar="${esc(e.id)}">Rechazar</button>` : ""}
          </div></li>`).join("")}
      </ul>
      ${porRecibir.length > 1 ? `<div class="acciones"><button id="aceptar-todo" class="btn">Aceptar todo</button></div>` : ""}
    </section>` : "";

  const htmlSolicitudes = pendientes.length ? `
    <section class="tarjeta">
      <h2>Esperan aprobación ${porAprobar.length ? `<span class="insignia">${porAprobar.length}</span>` : ""}</h2>
      <ul class="lista">${pendientes.map(s => `
        <li><div><strong>${esc(textoSolicitud(s))}</strong>${s.nota ? `<small>«${esc(s.nota)}»</small>` : ""}<small>${esc(fechaHora(s.creado))}</small></div>
          <div class="acciones">${s.deUid === yoUid && !soyDm
            ? `<span class="estado pendiente">Esperando</span><button class="btn btn-chico" data-cancelar="${esc(s.id)}">Cancelar</button>`
            : `<button class="btn btn-chico btn-primario" data-aprobar="${esc(s.id)}">Aprobar</button><button class="btn btn-chico" data-rechazar-sol="${esc(s.id)}">Rechazar</button>`}
          </div></li>`).join("")}
      </ul>
    </section>` : "";

  const oroDe = (sid) => hojas.find(h => h.id === sid)?.sheet?.inventario?.oro || 0;
  const baseRuta = soyDm ? `#/dm/c/${cid}` : `#/jugador/c/${cid}/h/${miHoja?.id}`;
  const htmlComercio = `
    <section class="tarjeta" id="comercio">
      <h2>Comercio ${abiertos.length ? `<span class="insignia">${abiertos.length}</span>` : ""}</h2>
      ${abiertos.length ? `<ul class="lista tratos">${abiertos.map(t => {
        const que = textoObjetos([t.objeto]);
        const venta = t.sentido === "venta";
        const sugerido = precioSugerido(srd, t.objeto, t.objeto.cantidad, true);
        let detalle, botones;
        if (soyDm) {
          detalle = venta ? (t.estado === "pendiente" ? `${t.nombrePj} quiere vender ${que}` : `Ofreciste ${t.precio} PO a ${t.nombrePj} por ${que}`)
            : `Ofreciste ${que} a ${t.nombrePj} por ${t.precio} PO`;
          botones = venta && t.estado === "pendiente"
            ? `<input type="number" class="cantidad-corta" data-precio min="0" step="1" placeholder="${sugerido ?? ""}" title="${esc(textoSugerido(srd, t.objeto, true))}" aria-label="Precio en PO">
               <button class="btn btn-chico btn-primario" data-ofertar="${esc(t.id)}">Ofrecer</button>
               <button class="btn btn-chico" data-no-compran="${esc(t.id)}">No lo compran</button>`
            : `<span class="estado pendiente">Esperando respuesta</span><button class="btn btn-chico" data-retirar="${esc(t.id)}">Retirar</button>`;
        } else {
          detalle = venta ? (t.estado === "pendiente" ? `Quieres vender ${que}` : `Te ofrecen ${t.precio} PO por ${que}`)
            : `Te ofrecen ${que} por ${t.precio} PO`;
          const alcanza = venta || (miHoja?.sheet?.inventario?.oro || 0) >= t.precio;
          botones = t.estado === "pendiente"
            ? `<span class="estado pendiente">Esperando oferta</span><button class="btn btn-chico" data-cancelar-trato="${esc(t.id)}">Cancelar</button>`
            : `<button class="btn btn-chico btn-primario" data-aceptar-trato="${esc(t.id)}" ${alcanza ? "" : "disabled"}>Aceptar</button>
               <button class="btn btn-chico" data-rechazar-trato="${esc(t.id)}">Rechazar</button>${alcanza ? "" : `<small class="reservado">No te alcanza el oro</small>`}`;
        }
        return `<li data-trato="${esc(t.id)}"><div><strong>${esc(detalle)}</strong>${t.nota ? `<small>«${esc(t.nota)}»</small>` : ""}
          ${soyDm && !venta ? `<small>Tiene ${oroDe(t.sheetId)} PO</small>` : ""}</div><div class="acciones">${botones}</div></li>`;
      }).join("")}</ul>` : `<p class="nota">${soyDm ? "No hay ventas ni ofertas abiertas." : "Para vender algo, toca «Vender» en tu inventario."}</p>`}
      ${soyDm && grupo.length ? `<div class="acciones"><button class="btn" id="abrir-oferta">Ofrecer un objeto a un jugador</button></div>` : ""}
    </section>`;

  const htmlObjetos = `
    <section class="tarjeta">
      <h2>Objetos</h2>
      ${conv.contenido.objetos.some(o => libre(o)) && !cerrado && (yo || destinos.length || soyDm) ? `<div class="acciones"><button class="btn btn-primario" id="varios-convoy">Elegir varios</button>
        <small class="nota">${yo ? "Toma o envía" : "Da o mueve"} varios objetos a la vez.</small></div>` : ""}
      ${conv.contenido.objetos.length ? `<ul class="lista objetos-convoy">${conv.contenido.objetos.map(o => {
        const n = libre(o);
        return `<li data-id="${esc(o.id)}" class="objeto-inv">
          ${htmlFichaObjeto(fichaObjeto(srd, o), { cantidad: o.cantidad, clave: `convoy:${o.id}`,
            cuerpo: reservado.objetos[o.id] ? `<small class="reservado">${reservado.objetos[o.id]} reservado${reservado.objetos[o.id] > 1 ? "s" : ""} (esperando aprobación)</small>` : "" })}
          ${n && !cerrado ? `<div class="acciones acciones-convoy">
            ${n > 1 ? pasoCantidad(n) : ""}
            ${yo ? `<button class="btn btn-chico" data-tomar>${conAprobacion ? "Pedir" : "Tomar"}</button>` : ""}
            ${destinos.length || soyDm ? `<select data-destino aria-label="Enviar a">${opcionesDestino(soyDm ? "Dar o mover a…" : "Enviar a…")}</select>
              <button class="btn btn-chico" data-enviar>${soyDm ? "Dar" : "Enviar"}</button>` : ""}
          </div>` : ""}
        </li>`;
      }).join("")}</ul>` : `<p class="nota">${conv.capacidadObjetos === 0 ? "Este almacén no guarda objetos." : `No hay objetos. ${soyDm ? "Usa «Dar recompensa» para llenarlo." : "Aquí llegan las recompensas del DM y lo que el grupo deja."}`}</p>`}
    </section>`;

  const reparto = partes(oroLibre, grupo.filter(p => !p.caido).length || 1); // fallen characters (Memorial) start unchecked
  const htmlOro = `
    <section class="tarjeta">
      <h2>Oro</h2>
      ${oroLibre && !cerrado ? `
        <div class="formulario en-linea">
          <input type="number" id="oro-cant" min="1" max="${oroLibre}" value="1" aria-label="Cantidad de oro" class="cantidad-corta">
          ${yo ? `<button class="btn btn-chico" id="oro-tomar">${conAprobacion ? "Pedir" : "Tomar"}</button>` : ""}
          ${destinos.length || soyDm ? `<select id="oro-destino" aria-label="Enviar oro a">${opcionesDestino(soyDm ? "Dar o mover a…" : "Enviar a…")}</select>
            <button class="btn btn-chico" id="oro-enviar">${soyDm ? "Dar" : "Enviar"}</button>` : ""}
        </div>
        ${grupo.length > 1 ? `<details class="repartir">
          <summary>Repartir a partes iguales</summary>
          <div class="casillas">${grupo.map(p => `<label class="opcion"><input type="checkbox" name="reparto" value="${esc(p.sid)}" ${p.caido ? "" : "checked"}> ${esc(p.nombre)}${p.caido ? " <small>(caído)</small>" : ""}</label>`).join("")}</div>
          <p class="nota" id="vista-reparto">${reparto.cada} PO para cada uno${reparto.sobra ? `; ${reparto.sobra} PO se quedan en el convoy` : ""}.</p>
          <button class="btn btn-primario" id="repartir">${conAprobacion ? "Pedir reparto" : "Repartir"}</button>
        </details>` : ""}` : `<p class="nota">${cerrado ? `Hay ${conv.contenido.oro} PO guardados.` : conv.contenido.oro ? "Todo el oro está reservado por solicitudes pendientes." : "No hay oro."}</p>`}
    </section>`;

  const misObjetos = (miHoja?.sheet?.inventario?.objetos || []).map((o, i) => ({ ...o, i })).filter(o => o.cantidad > 0);
  const htmlMio = yo ? `
    <section class="tarjeta">
      <h2>Desde tu inventario</h2>
      <p class="nota">Déjalo en un almacén abierto o envíaselo a un compañero (tendrá que aceptarlo).</p>
      ${misObjetos.length ? `<div class="acciones"><button class="btn btn-primario" id="objetos-mios">Elegir objetos de tu inventario</button></div>` : ""}
      <form id="form-mio" class="formulario">
        <h3>Oro</h3>
        <label>Oro (PO) <input name="oro" type="number" min="0" max="${miHoja.sheet.inventario?.oro || 0}" value="0"> <small>Tienes ${miHoja.sheet.inventario?.oro || 0} PO</small></label>
        <label>Para <select name="destino">${todos.filter(a => a.abierto).map(a => `<option value="almacen:${a.aid}" ${a.aid === aid ? "selected" : ""}>${esc(a.nombre)}</option>`).join("")}
          ${companeros.length ? `<optgroup label="Un compañero">${opciones(companeros)}</optgroup>` : ""}</select></label>
        <label>Nota (opcional) <input name="nota" maxlength="200"></label>
        <button class="btn btn-primario" type="submit">Enviar oro</button>
      </form>
    </section>` : "";

  const htmlInventarios = soyDm && hojas.length ? `
    <section class="tarjeta">
      <h2>Inventarios del grupo</h2>
      <p class="nota">Como DM puedes mover cualquier cosa de un personaje a ${esc(conv.nombre)}.</p>
      ${hojas.map(h => `<details class="inventario-pj" data-sid="${esc(h.id)}">
        <summary><strong>${esc(h.name)}</strong> <small>${h.sheet.inventario?.oro || 0} PO · ${(h.sheet.inventario?.objetos || []).length} objeto${(h.sheet.inventario?.objetos || []).length === 1 ? "" : "s"}</small></summary>
        <ul class="lista">${(h.sheet.inventario?.objetos || []).filter(o => o.cantidad > 0).map(o => `
          <li data-id="${esc(o.id)}"><div><span><strong>${esc(nombreObjeto(srd, o))}</strong>${o.cantidad > 1 ? ` ×${o.cantidad}` : ""}</span></div>
            <div class="acciones">${o.cantidad > 1 ? pasoCantidad(o.cantidad) : ""}
              <button class="btn btn-chico" data-al-convoy>A ${esc(conv.nombre)}</button></div></li>`).join("")}
          ${h.sheet.inventario?.oro ? `<li><div><strong>Oro</strong></div><div class="acciones">
            <input type="number" class="cantidad-corta" data-cant-oro min="1" max="${h.sheet.inventario.oro}" value="1" aria-label="Cantidad de oro">
            <button class="btn btn-chico" data-oro-al-convoy>A ${esc(conv.nombre)}</button></div></li>` : ""}
        </ul>
      </details>`).join("")}
    </section>` : "";

  const htmlEnCamino = enCamino.length ? `
    <section class="tarjeta">
      <h2>En camino</h2>
      <p class="nota">Enviado y esperando a que lo acepten.</p>
      <ul class="lista">${enCamino.map(e => `<li><div><strong>${esc(e.paraNombre)}</strong><small>${esc(textoObjetos(e.objetos, e.oro))} · ${esc(e.deEtiqueta || e.deNombre)}</small></div></li>`).join("")}</ul>
    </section>` : "";

  const htmlHistorial = `
    <section class="tarjeta">
      ${htmlPlegable(`convoy:${cid}:${aid}`, `Historial de ${conv.nombre}`, `
      ${movs.length ? `<ul class="lista historial">${movs.slice(0, 40).map(m => `
        <li class="${m.deshecho ? "deshecho" : ""}"><div><strong>${esc(m.texto)}</strong>
          ${m.nota ? `<small>«${esc(m.nota)}»</small>` : ""}
          <small>${esc(m.porNombre || "")} · ${esc(fechaHora(m.creado))}</small></div>
          <div class="acciones">${m.deshecho ? `<span class="estado">Deshecho</span>`
            : soyDm && DESHACIBLES.includes(m.tipo) ? `<button class="btn btn-chico" data-deshacer="${esc(m.id)}">Deshacer</button>` : ""}</div>
        </li>`).join("")}</ul>` : `<p class="nota">Aún no hay movimientos.</p>`}`, { extra: `<small class="plegable-cuenta">${movs.length > 40 ? "40+" : movs.length} ${movs.length === 1 ? "movimiento" : "movimientos"}</small>` })}
    </section>`;

  contenedor.innerHTML = comercio ? htmlComercio + `<div id="tiendas"></div>`
    : htmlAlmacenes + htmlCabeza + htmlRecompensa + htmlPorRecibir + htmlSolicitudes + htmlObjetos + htmlOro + htmlMio + htmlInventarios + htmlEnCamino + htmlHistorial;
  activarPlegables(contenedor);

  // ---------- Live ----------
  escuchar(collection(db, "campaigns", cid, "convoy"), () => refrescarVista(vista), (l) => l.map(x => [x.id, x.modo, x.abierto, x.contenido, x.nombre, x.capacidadObjetos, x.capacidadOro]));
  escuchar(collection(db, "campaigns", cid, "envios"), () => refrescarVista(vista), (l) => l.map(x => [x.id, x.estado]));
  escuchar(collection(db, "campaigns", cid, "solicitudes"), () => refrescarVista(vista), (l) => l.map(x => [x.id, x.estado]));
  escuchar(collection(db, "campaigns", cid, "convoy", aid, "movimientos"), () => refrescarVista(vista), (l) => l.map(x => [x.id, !!x.deshecho]));
  escuchar(collection(db, "campaigns", cid, "tratos"), () => refrescarVista(vista), (l) => l.map(x => [x.id, x.estado, x.precio]));
  if (miHoja) escuchar(doc(db, "campaigns", cid, "sheets", miHoja.id), () => refrescarVista(vista), (x) => x?.sheet?.inventario);

  // ---------- Actions ----------
  const hecho = (mensaje) => { toast(mensaje); estado.render(); };
  const porSid = (sid) => grupo.find(p => p.sid === sid);
  const cantidadDe = (raiz, max) => Math.max(1, Math.min(max, Math.floor(Number(raiz.querySelector("[data-cant]")?.textContent) || 1)));
  // − n + steppers of the object rows (no typing)
  contenedor.querySelectorAll("[data-paso]").forEach(b => {
    b.onclick = () => {
      const caja = b.closest(".contador");
      const cuenta = caja.querySelector("[data-cant]");
      const n = Math.max(1, Math.min(Number(cuenta.dataset.max), Number(cuenta.textContent) + Number(b.dataset.paso)));
      cuenta.textContent = n;
      caja.querySelector('[data-paso="-1"]').disabled = n <= 1;
      caja.querySelector('[data-paso="1"]').disabled = n >= Number(cuenta.dataset.max);
    };
  });
  const objetoConvoy = (id, n) => {
    return viaje(srd, conv.contenido.objetos.find(x => x.id === id), n);
  };
  const memberUids = c.memberUids || [];

  // storages: choose, open/close, edit, create
  contenedor.querySelectorAll("[data-almacen]").forEach(b => { b.onclick = () => { elegido[cid] = b.dataset.almacen; estado.render(); }; });
  contenedor.querySelectorAll("[data-abrir]").forEach(b => {
    b.onclick = () => conCarga(b, async () => { await configurarAlmacen(cid, b.dataset.abrir, { abierto: b.dataset.valor === "true" }); hecho(b.dataset.valor === "true" ? "Almacén abierto" : "Almacén cerrado"); });
  });
  // objects in the convoy
  contenedor.querySelectorAll(".objetos-convoy li").forEach(li => {
    const id = li.dataset.id;
    const o = conv.contenido.objetos.find(x => x.id === id);
    li.querySelector("[data-tomar]")?.addEventListener("click", (ev) => conCarga(ev.currentTarget, async () => {
      const objetos = [objetoConvoy(id, cantidadDe(li, libre(o)))];
      if (conAprobacion) { await pedir(cid, { tipo: "tomar", miHoja: yo, objetos, aid }, memberUids); return hecho("Pedido enviado. Falta que alguien lo apruebe."); }
      await tomar(cid, yo, { objetos }, "player", aid);
      hecho(`Tomaste ${textoObjetos(objetos)}`);
    }));
    li.querySelector("[data-enviar]")?.addEventListener("click", (ev) => {
      const valor = li.querySelector("[data-destino]").value;
      const para = porSid(valor);
      if (!para && !valor.startsWith("almacen:")) return toast(soyDm ? "Elige a quién dárselo" : "Elige a quién enviarlo", "error");
      conCarga(ev.currentTarget, async () => {
        const objetos = [objetoConvoy(id, cantidadDe(li, libre(o)))];
        if (valor.startsWith("almacen:")) { await moverEntreAlmacenes(cid, aid, valor.slice(8), { objetos }); return hecho("Movido de almacén"); }
        if (soyDm) { await tomar(cid, para, { objetos }, "dm", aid); return hecho(`${para.nombre} recibió ${textoObjetos(objetos)}`); }
        if (conAprobacion) { await pedir(cid, { tipo: "enviar", miHoja: yo, objetos, para, aid }, memberUids); return hecho("Pedido enviado. Falta que alguien lo apruebe."); }
        await enviar(cid, { desde: "convoy", para, objetos, quien: yo.nombre, aid });
        hecho(`Enviado a ${para.nombre}. Le falta aceptarlo.`);
      });
    });
  });

  // gold
  const oroCant = () => Math.max(1, Math.min(oroLibre, Math.floor(Number(contenedor.querySelector("#oro-cant")?.value) || 1)));
  contenedor.querySelector("#oro-tomar")?.addEventListener("click", (ev) => conCarga(ev.currentTarget, async () => {
    const oro = oroCant();
    if (conAprobacion) { await pedir(cid, { tipo: "tomar", miHoja: yo, oro, aid }, memberUids); return hecho("Pedido enviado. Falta que alguien lo apruebe."); }
    await tomar(cid, yo, { oro }, "player", aid);
    hecho(`Tomaste ${oro} PO`);
  }));
  contenedor.querySelector("#oro-enviar")?.addEventListener("click", (ev) => {
    const valor = contenedor.querySelector("#oro-destino").value;
    const para = porSid(valor);
    if (!para && !valor.startsWith("almacen:")) return toast("Elige a quién", "error");
    conCarga(ev.currentTarget, async () => {
      const oro = oroCant();
      if (valor.startsWith("almacen:")) { await moverEntreAlmacenes(cid, aid, valor.slice(8), { oro }); return hecho("Oro movido de almacén"); }
      if (soyDm) { await tomar(cid, para, { oro }, "dm", aid); return hecho(`${para.nombre} recibió ${oro} PO`); }
      if (conAprobacion) { await pedir(cid, { tipo: "enviar", miHoja: yo, oro, para, aid }, memberUids); return hecho("Pedido enviado. Falta que alguien lo apruebe."); }
      await enviar(cid, { desde: "convoy", para, oro, quien: yo.nombre, aid });
      hecho(`Enviado a ${para.nombre}. Le falta aceptarlo.`);
    });
  });
  const elegidosReparto = () => [...contenedor.querySelectorAll("input[name=reparto]:checked")].map(x => porSid(x.value));
  contenedor.querySelectorAll("input[name=reparto]").forEach(x => x.addEventListener("change", () => {
    const p = partes(oroLibre, elegidosReparto().length);
    contenedor.querySelector("#vista-reparto").textContent = p.cada
      ? `${p.cada} PO para cada uno${p.sobra ? `; ${p.sobra} PO se quedan en el convoy` : ""}.` : "Elige al menos a alguien (y que alcance el oro).";
  }));
  contenedor.querySelector("#repartir")?.addEventListener("click", (ev) => {
    const elegidos = elegidosReparto();
    const p = partes(oroLibre, elegidos.length);
    if (!p.cada) return toast("No alcanza el oro para repartir entre tantos", "error");
    conCarga(ev.currentTarget, async () => {
      if (conAprobacion) { await pedir(cid, { tipo: "repartir", miHoja: yo, oro: p.total, destinos: elegidos, aid }, memberUids); return hecho("Pedido enviado. Falta que alguien lo apruebe."); }
      await repartir(cid, { destinos: elegidos, oro: oroLibre, miHoja: yo, aid }, rol);
      hecho(soyDm ? `Repartido: ${p.cada} PO para cada uno` : `Repartido: ${p.cada} PO para cada uno. Los demás tienen que aceptarlo.`);
    });
  });

  // inbox
  const envioPorId = (id) => porRecibir.find(e => e.id === id);
  contenedor.querySelectorAll("[data-aceptar]").forEach(b => {
    b.onclick = () => conCarga(b, async () => { await aceptarEnvio(cid, envioPorId(b.dataset.aceptar)); hecho("Recibido. Ya está en tu inventario."); });
  });
  contenedor.querySelectorAll("[data-rechazar]").forEach(b => {
    b.onclick = () => conCarga(b, async () => { await rechazarEnvio(cid, envioPorId(b.dataset.rechazar)); hecho("Rechazado"); });
  });
  contenedor.querySelector("#aceptar-todo")?.addEventListener("click", (ev) => conCarga(ev.currentTarget, async () => {
    for (const e of porRecibir) await aceptarEnvio(cid, e);
    hecho("Todo recibido");
  }));

  // requests
  const solPorId = (id) => pendientes.find(s => s.id === id);
  contenedor.querySelectorAll("[data-aprobar]").forEach(b => {
    b.onclick = () => conCarga(b, async () => { await resolverSolicitud(cid, solPorId(b.dataset.aprobar), true, rol); hecho("Aprobado"); });
  });
  contenedor.querySelectorAll("[data-rechazar-sol]").forEach(b => {
    b.onclick = () => conCarga(b, async () => { await resolverSolicitud(cid, solPorId(b.dataset.rechazarSol), false, rol); hecho("Solicitud rechazada"); });
  });
  contenedor.querySelectorAll("[data-cancelar]").forEach(b => {
    b.onclick = () => conCarga(b, async () => { await cancelarSolicitud(cid, misPendientes.find(s => s.id === b.dataset.cancelar)); hecho("Solicitud cancelada"); });
  });

  // from my inventory: gold (form) and objects (catalog with my inventory, several at once)
  const formMio = contenedor.querySelector("#form-mio");
  formMio?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const d = new FormData(formMio);
    const oro = Math.max(0, Math.min(miHoja.sheet.inventario.oro || 0, Math.floor(Number(d.get("oro")) || 0)));
    if (!oro) return toast("Escribe cuánto oro", "error");
    mandarMio(formMio.querySelector("button[type=submit]"), { objetos: [], oro, destino: d.get("destino"), nota: d.get("nota").trim() });
  });
  const mandarMio = (boton, { objetos, oro, destino, nota }) => conCarga(boton, async () => mandarMioAhora({ objetos, oro, destino, nota }));
  const mandarMioAhora = async ({ objetos, oro, destino, nota }) => {
    if (destino.startsWith("almacen:")) { await depositar(cid, yo, { objetos, oro }, destino.slice(8)); return hecho("Lo dejaste guardado"); }
    const para = porSid(destino);
    await enviar(cid, { desde: yo, para, objetos, oro, nota });
    hecho(`Enviado a ${para.nombre}. Le falta aceptarlo.`);
  };
  const destinosMios = () => `${todos.filter(a => a.abierto).map(a => `<option value="almacen:${a.aid}" ${a.aid === aid ? "selected" : ""}>${esc(a.nombre)}</option>`).join("")}
    ${companeros.length ? `<optgroup label="Un compañero">${opciones(companeros)}</optgroup>` : ""}`;
  contenedor.querySelector("#objetos-mios")?.addEventListener("click", () => {
    const inv = miHoja.sheet.inventario;
    abrirCatalogoObjetos(srd, {
      titulo: "Desde tu inventario", fuente: misObjetos.map(o => ({ ...o, clave: `i${o.i}` })),
      revisar: { boton: "Enviar", ir: "Revisar y enviar",
        html: () => `<label>Para <select name="destino">${destinosMios()}</select></label>
          <label>Oro también (PO) <input name="oro" type="number" min="0" max="${inv.oro || 0}" value="0"> <small>Tienes ${inv.oro || 0} PO</small></label>
          <label>Nota (opcional) <input name="nota" maxlength="200"></label>` },
      alConfirmar: async (cesta, d) => {
        const objetos = cesta.map(x => viaje(srd, inv.objetos[x.el.i], x.cantidad));
        const oro = Math.max(0, Math.min(inv.oro || 0, Math.floor(Number(d.get("oro")) || 0)));
        await mandarMioAhora({ objetos, oro, destino: d.get("destino"), nota: String(d.get("nota") || "").trim() });
      }
    });
  });

  // several objects from the storage at once: take (or ask), send to someone, give (DM) or move to another storage
  contenedor.querySelector("#varios-convoy")?.addEventListener("click", () => {
    abrirCatalogoObjetos(srd, {
      titulo: `Objetos de ${conv.nombre}`, fuente: conv.contenido.objetos.map(o => ({ ...o, cantidad: libre(o) })),
      revisar: { boton: soyDm ? "Dar" : conAprobacion ? "Pedir" : "Hacerlo", ir: "Revisar",
        html: () => `<label>¿Qué hago? <select name="destino">
          ${yo ? `<option value="yo">${conAprobacion ? "Pedirlo para mí" : "Tomarlo yo"}</option>` : ""}
          ${destinos.length ? `<optgroup label="${soyDm ? "Dar a" : "Enviar a"}">${opciones(destinos)}</optgroup>` : ""}
          ${soyDm && otros.length ? `<optgroup label="Mover a otro almacén">${otros.map(a => `<option value="almacen:${a.aid}">${esc(a.nombre)}</option>`).join("")}</optgroup>` : ""}
        </select></label>` },
      alConfirmar: async (cesta, d) => {
        const objetos = cesta.map(x => objetoConvoy(x.el.id, x.cantidad));
        const valor = d.get("destino");
        if (valor === "yo") {
          if (conAprobacion) { await pedir(cid, { tipo: "tomar", miHoja: yo, objetos, aid }, memberUids); return hecho("Pedido enviado. Falta que alguien lo apruebe."); }
          await tomar(cid, yo, { objetos }, "player", aid);
          return hecho(`Tomaste ${textoObjetos(objetos)}`);
        }
        if (valor.startsWith("almacen:")) { await moverEntreAlmacenes(cid, aid, valor.slice(8), { objetos }); return hecho("Movido de almacén"); }
        const para = porSid(valor);
        if (soyDm) { await tomar(cid, para, { objetos }, "dm", aid); return hecho(`${para.nombre} recibió ${textoObjetos(objetos)}`); }
        if (conAprobacion) { await pedir(cid, { tipo: "enviar", miHoja: yo, objetos, para, aid }, memberUids); return hecho("Pedido enviado. Falta que alguien lo apruebe."); }
        await enviar(cid, { desde: "convoy", para, objetos, quien: yo.nombre, aid });
        hecho(`Enviado a ${para.nombre}. Le falta aceptarlo.`);
      }
    });
  });

  // DM: party inventories → convoy
  contenedor.querySelectorAll(".inventario-pj").forEach(det => {
    const h = hojas.find(x => x.id === det.dataset.sid);
    det.querySelectorAll("li[data-id]").forEach(li => {
      li.querySelector("[data-al-convoy]").onclick = (ev) => conCarga(ev.currentTarget, async () => {
        const o = h.sheet.inventario.objetos.find(x => x.id === li.dataset.id);
        const objetos = [viaje(srd, o, cantidadDe(li, o.cantidad))];
        await moverAlConvoy(cid, personaje(h), { objetos }, aid);
        hecho(`Movido a ${conv.nombre}`);
      });
    });
    det.querySelector("[data-oro-al-convoy]")?.addEventListener("click", (ev) => conCarga(ev.currentTarget, async () => {
      const oro = Math.max(1, Math.min(h.sheet.inventario.oro, Math.floor(Number(det.querySelector("[data-cant-oro]").value) || 1)));
      await moverAlConvoy(cid, personaje(h), { oro }, aid);
      hecho(`Oro movido a ${conv.nombre}`);
    }));
  });

  // DM: undo
  contenedor.querySelectorAll("[data-deshacer]").forEach(b => {
    b.onclick = () => {
      const m = movs.find(x => x.id === b.dataset.deshacer);
      if (!confirm(`¿Deshacer «${m.texto}»? Todo vuelve a donde estaba.`)) return;
      conCarga(b, async () => { await deshacer(cid, m); hecho("Movimiento deshecho"); });
    };
  });

  activarFichas(contenedor);
  const reglas = c.reglas || { carga: "libre" };
  if (soyDm) activarRecompensa(contenedor, cid, srd, grupo, hecho, todos, aid, hojas, reglas, c);
  activarComercio(contenedor, cid, srd, grupo, abiertos, hecho, hojas, reglas, c);
  if (comercio) montarTiendas(contenedor.querySelector("#tiendas"), { cid, c, srd, soyDm, miHoja, grupo }); // D5
}

function activarComercio(contenedor, cid, srd, grupo, abiertos, hecho, hojas = [], reglas = { carga: "libre" }, c = null) {
  const porId = (id) => abiertos.find(t => t.id === id);
  contenedor.querySelectorAll("[data-ofertar]").forEach(b => {
    b.onclick = () => {
      const t = porId(b.dataset.ofertar);
      const campo = b.closest("li").querySelector("[data-precio]");
      const precio = campo.value === "" ? Number(campo.placeholder) : Math.floor(Number(campo.value));
      if (!Number.isFinite(precio) || precio < 0 || campo.placeholder === "" && campo.value === "") return toast("Escribe un precio en PO", "error");
      conCarga(b, async () => { await responderVenta(cid, t, precio); hecho(`Ofreciste ${precio} PO`); });
    };
  });
  contenedor.querySelectorAll("[data-no-compran]").forEach(b => {
    b.onclick = () => conCarga(b, async () => { await responderVenta(cid, porId(b.dataset.noCompran), null); hecho("Venta rechazada"); });
  });
  contenedor.querySelectorAll("[data-retirar]").forEach(b => {
    b.onclick = () => conCarga(b, async () => { await cerrarTrato(cid, porId(b.dataset.retirar), "cancelado"); hecho("Oferta retirada"); });
  });
  contenedor.querySelectorAll("[data-cancelar-trato]").forEach(b => {
    b.onclick = () => conCarga(b, async () => { await cerrarTrato(cid, porId(b.dataset.cancelarTrato), "cancelado"); hecho("Venta cancelada"); });
  });
  contenedor.querySelectorAll("[data-rechazar-trato]").forEach(b => {
    b.onclick = () => conCarga(b, async () => { await cerrarTrato(cid, porId(b.dataset.rechazarTrato), "rechazado"); hecho("Oferta rechazada"); });
  });
  contenedor.querySelectorAll("[data-aceptar-trato]").forEach(b => {
    b.onclick = () => conCarga(b, async () => {
      const t = porId(b.dataset.aceptarTrato);
      await aceptarTrato(cid, t);
      hecho(t.sentido === "venta" ? `Vendido por ${t.precio} PO` : `Compraste ${textoObjetos([t.objeto])}`);
    });
  });

  // DM: offer one object (SRD or custom) to a player; the card measures it against that player's character and the
  // price starts as the suggested one (SRD price × quantity), which the DM can change.
  contenedor.querySelector("#abrir-oferta")?.addEventListener("click", () => {
    let para = grupo[0];
    abrirCatalogoObjetos(srd, {
      titulo: "Ofrecer un objeto", uno: true, propio: true, propioDm: true, extras: objetosDeCampana(cid),
      para: () => paraDe(hojas, para?.sid, reglas),
      cabecera: {
        html: () => `<label>Para <select data-para>${grupo.map(p => `<option value="${esc(p.sid)}" ${p.sid === para?.sid ? "selected" : ""}>${esc(p.nombre)}</option>`).join("")}</select></label>`,
        activar: (caja, redibujar) => { caja.querySelector("[data-para]").onchange = (ev) => { para = grupo.find(p => p.sid === ev.target.value); redibujar(); }; }
      },
      revisar: { boton: "Enviar oferta",
        html: (items) => {
          const x = items[0];
          const sugerido = x && srd.objetos[x.el.id] ? precioSugerido(srd, { id: x.el.id }, x.cantidad) : null;
          return `<p class="nota">Para <strong>${esc(para?.nombre || "")}</strong>. Si acepta, paga y recibe el objeto.</p>
            <label>Precio (PO) <input name="precio" type="number" min="0" step="1" placeholder="${sugerido ?? ""}" ${sugerido == null ? "required" : ""}>
              <small>${sugerido != null ? `Sugerido: ${sugerido} PO (${esc(textoSugerido(srd, { id: x.el.id }))}). Déjalo vacío para usarlo.` : "Escribe el precio."}</small></label>
            <label>Nota (opcional) <input name="nota" maxlength="200" placeholder="Ej. En la tienda de Mirabel"></label>`;
        } },
      alConfirmar: async (cesta, d, form) => {
        const objeto = objetoDeCesta(srd, cesta[0]);
        const campo = form.elements.precio;
        const precio = campo.value === "" ? Number(campo.placeholder) : Math.floor(Number(campo.value));
        if (campo.value === "" && campo.placeholder === "" || !Number.isFinite(precio) || precio < 0) return "Escribe un precio en PO";
        if (!srd.objetos[objeto.id]) { if (!objeto.peso) delete objeto.peso; } else { delete objeto.peso; }
        await ofrecerCompra(cid, para, objeto, precio, String(d.get("nota") || "").trim());
        if (c) revelarObjetos(c, [objeto]);
        if (cesta[0].el.privado) await guardarNotasObjetos(cid, [cesta[0].el]).catch(e => console.warn(e));
        hecho(`Oferta enviada a ${para.nombre}`);
      }
    });
  });
}

// Quantity stepper for one object row (starts at 1, up to what there is).
const pasoCantidad = (max) => `<span class="contador" role="group" aria-label="Cantidad">
  <button type="button" class="btn-mini" data-paso="-1" disabled aria-label="Uno menos">−</button>
  <span class="cuenta" data-cant data-max="${max}">1</span>
  <button type="button" class="btn-mini" data-paso="1" aria-label="Uno más">+</button></span>`;

// "Para ti" target for a catalog: the character sheet with that id, if any.
function paraDe(hojas, sid, reglas) {
  const h = hojas.find(x => x.id === sid);
  return h ? { clave: sid, hoja: h.sheet, reglas } : null;
}

// DM reward: the catalog (with "Para" at the top, so the cards speak about that character), quantities, custom objects,
// then gold and a note in the review, and "Entregar".
function activarRecompensa(contenedor, cid, srd, grupo, hecho, todos, aid, hojas, reglas, c = null) {
  contenedor.querySelector("#abrir-recompensa")?.addEventListener("click", () => {
    let destino = `almacen:${aid}`;
    const nombreDestino = () => grupo.find(p => p.sid === destino)?.nombre || todos.find(a => `almacen:${a.aid}` === destino)?.nombre || "";
    const opcionesPara = () => `${todos.map(a => `<option value="almacen:${a.aid}" ${destino === `almacen:${a.aid}` ? "selected" : ""}>${esc(a.nombre)}${a.capacidadObjetos === 0 ? " (solo oro)" : ""}</option>`).join("")}
      ${grupo.length ? `<optgroup label="Un personaje">${grupo.map(p => `<option value="${esc(p.sid)}" ${destino === p.sid ? "selected" : ""}>${esc(p.nombre)}</option>`).join("")}</optgroup>` : ""}`;
    abrirCatalogoObjetos(srd, {
      titulo: "Dar recompensa", propio: true, propioDm: true, vacioPermitido: true, extras: objetosDeCampana(cid),
      para: () => paraDe(hojas, destino, reglas),
      cabecera: {
        html: () => `<label>Para <select data-para>${opcionesPara()}</select></label>`,
        activar: (caja, redibujar) => { caja.querySelector("[data-para]").onchange = (ev) => { destino = ev.target.value; redibujar(); }; }
      },
      revisar: { boton: "Entregar", ir: "Revisar y entregar",
        html: () => `<label>Para <select name="destino">${opcionesPara()}</select></label>
          <label>Oro (PO) <input name="oro" type="number" min="0" step="1" value="0" inputmode="numeric"></label>
          <label>Nota (opcional) <textarea name="nota" rows="2" maxlength="300" placeholder="Ej. Del cofre del dragón"></textarea></label>`,
        activar: (form) => { form.elements.destino.onchange = (ev) => { destino = ev.target.value; }; } },
      alConfirmar: async (cesta, d) => {
        const objetos = cesta.map(x => objetoDeCesta(srd, x));
        const oro = Math.max(0, Math.floor(Number(d.get("oro")) || 0));
        if (!oro && !objetos.length) return "Añade oro u objetos a la recompensa";
        destino = d.get("destino");
        const para = grupo.find(p => p.sid === destino) || null;
        const al = para ? null : todos.find(a => `almacen:${a.aid}` === destino);
        if (al && objetos.length && al.capacidadObjetos === 0) return `${al.nombre} no guarda objetos: entrégalos a un personaje (el oro sí puede ir ahí).`;
        await darRecompensa(cid, { destino: para, objetos, oro, nota: String(d.get("nota") || "").trim(), aid: para ? "estado" : destino.slice(8) });
        if (c) revelarObjetos(c, objetos);
        const privados = cesta.filter(x => x.el.privado).map(x => x.el);
        if (privados.length) await guardarNotasObjetos(cid, privados).catch(e => console.warn(e));
        hecho(`Recompensa entregada a ${nombreDestino()}`);
      }
    });
  });
}


// ⚙ Ajustes → Almacenes (DM): every storage with its capacities, open/close, and a new one. The party convoy is always
// open. Opening and closing the current storage is also at hand in the Convoy.
export async function montarAjustesAlmacenes(contenedor, cid) {
  if (!contenedor) return;
  const todos = await listaAlmacenes(cid);
  contenedor.innerHTML = `
    <section class="tarjeta" id="gestion-almacenes">
      <h2>Almacenes</h2>
      <p class="nota">Abre el almacén del lugar donde está el grupo (casa, banco…). El convoy del grupo siempre está abierto.</p>
      <ul class="lista">${todos.map(a => `<li data-gestion="${a.aid}">
        <div><strong>${esc(a.nombre)}</strong><small>Objetos: ${limite(a.capacidadObjetos, "lb")} · Oro: ${limite(a.capacidadOro, "PO")}</small></div>
        <div class="acciones">${a.aid === "estado" ? `<span class="estado ok">Siempre abierto</span>`
          : `<button class="btn btn-chico ${a.abierto ? "btn-activo" : ""}" data-abrir="${a.aid}" data-valor="${!a.abierto}">${a.abierto ? "Abierto · cerrar" : "Cerrado · abrir"}</button>`}</div>
        <details class="editar-almacen"><summary>Editar</summary>
          <form class="formulario" data-editar-almacen="${a.aid}">
            ${a.aid === "estado" ? "" : `<label>Nombre <input name="nombre" maxlength="40" value="${esc(a.nombre)}" required></label>`}
            <label>Objetos (lb) <input name="capObjetos" type="number" min="0" value="${a.capacidadObjetos ?? ""}" placeholder="Sin límite"></label>
            <label>Oro (PO) <input name="capOro" type="number" min="0" value="${a.capacidadOro ?? ""}" placeholder="Sin límite"></label>
            <button class="btn btn-chico btn-primario" type="submit">Guardar</button>
          </form></details>
      </li>`).join("")}</ul>
      <form id="form-almacen" class="formulario">
        <h3>Nuevo almacén</h3>
        <label>Nombre <input name="nombre" maxlength="40" required placeholder="Ej. Banco de Neverwinter, Casa, Caja fuerte"></label>
        <div class="formulario en-linea">
          <label>Objetos (lb) <input name="capObjetos" type="number" min="0" placeholder="Sin límite"></label>
          <label>Oro (PO) <input name="capOro" type="number" min="0" placeholder="Sin límite"></label>
        </div>
        <button class="btn btn-primario" type="submit">Crear almacén</button>
      </form>
    </section>`;
  const hecho = (mensaje) => { toast(mensaje); estado.render(); };
  contenedor.querySelectorAll("[data-abrir]").forEach(b => {
    b.onclick = () => conCarga(b, async () => { await configurarAlmacen(cid, b.dataset.abrir, { abierto: b.dataset.valor === "true" }); hecho(b.dataset.valor === "true" ? "Almacén abierto" : "Almacén cerrado"); });
  });
  const num = (v) => v === "" || v == null ? null : Math.max(0, Math.floor(Number(v)));
  contenedor.querySelectorAll("[data-editar-almacen]").forEach(f => {
    f.onsubmit = (ev) => {
      ev.preventDefault();
      const d = new FormData(f);
      const campos = { capacidadObjetos: num(d.get("capObjetos")), capacidadOro: num(d.get("capOro")), ...(d.get("nombre") ? { nombre: d.get("nombre").trim() } : {}) };
      conCarga(f.querySelector("button"), async () => { await configurarAlmacen(cid, f.dataset.editarAlmacen, campos); hecho("Almacén actualizado"); });
    };
  });
  const formAlmacen = contenedor.querySelector("#form-almacen");
  formAlmacen?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const d = new FormData(formAlmacen);
    conCarga(formAlmacen.querySelector("button"), async () => {
      elegido[cid] = await crearAlmacen(cid, { nombre: d.get("nombre").trim(), capacidadObjetos: num(d.get("capObjetos")), capacidadOro: num(d.get("capOro")) });
      hecho("Almacén creado (cerrado). Ábrelo cuando el grupo esté ahí.");
    });
  });
}
