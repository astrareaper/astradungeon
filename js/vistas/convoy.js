// Convoy section of the campaign space (players and DM): the party's storages (the convoy, always open, and the ones the
// DM creates: bank, house…, opened and closed by the DM), inbox "Por recibir", requests waiting for approval,
// trade, DM rewards and undo, and each storage's history.
import { esc, toast, conCarga } from "../ui.js?v=202612051730";
import { controlDe } from "../personajes.js?v=202612051730";
import { estado } from "../estado.js?v=202612051730";
import { db, doc, collection } from "../firebase.js?v=202612051730";
import { escuchar, refrescarVista } from "../vivo.js?v=202612051730";
import { opcionesEquipo, nombreDeObjeto, esConsumible } from "./hoja.js?v=202612051730";
import { pesoObjeto } from "../reglas.js?v=202612051730";
import {
  almacenes as listaAlmacenes, crearAlmacen, configurarAlmacen, moverEntreAlmacenes, envios, solicitudes, movimientos, pendientesPara, textoObjetos, textoSolicitud, partes, nuevoIdPropio, DESHACIBLES,
  cambiarModo, darRecompensa, moverAlConvoy, deshacer, tomar, depositar, enviar, repartir,
  aceptarEnvio, rechazarEnvio, pedir, cancelarSolicitud, resolverSolicitud,
  tratos, precioSugerido, textoSugerido, responderVenta, ofrecerCompra, aceptarTrato, cerrarTrato
} from "../convoy.js?v=202612051730";

const MODOS = {
  libre: ["Libre", "Cualquiera puede tomar, enviar o repartir sin pedir permiso. Todos reciben un aviso de quién tomó qué."],
  aprobacion: ["Con aprobación", "Para tomar, enviar o repartir del convoy, otro jugador tiene que aprobarlo (basta con uno). Dejar cosas en el convoy no necesita aprobación."]
};
export const nombreObjeto = nombreDeObjeto;
// An object as it travels (keeps the custom description, consumable flag and unit weight).
const viaje = (srd, o, cantidad) => ({ id: o.id, nombre: nombreObjeto(srd, o), ...(o.descripcion ? { descripcion: o.descripcion } : {}),
  ...(o.consumible !== undefined ? { consumible: o.consumible } : {}), peso: pesoObjeto(srd, o), cantidad });
// Which storage each person is looking at (per campaign, kept while the app is open).
const elegido = {};
const limite = (v, unidad) => v == null ? `sin límite` : `${v} ${unidad}`;
// uid: whoever plays the sheet now (its owner, the player it's lent to, or the DM for a PNJ).
const personaje = (h) => ({ sid: h.id, uid: controlDe(h), nombre: h.name || "Sin nombre" });

function fechaHora(ts) {
  const d = ts?.toDate ? ts.toDate() : null;
  return d ? d.toLocaleString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
}

// Fills `contenedor` with the convoy. `hojas`: the campaign's active sheets; `miHoja`: the player's own sheet (null for the DM).
export async function montarConvoy(vista, contenedor, { cid, c, srd, soyDm, miHoja = null, hojas = [] }) {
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
    ${soyDm ? `<details class="tarjeta" id="gestion-almacenes">
      <summary><h2>Almacenes</h2></summary>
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
    </details>` : ""}`;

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
      ${soyDm ? `<div class="filtros" role="group" aria-label="Modo del convoy">
          ${Object.entries(MODOS).map(([m, [t]]) => `<button class="filtro ${conv.modo === m ? "activo" : ""}" data-modo="${m}" aria-pressed="${conv.modo === m}">${esc(t)}</button>`).join("")}
        </div>` : ""}
    </section>`;

  const htmlRecompensa = soyDm ? `
    <details class="tarjeta recompensa" id="recompensa">
      <summary><h2>Dar recompensa</h2></summary>
      <form id="form-recompensa" class="formulario">
        <label>Para <select name="destino">${todos.map(a => `<option value="almacen:${a.aid}" ${a.aid === aid ? "selected" : ""}>${esc(a.nombre)}${a.capacidadObjetos === 0 ? " (solo oro)" : ""}</option>`).join("")}
          <optgroup label="Un personaje">${opciones(grupo)}</optgroup></select></label>
        <label>Oro (PO) <input name="oro" type="number" min="0" step="1" value="0" inputmode="numeric"></label>
        <fieldset class="recompensa-objetos">
          <legend>Objetos</legend>
          <div class="formulario en-linea">
            <select name="srd" aria-label="Objeto del SRD"><option value="">— Equipo del SRD —</option>${opcionesEquipo(srd, false)}</select>
            <input name="cant_srd" type="number" min="1" value="1" aria-label="Cantidad" class="cantidad-corta">
            <button type="button" id="agregar-srd" class="btn btn-chico">Añadir</button>
          </div>
          <div class="formulario en-linea">
            <input name="propio" maxlength="60" placeholder="Objeto propio, ej. Amuleto de la luna" aria-label="Objeto propio">
            <input name="cant_propio" type="number" min="1" value="1" aria-label="Cantidad" class="cantidad-corta">
            <button type="button" id="agregar-propio" class="btn btn-chico">Añadir</button>
          </div>
          <input name="desc_propio" maxlength="300" placeholder="Descripción del objeto propio (opcional)" aria-label="Descripción del objeto propio">
          <label class="opcion"><input type="checkbox" name="consumible_propio"> El objeto propio es consumible (se gasta al usarlo)</label>
          <label>Peso del objeto propio (lb) <input name="peso_propio" type="number" min="0" step="0.1" value="0"></label>
          <ul class="lista" id="lista-recompensa"></ul>
        </fieldset>
        <label>Nota (opcional) <textarea name="nota" rows="2" maxlength="300" placeholder="Ej. Del cofre del dragón"></textarea></label>
        <button class="btn btn-primario" type="submit">Entregar</button>
      </form>
    </details>` : "";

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
      ${soyDm && grupo.length ? `<details class="ofrecer">
        <summary>Ofrecer un objeto a un jugador</summary>
        <form id="form-ofrecer" class="formulario">
          <label>Para <select name="destino">${opciones(grupo)}</select></label>
          <label>Objeto del SRD <select name="srd"><option value="">— Equipo del SRD —</option>${opcionesEquipo(srd, false)}</select></label>
          <label>…o uno propio <input name="propio" maxlength="60" placeholder="Ej. Espada de la reina"></label>
          <input name="desc" maxlength="300" placeholder="Descripción del objeto propio (opcional)" aria-label="Descripción">
          <label class="opcion"><input type="checkbox" name="consumible"> Consumible</label>
          <label>Peso del objeto propio (lb) <input name="peso" type="number" min="0" step="0.1" value="0"></label>
          <div class="formulario en-linea">
            <label>Cantidad <input name="cantidad" type="number" min="1" value="1" class="cantidad-corta"></label>
            <label>Precio (PO) <input name="precio" type="number" min="0" step="1" class="cantidad-corta" title="Elige un objeto del SRD para ver el precio sugerido"></label>
          </div>
          <label>Nota (opcional) <input name="nota" maxlength="200" placeholder="Ej. En la tienda de Mirabel"></label>
          <button class="btn btn-primario" type="submit">Enviar oferta</button>
        </form>
      </details>` : ""}
    </section>`;

  const htmlObjetos = `
    <section class="tarjeta">
      <h2>Objetos</h2>
      ${conv.contenido.objetos.length ? `<ul class="lista objetos-convoy">${conv.contenido.objetos.map(o => {
        const n = libre(o);
        return `<li data-id="${esc(o.id)}">
          <div><span><strong>${esc(nombreObjeto(srd, o))}</strong>${o.cantidad > 1 ? ` <span class="cantidad">×${o.cantidad}</span>` : ""}</span>
            ${esConsumible(srd, o) ? `<small class="etiqueta-consumible">Consumible</small>` : ""}
            ${o.descripcion ? `<small>${esc(o.descripcion)}</small>` : ""}
            ${reservado.objetos[o.id] ? `<small class="reservado">${reservado.objetos[o.id]} reservado${reservado.objetos[o.id] > 1 ? "s" : ""} (esperando aprobación)</small>` : ""}</div>
          ${n && !cerrado ? `<div class="acciones">
            ${n > 1 ? `<input type="number" class="cantidad-corta" data-cant min="1" max="${n}" value="1" aria-label="Cantidad">` : ""}
            ${yo ? `<button class="btn btn-chico" data-tomar>${conAprobacion ? "Pedir" : "Tomar"}</button>` : ""}
            ${destinos.length || soyDm ? `<select data-destino aria-label="Enviar a">${opcionesDestino(soyDm ? "Dar o mover a…" : "Enviar a…")}</select>
              <button class="btn btn-chico" data-enviar>${soyDm ? "Dar" : "Enviar"}</button>` : ""}
          </div>` : ""}
        </li>`;
      }).join("")}</ul>` : `<p class="nota">${conv.capacidadObjetos === 0 ? "Este almacén no guarda objetos." : `No hay objetos. ${soyDm ? "Usa «Dar recompensa» para llenarlo." : "Aquí llegan las recompensas del DM y lo que el grupo deja."}`}</p>`}
    </section>`;

  const reparto = partes(oroLibre, grupo.length);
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
          <div class="casillas">${grupo.map(p => `<label class="opcion"><input type="checkbox" name="reparto" value="${esc(p.sid)}" checked> ${esc(p.nombre)}</label>`).join("")}</div>
          <p class="nota" id="vista-reparto">${reparto.cada} PO para cada uno${reparto.sobra ? `; ${reparto.sobra} PO se quedan en el convoy` : ""}.</p>
          <button class="btn btn-primario" id="repartir">${conAprobacion ? "Pedir reparto" : "Repartir"}</button>
        </details>` : ""}` : `<p class="nota">${cerrado ? `Hay ${conv.contenido.oro} PO guardados.` : conv.contenido.oro ? "Todo el oro está reservado por solicitudes pendientes." : "No hay oro."}</p>`}
    </section>`;

  const misObjetos = (miHoja?.sheet?.inventario?.objetos || []).map((o, i) => ({ ...o, i })).filter(o => o.cantidad > 0);
  const htmlMio = yo ? `
    <section class="tarjeta">
      <h2>Desde tu inventario</h2>
      <p class="nota">Déjalo en un almacén abierto o envíaselo a un compañero (tendrá que aceptarlo).</p>
      <form id="form-mio" class="formulario">
        <div class="formulario en-linea">
          <select name="objeto" aria-label="Objeto"><option value="">— Objeto —</option>
            ${misObjetos.map(o => `<option value="${o.i}">${esc(nombreObjeto(srd, o))}${o.cantidad > 1 ? ` (tienes ${o.cantidad})` : ""}</option>`).join("")}</select>
          <input name="cantidad" type="number" min="1" value="1" aria-label="Cantidad" class="cantidad-corta">
        </div>
        <label>Oro (PO) <input name="oro" type="number" min="0" max="${miHoja.sheet.inventario?.oro || 0}" value="0"> <small>Tienes ${miHoja.sheet.inventario?.oro || 0} PO</small></label>
        <label>Para <select name="destino">${todos.filter(a => a.abierto).map(a => `<option value="almacen:${a.aid}" ${a.aid === aid ? "selected" : ""}>${esc(a.nombre)}</option>`).join("")}
          ${companeros.length ? `<optgroup label="Un compañero">${opciones(companeros)}</optgroup>` : ""}</select></label>
        <label>Nota (opcional) <input name="nota" maxlength="200"></label>
        <button class="btn btn-primario" type="submit">Enviar</button>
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
            <div class="acciones">${o.cantidad > 1 ? `<input type="number" class="cantidad-corta" data-cant min="1" max="${o.cantidad}" value="1" aria-label="Cantidad">` : ""}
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
      <h2>Historial de ${esc(conv.nombre)}</h2>
      ${movs.length ? `<ul class="lista historial">${movs.slice(0, 40).map(m => `
        <li class="${m.deshecho ? "deshecho" : ""}"><div><strong>${esc(m.texto)}</strong>
          ${m.nota ? `<small>«${esc(m.nota)}»</small>` : ""}
          <small>${esc(m.porNombre || "")} · ${esc(fechaHora(m.creado))}</small></div>
          <div class="acciones">${m.deshecho ? `<span class="estado">Deshecho</span>`
            : soyDm && DESHACIBLES.includes(m.tipo) ? `<button class="btn btn-chico" data-deshacer="${esc(m.id)}">Deshacer</button>` : ""}</div>
        </li>`).join("")}</ul>` : `<p class="nota">Aún no hay movimientos.</p>`}
    </section>`;

  contenedor.innerHTML = htmlAlmacenes + htmlCabeza + htmlRecompensa + htmlPorRecibir + htmlSolicitudes + htmlComercio + htmlObjetos + htmlOro + htmlMio + htmlInventarios + htmlEnCamino + htmlHistorial;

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
  const cantidadDe = (raiz, max) => Math.max(1, Math.min(max, Math.floor(Number(raiz.querySelector("[data-cant]")?.value) || 1)));
  const objetoConvoy = (id, n) => {
    return viaje(srd, conv.contenido.objetos.find(x => x.id === id), n);
  };
  const memberUids = c.memberUids || [];

  // storages: choose, open/close, edit, create
  contenedor.querySelectorAll("[data-almacen]").forEach(b => { b.onclick = () => { elegido[cid] = b.dataset.almacen; estado.render(); }; });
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

  contenedor.querySelectorAll("[data-modo]").forEach(b => {
    b.onclick = () => conCarga(b, async () => { await cambiarModo(cid, b.dataset.modo); hecho(`Modo del convoy: ${MODOS[b.dataset.modo][0]}`); });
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

  // from my inventory
  const formMio = contenedor.querySelector("#form-mio");
  formMio?.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const d = new FormData(formMio);
    const inv = miHoja.sheet.inventario;
    const o = d.get("objeto") === "" ? null : inv.objetos[Number(d.get("objeto"))];
    const objetos = o ? [viaje(srd, o, Math.max(1, Math.min(o.cantidad, Math.floor(Number(d.get("cantidad")) || 1))))] : [];
    const oro = Math.max(0, Math.min(inv.oro || 0, Math.floor(Number(d.get("oro")) || 0)));
    if (!objetos.length && !oro) return toast("Elige un objeto u oro", "error");
    const destino = d.get("destino");
    conCarga(formMio.querySelector("button[type=submit]"), async () => {
      if (destino.startsWith("almacen:")) { await depositar(cid, yo, { objetos, oro }, destino.slice(8)); return hecho("Lo dejaste guardado"); }
      const para = porSid(destino);
      await enviar(cid, { desde: yo, para, objetos, oro, nota: d.get("nota").trim() });
      hecho(`Enviado a ${para.nombre}. Le falta aceptarlo.`);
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

  if (soyDm) activarRecompensa(contenedor, cid, srd, grupo, hecho, todos);
  activarComercio(contenedor, cid, srd, grupo, abiertos, hecho);
}

function activarComercio(contenedor, cid, srd, grupo, abiertos, hecho) {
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

  // DM: offer an item; the price field suggests the SRD price (placeholder) and leaves the decision to the DM.
  const form = contenedor.querySelector("#form-ofrecer");
  if (!form) return;
  const sugerir = () => {
    const id = form.srd.value;
    const n = Math.max(1, Number(form.cantidad.value) || 1);
    const o = { id };
    const p = id ? precioSugerido(srd, o, n) : null;
    form.precio.placeholder = p ?? "";
    form.precio.title = id ? textoSugerido(srd, o) : "Elige un objeto del SRD para ver el precio sugerido";
  };
  form.srd.addEventListener("change", sugerir);
  form.cantidad.addEventListener("input", sugerir);
  form.onsubmit = (ev) => {
    ev.preventDefault();
    const para = grupo.find(p => p.sid === form.destino.value);
    const cantidad = Math.max(1, Math.floor(Number(form.cantidad.value) || 1));
    const nombre = form.propio.value.trim();
    const id = form.srd.value;
    if (!id && !nombre) return toast("Elige un objeto del SRD o escribe uno propio", "error");
    const objeto = id ? { id, nombre: srd.objetos[id]?.nombre || id, cantidad }
      : { id: nuevoIdPropio(), nombre, ...(form.desc.value.trim() ? { descripcion: form.desc.value.trim() } : {}), ...(form.consumible.checked ? { consumible: true } : {}),
          ...(Number(form.peso.value) > 0 ? { peso: Number(form.peso.value) } : {}), cantidad };
    const precio = form.precio.value === "" ? Number(form.precio.placeholder) : Math.floor(Number(form.precio.value));
    if (form.precio.value === "" && form.precio.placeholder === "" || !Number.isFinite(precio) || precio < 0) return toast("Escribe un precio en PO", "error");
    conCarga(form.querySelector("button[type=submit]"), async () => {
      await ofrecerCompra(cid, para, objeto, precio, form.nota.value.trim());
      hecho(`Oferta enviada a ${para.nombre}`);
    });
  };
}

// DM reward form: the list of objects lives here until "Entregar".
function activarRecompensa(contenedor, cid, srd, grupo, hecho, todos = []) {
  const form = contenedor.querySelector("#form-recompensa");
  const lista = [];
  const pintar = () => {
    contenedor.querySelector("#lista-recompensa").innerHTML = lista.map((o, i) => `
      <li><div><strong>${esc(o.nombre)}</strong>${o.cantidad > 1 ? ` ×${o.cantidad}` : ""}${o.consumible ? `<small class="etiqueta-consumible">Consumible</small>` : ""}${o.descripcion ? `<small>${esc(o.descripcion)}</small>` : ""}</div>
        <button type="button" class="btn btn-chico btn-peligro" data-quitar-rec="${i}" aria-label="Quitar ${esc(o.nombre)}">Quitar</button></li>`).join("");
    contenedor.querySelectorAll("[data-quitar-rec]").forEach(b => { b.onclick = () => { lista.splice(Number(b.dataset.quitarRec), 1); pintar(); }; });
  };
  const agregar = (o) => {
    const ya = lista.find(x => x.id === o.id);
    if (ya) ya.cantidad += o.cantidad; else lista.push(o);
    pintar();
  };
  contenedor.querySelector("#agregar-srd").onclick = () => {
    const id = form.srd.value;
    if (!id) return toast("Elige un objeto del SRD", "error");
    agregar({ id, nombre: srd.objetos[id]?.nombre || id, peso: pesoObjeto(srd, { id }), cantidad: Math.max(1, Number(form.cant_srd.value) || 1) });
    form.srd.value = ""; form.cant_srd.value = "1";
  };
  contenedor.querySelector("#agregar-propio").onclick = () => {
    const nombre = form.propio.value.trim();
    if (!nombre) return toast("Escribe el nombre del objeto", "error");
    const descripcion = form.desc_propio.value.trim();
    const peso = Math.max(0, Number(form.peso_propio.value) || 0);
    agregar({ id: nuevoIdPropio(), nombre, ...(descripcion ? { descripcion } : {}), ...(form.consumible_propio.checked ? { consumible: true } : {}), peso,
      cantidad: Math.max(1, Number(form.cant_propio.value) || 1) });
    form.propio.value = ""; form.desc_propio.value = ""; form.cant_propio.value = "1"; form.consumible_propio.checked = false; form.peso_propio.value = "0";
  };
  form.onsubmit = (ev) => {
    ev.preventDefault();
    const oro = Math.max(0, Math.floor(Number(form.oro.value) || 0));
    if (!oro && !lista.length) return toast("Añade oro u objetos a la recompensa", "error");
    const destino = grupo.find(p => p.sid === form.destino.value) || null;
    const al = destino ? null : todos.find(a => `almacen:${a.aid}` === form.destino.value);
    if (al && lista.length && al.capacidadObjetos === 0) return toast(`${al.nombre} no guarda objetos: entrégalos a un personaje (el oro sí puede ir ahí).`, "error");
    conCarga(form.querySelector("button[type=submit]"), async () => {
      await darRecompensa(cid, { destino, objetos: lista, oro, nota: form.nota.value.trim(), aid: form.destino.value.startsWith("almacen:") ? form.destino.value.slice(8) : "estado" });
      hecho(`Recompensa entregada a ${destino ? destino.nombre : form.destino.selectedOptions[0].textContent.replace(" (solo oro)", "").trim()}`);
    });
  };
}
