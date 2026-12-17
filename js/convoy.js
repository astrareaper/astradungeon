// Party convoy and rewards (phase 2).
//   campaigns/{cid}/convoy/estado                 { modo: "libre"|"aprobacion", contenido: { oro, objetos }, ultimoMovimiento }
//   campaigns/{cid}/convoy/estado/movimientos/{id} convoy history (create-only; the DM can only mark one as undone)
//   campaigns/{cid}/envios/{id}                    inbox "por recibir": the receiver accepts or rejects
//   campaigns/{cid}/solicitudes/{id}               requests in "Con aprobación" mode (another person approves)
//   campaigns/{cid}/tratos/{id}                    trade: a player sells to the DM, or the DM offers something for a price
// Every change runs in ONE transaction through `operar`: it re-reads the convoy and the sheets involved, applies the
// quantities, writes the sheet history (escribirCambioHoja) and a movement whose antes/despues match the stored convoy
// exactly (firestore.rules checks it, like the sheet history).
// Objects travel as { id, nombre, descripcion?, consumible?, cantidad }: SRD ids as they are, custom ones start with "propio_".
import { db, doc, collection, getDoc, getDocs, setDoc, query, where, runTransaction, serverTimestamp } from "./firebase.js?v=202612162031";
import { estado, nombreEnPerfil } from "./estado.js?v=202612162031";
import { limpiar, escribirCambioHoja } from "./personajes.js?v=202612162031";
import { enviarAviso } from "./avisos.js?v=202612162031";
import { ms } from "./ui.js?v=202612162031";

const yo = () => estado.user.uid;
const vacio = () => ({ oro: 0, objetos: [] });
const ref = {
  almacenes: (cid) => collection(db, "campaigns", cid, "convoy"),
  convoy: (cid, aid = "estado") => doc(db, "campaigns", cid, "convoy", aid),
  movs: (cid, aid = "estado") => collection(db, "campaigns", cid, "convoy", aid, "movimientos"),
  mov: (cid, id, aid = "estado") => doc(db, "campaigns", cid, "convoy", aid, "movimientos", id),
  envios: (cid) => collection(db, "campaigns", cid, "envios"),
  envio: (cid, id) => doc(db, "campaigns", cid, "envios", id),
  solicitudes: (cid) => collection(db, "campaigns", cid, "solicitudes"),
  solicitud: (cid, id) => doc(db, "campaigns", cid, "solicitudes", id),
  hoja: (cid, sid) => doc(db, "campaigns", cid, "sheets", sid),
  tratos: (cid) => collection(db, "campaigns", cid, "tratos"),
  trato: (cid, id) => doc(db, "campaigns", cid, "tratos", id)
};

// Movement types the DM can undo (receiving, returning and undoing are consequences, not moves of their own).
export const DESHACIBLES = ["recompensa", "tomar", "depositar", "enviar", "repartir", "mover"];
export const ORIGENES_CONVOY = ["convoy", "reparto", "aprobacion"]; // a rejected envío of these goes back to the convoy

export const nuevoIdPropio = () => `propio_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const neg = (objetos = []) => objetos.map(o => ({ ...o, cantidad: -o.cantidad }));
const yoNombre = () => nombreEnPerfil();

// "50 PO, Poción de curación ×2, Cuerda"
export function textoObjetos(objetos = [], oro = 0) {
  const partes = [];
  if (oro) partes.push(`${oro} PO`);
  for (const o of objetos) partes.push(o.cantidad > 1 ? `${o.nombre} ×${o.cantidad}` : o.nombre);
  return partes.join(", ") || "nada";
}

// ---------- Reading ----------

// A storage ("almacén"): the party convoy ("estado", always open) or one the DM creates (bank, house, safe…).
// capacidadObjetos: pounds (null = no limit, 0 = no objects); capacidadOro: PO (null = no limit; the convoy defaults to 1000).
const almacenDe = (aid, d = {}) => ({
  aid, nombre: d.nombre || (aid === "estado" ? "Convoy del grupo" : "Almacén"), modo: d.modo || "libre",
  abierto: aid === "estado" ? true : d.abierto !== false, contenido: d.contenido || vacio(),
  capacidadObjetos: d.capacidadObjetos ?? null, capacidadOro: d.capacidadOro !== undefined ? d.capacidadOro : (aid === "estado" ? 1000 : null)
});
export async function leerConvoy(cid, aid = "estado") {
  const s = await getDoc(ref.convoy(cid, aid));
  return almacenDe(aid, s.exists() ? s.data() : {});
}
// Every storage of the campaign, the party convoy first.
export async function almacenes(cid) {
  const docs = (await getDocs(ref.almacenes(cid))).docs.map(d => almacenDe(d.id, d.data()));
  if (!docs.some(a => a.aid === "estado")) docs.unshift(almacenDe("estado"));
  return docs.sort((a, b) => (a.aid === "estado" ? -1 : b.aid === "estado" ? 1 : a.nombre.localeCompare(b.nombre)));
}
export const pesoContenido = (contenido) => Math.round((contenido?.objetos || []).reduce((t, o) => t + (Number(o.peso) || 0) * (o.cantidad || 0), 0) * 10) / 10;

const lista = async (col) => (await getDocs(col)).docs.map(d => ({ id: d.id, ...d.data() }));
export const movimientos = async (cid, aid = "estado") => (await lista(ref.movs(cid, aid))).sort((a, b) => ms(b.creado) - ms(a.creado));
export const envios = async (cid) => (await lista(ref.envios(cid))).sort((a, b) => ms(b.creado) - ms(a.creado));
export const solicitudes = async (cid) => (await lista(ref.solicitudes(cid))).sort((a, b) => ms(b.creado) - ms(a.creado));
export const tratos = async (cid) => (await lista(ref.tratos(cid))).sort((a, b) => ms(b.creado) - ms(a.creado));

// What is waiting for me: envíos to accept (not the automatic ones), requests I can approve and trades to answer
// (the DM prices sales; a player answers offers).
export function pendientesPara(listaEnvios, listaSolicitudes, soyDm, listaTratos = []) {
  const porRecibir = listaEnvios.filter(e => e.estado === "por_recibir" && e.paraUid === yo() && !e.autoAceptar);
  const porAprobar = listaSolicitudes.filter(s => s.estado === "pendiente" && (soyDm || s.deUid !== yo()));
  const porComerciar = listaTratos.filter(t => soyDm ? t.estado === "pendiente" : t.estado === "ofertado" && t.uid === yo());
  return { porRecibir, porAprobar, porComerciar, total: porRecibir.length + porAprobar.length + porComerciar.length };
}

// ---------- The transaction behind everything ----------

// Adds (cantidad > 0) or removes (cantidad < 0) objects. Removing more than there is throws.
function cambiarObjetos(actual, cambios, enHoja, donde) {
  const l = structuredClone(actual || []);
  for (const c of cambios) {
    if (!c.cantidad) continue;
    const i = l.findIndex(o => o.id === c.id);
    if (c.cantidad > 0) {
      if (i >= 0) l[i].cantidad = (l[i].cantidad || 0) + c.cantidad;
      else if (enHoja) l.push(limpiar({ id: c.id, ...(c.id.startsWith("propio_") ? { nombre: c.nombre, descripcion: c.descripcion || undefined, peso: c.peso || undefined, def: c.def || undefined } : {}),
        consumible: c.consumible, cantidad: c.cantidad, equipado: false }));
      else l.push(limpiar({ id: c.id, nombre: c.nombre, descripcion: c.descripcion || undefined, consumible: c.consumible, peso: c.peso, def: c.def || undefined, cantidad: c.cantidad }));
    } else {
      const hay = i >= 0 ? l[i].cantidad || 0 : 0;
      if (hay < -c.cantidad) throw new Error(`${donde} ya no tiene ${c.nombre}${-c.cantidad > 1 ? ` ×${-c.cantidad}` : ""}. Actualiza e inténtalo de nuevo.`);
      l[i].cantidad = hay + c.cantidad;
      if (l[i].cantidad <= 0) l.splice(i, 1);
    }
  }
  return l;
}

function cambiarOro(actual, delta, donde) {
  const hay = actual || 0;
  if (delta < 0 && hay < -delta) throw new Error(`${donde} solo tiene ${hay} PO.`);
  return hay + delta;
}

// almacenes: { aid: { objetos: [±], oro: ± } } (or `convoy` + `aid` for one); hojas: { sid: { objetos, oro } };
// envios: data of new envíos; actualizar: [{ ref, campos, si(datos), error }] (si = condition on the stored doc);
// mov: the movement (tipo, texto, nota, objetos, oro, desde, aConvoy, aHojas, solicitudId, deshaceA).
// Each storage touched gets its own movement (the rules check each one against its storage); otherwise it goes to
// the party convoy's history. Closed storages and capacities are checked here (players only for "closed").
async function operar(cid, { almacenes: tocados = {}, convoy = null, aid = "estado", hojas = {}, envios: nuevos = [], actualizar = [], mov, rol = "player" }) {
  if (convoy) tocados = { ...tocados, [aid]: convoy };
  const aids = Object.keys(tocados);
  const movRefs = Object.fromEntries((aids.length ? aids : ["estado"]).map(a => [a, doc(ref.movs(cid, a))]));
  const principal = movRefs[aids[0] || "estado"];
  const envioRefs = nuevos.map(() => doc(ref.envios(cid)));
  const perfil = rol === "dm" ? "dm" : "player";
  await runTransaction(db, async (tx) => {
    // reads first (Firestore requires every read before any write)
    const snaps = {};
    for (const a of aids) snaps[a] = await tx.get(ref.convoy(cid, a));
    const previas = {};
    for (const sid of Object.keys(hojas)) {
      const s = await tx.get(ref.hoja(cid, sid));
      if (!s.exists()) throw new Error("No encontramos la hoja de ese personaje.");
      previas[sid] = s.data().sheet;
    }
    for (const a of actualizar) {
      if (!a.si) continue;
      const s = await tx.get(a.ref);
      if (!a.si(s.exists() ? s.data() : null)) throw new Error(a.error || "Esto ya cambió. Actualiza e inténtalo de nuevo.");
    }
    const cambios = {};
    for (const a of aids) {
      const existe = snaps[a].exists();
      const al = almacenDe(a, existe ? snaps[a].data() : {});
      const delta = tocados[a];
      if (!al.abierto && rol !== "dm") throw new Error(`${al.nombre} está cerrado: tienen que ir al lugar para usarlo.`);
      const antes = al.contenido;
      const despues = limpiar({ oro: cambiarOro(antes.oro, delta.oro || 0, al.nombre), objetos: cambiarObjetos(antes.objetos, delta.objetos || [], false, al.nombre) });
      if ((delta.oro || 0) > 0 && al.capacidadOro != null && despues.oro > al.capacidadOro)
        throw new Error(`${al.nombre} admite hasta ${al.capacidadOro} PO (tendría ${despues.oro}).`);
      if ((delta.objetos || []).some(o => o.cantidad > 0) && al.capacidadObjetos != null) {
        if (al.capacidadObjetos === 0) throw new Error(`${al.nombre} no guarda objetos: entrégalos a un personaje.`);
        const peso = pesoContenido(despues);
        if (peso > al.capacidadObjetos) throw new Error(`${al.nombre} aguanta ${al.capacidadObjetos} lb (quedaría con ${peso} lb).`);
      }
      cambios[a] = { existe, al, antes, despues };
    }
    const nuevas = {};
    for (const [sid, delta] of Object.entries(hojas)) {
      const h = structuredClone(previas[sid]);
      const quien = h.historia?.nombre || "Esa hoja";
      h.inventario = h.inventario || { oro: 0, objetos: [] };
      h.inventario.oro = cambiarOro(h.inventario.oro, delta.oro || 0, quien);
      h.inventario.objetos = cambiarObjetos(h.inventario.objetos, delta.objetos || [], true, quien);
      nuevas[sid] = limpiar(h);
    }
    // writes: each movement goes before its storage (the rules look for it with getAfter)
    for (const [a, r] of Object.entries(movRefs)) {
      const c = cambios[a];
      tx.set(r, { ...limpiar({ ...mov, aid: a, porUid: yo(), porNombre: nombreEnPerfil(perfil), rol, antes: c?.antes ?? null, despues: c?.despues ?? null,
        envioIds: envioRefs.map(x => x.id) }), creado: serverTimestamp() });
    }
    for (const [a, c] of Object.entries(cambios)) {
      if (c.existe) tx.update(ref.convoy(cid, a), { contenido: c.despues, ultimoMovimiento: movRefs[a].id, actualizado: serverTimestamp() });
      else tx.set(ref.convoy(cid, a), { modo: c.al.modo, contenido: c.despues, ultimoMovimiento: movRefs[a].id, actualizado: serverTimestamp() });
    }
    for (const sid of Object.keys(nuevas)) escribirCambioHoja(tx, cid, sid, previas[sid], nuevas[sid], { rol, tipo: "convoy", motivo: mov.texto });
    nuevos.forEach((e, i) => tx.set(envioRefs[i], {
      ...limpiar({ aid: aids[0] || "estado", ...e, deUid: yo(), deNombre: nombreEnPerfil(perfil), estado: "por_recibir", movimientoId: principal.id }), creado: serverTimestamp()
    }));
    for (const a of actualizar) tx.update(a.ref, a.campos);
  });
  return principal.id;
}

const aviso = (cid, datos) => enviarAviso(cid, { enlace: "convoy", ...datos }).catch(e => console.warn("Aviso no enviado", e));

// ---------- DM ----------

export async function cambiarModo(cid, modo) {
  const todos = await almacenes(cid);
  await runTransaction(db, async (tx) => {
    const snaps = [];
    for (const a of todos) snaps.push(await tx.get(ref.convoy(cid, a.aid)));
    todos.forEach((a, i) => {
      if (snaps[i].exists()) tx.update(ref.convoy(cid, a.aid), { modo });
      else tx.set(ref.convoy(cid, a.aid), { modo, contenido: vacio(), actualizado: serverTimestamp() });
    });
  });
  aviso(cid, { tipo: "convoy", titulo: modo === "libre" ? "El convoy ahora es libre" : "El convoy ahora pide aprobación",
    texto: modo === "libre" ? "Cualquiera puede tomar cosas; todos verán quién tomó qué." : "Para tomar, enviar o repartir del convoy, otro jugador tiene que aprobarlo." });
}

// DM: storages. A new one (bank, house, safe…), its settings (name, capacities, open/closed).
export async function crearAlmacen(cid, { nombre, capacidadObjetos = null, capacidadOro = null }) {
  const { modo } = await leerConvoy(cid);
  const r = doc(ref.almacenes(cid));
  await setDoc(r, { nombre, modo, abierto: false, capacidadObjetos, capacidadOro, contenido: vacio(), actualizado: serverTimestamp() });
  return r.id;
}
export async function configurarAlmacen(cid, aid, campos) {
  await runTransaction(db, async (tx) => {
    const s = await tx.get(ref.convoy(cid, aid));
    if (s.exists()) tx.update(ref.convoy(cid, aid), { ...campos, actualizado: serverTimestamp() });
    else tx.set(ref.convoy(cid, aid), { modo: "libre", contenido: vacio(), ...campos, actualizado: serverTimestamp() });
  });
  if ("abierto" in campos && aid !== "estado") {
    const { nombre } = await leerConvoy(cid, aid);
    aviso(cid, { tipo: "convoy", titulo: campos.abierto ? `${nombre} está abierto` : `${nombre} se cerró`,
      texto: campos.abierto ? "Pueden dejar y tomar cosas según las reglas del convoy." : "Ya no se puede usar hasta volver al lugar." });
  }
}
// DM: move between two storages.
export async function moverEntreAlmacenes(cid, de, a, { objetos = [], oro = 0 }) {
  const [x, y] = await Promise.all([leerConvoy(cid, de), leerConvoy(cid, a)]);
  const texto = `El DM movió ${textoObjetos(objetos, oro)} de ${x.nombre} a ${y.nombre}`;
  await operar(cid, { rol: "dm", almacenes: { [de]: { objetos: neg(objetos), oro: -oro }, [a]: { objetos, oro } },
    mov: { tipo: "mover", texto, objetos, oro, desde: { t: "convoy", aid: de }, aConvoy: { aid: a, objetos, oro } } });
  aviso(cid, { tipo: "convoy", titulo: texto });
}

// Reward to a storage (destino null; the party convoy unless `aid`) or straight to one character ({ sid, uid, nombre }).
export async function darRecompensa(cid, { destino = null, objetos = [], oro = 0, nota = "", aid = "estado" }) {
  if (!objetos.length && !oro) throw new Error("Añade oro u objetos a la recompensa.");
  const al = destino ? null : await leerConvoy(cid, aid);
  const para = destino ? destino.nombre : al.nombre;
  await operar(cid, {
    rol: "dm", aid,
    convoy: destino ? null : { objetos, oro },
    hojas: destino ? { [destino.sid]: { objetos, oro } } : {},
    mov: { tipo: "recompensa", texto: `Recompensa para ${para}: ${textoObjetos(objetos, oro)}`, nota, objetos, oro,
      desde: { t: "fuera" }, aConvoy: destino ? null : { aid, objetos, oro }, aHojas: destino ? [{ ...destino, objetos, oro }] : [] }
  });
  aviso(cid, { tipo: "recompensa", titulo: "¡Recompensa recibida!", texto: `Para ${para}: ${textoObjetos(objetos, oro)}${nota ? `. ${nota}` : ""}` });
}

// The DM moves things from one character to a storage.
export async function moverAlConvoy(cid, hoja, { objetos = [], oro = 0 }, aid = "estado") {
  const { nombre } = await leerConvoy(cid, aid);
  const texto = `El DM movió ${textoObjetos(objetos, oro)} de ${hoja.nombre} a ${nombre}`;
  await operar(cid, { rol: "dm", aid, convoy: { objetos, oro }, hojas: { [hoja.sid]: { objetos: neg(objetos), oro: -oro } },
    mov: { tipo: "mover", texto, objetos, oro, desde: { t: "hoja", ...hoja }, aConvoy: { aid, objetos, oro } } });
  aviso(cid, { tipo: "convoy", titulo: texto, para: [hoja.uid] });
}

// Undoes a movement: takes back what reached the convoy, sheets or envíos and returns it where it came from.
export async function deshacer(cid, mov) {
  const almacenesUndo = {};
  const enAlmacen = (a = "estado") => (almacenesUndo[a] ??= { objetos: [], oro: 0 });
  const hojas = {};
  const enHoja = (sid) => (hojas[sid] ??= { objetos: [], oro: 0 });
  const sumar = (d, objetos = [], oro = 0) => { d.objetos.push(...objetos); d.oro += oro; };
  const devolver = { objetos: [], oro: 0 };
  const actualizar = [{ ref: ref.mov(cid, mov.id, mov.aid || "estado"), campos: { deshecho: true, deshechoPor: yo() }, si: d => d && !d.deshecho, error: "Ese movimiento ya se deshizo." }];
  if (mov.aConvoy) { sumar(enAlmacen(mov.aConvoy.aid), neg(mov.aConvoy.objetos), -(mov.aConvoy.oro || 0)); sumar(devolver, mov.aConvoy.objetos, mov.aConvoy.oro || 0); }
  for (const h of mov.aHojas || []) { sumar(enHoja(h.sid), neg(h.objetos), -(h.oro || 0)); sumar(devolver, h.objetos, h.oro || 0); }
  for (const id of mov.envioIds || []) {
    const s = await getDoc(ref.envio(cid, id));
    if (!s.exists()) continue;
    const e = s.data();
    if (e.estado === "por_recibir") {
      actualizar.push({ ref: ref.envio(cid, id), campos: { estado: "cancelado", resueltoPor: yo(), resuelto: serverTimestamp() },
        si: d => d?.estado === "por_recibir", error: "Un envío cambió mientras tanto. Actualiza e inténtalo de nuevo." });
      sumar(devolver, e.objetos, e.oro || 0);
    } else if (e.estado === "aceptado") {
      sumar(enHoja(e.paraSheetId), neg(e.objetos), -(e.oro || 0));
      sumar(devolver, e.objetos, e.oro || 0);
    } // rejected or cancelled envíos already went back
  }
  if (mov.desde?.t === "convoy") sumar(enAlmacen(mov.desde.aid), devolver.objetos, devolver.oro);
  else if (mov.desde?.t === "hoja") sumar(enHoja(mov.desde.sid), devolver.objetos, devolver.oro);
  await operar(cid, { rol: "dm", almacenes: almacenesUndo, hojas, actualizar,
    mov: { tipo: "deshacer", deshaceA: mov.id, texto: `El DM deshizo: ${mov.texto}`, objetos: devolver.objetos, oro: devolver.oro } });
  aviso(cid, { tipo: "convoy", titulo: `El DM deshizo: ${mov.texto}` });
}

// ---------- Taking, leaving, sending, splitting ----------

// Take from the convoy into a sheet. The DM uses it to give something straight to a character.
const deAlmacen = (aid, nombre) => aid === "estado" ? "del convoy" : `de ${nombre}`;
export async function tomar(cid, hoja, { objetos = [], oro = 0 }, rol = "player", aid = "estado") {
  const dm = rol === "dm";
  const { nombre } = await leerConvoy(cid, aid);
  const texto = dm ? `El DM le dio a ${hoja.nombre} ${textoObjetos(objetos, oro)} ${deAlmacen(aid, nombre)}` : `${hoja.nombre} tomó ${textoObjetos(objetos, oro)} ${deAlmacen(aid, nombre)}`;
  await operar(cid, { rol, aid, convoy: { objetos: neg(objetos), oro: -oro }, hojas: { [hoja.sid]: { objetos, oro } },
    mov: { tipo: dm ? "mover" : "tomar", texto, objetos, oro, desde: { t: "convoy", aid }, aHojas: [{ ...hoja, objetos, oro }] } });
  aviso(cid, { tipo: "convoy", titulo: texto });
}

// Leave something from my sheet in the convoy (never needs approval).
export async function depositar(cid, hoja, { objetos = [], oro = 0 }, aid = "estado") {
  const { nombre } = await leerConvoy(cid, aid);
  const texto = `${hoja.nombre} dejó ${textoObjetos(objetos, oro)} en ${aid === "estado" ? "el convoy" : nombre}`;
  await operar(cid, { aid, convoy: { objetos, oro }, hojas: { [hoja.sid]: { objetos: neg(objetos), oro: -oro } },
    mov: { tipo: "depositar", texto, objetos, oro, desde: { t: "hoja", ...hoja }, aConvoy: { aid, objetos, oro } } });
  aviso(cid, { tipo: "convoy", titulo: texto });
}

// Send to a teammate (`para`), from the convoy (desde = "convoy") or from my sheet (desde = { sid, uid, nombre }).
// The teammate gets it in "Por recibir" and must accept it.
// `quien`: the sender's character name when sending from the convoy.
export async function enviar(cid, { desde, para, objetos = [], oro = 0, nota = "", quien = "", aid = "estado" }, rol = "player") {
  const deConvoy = desde === "convoy";
  const texto = deConvoy ? `${rol === "dm" ? "El DM" : quien || yoNombre()} envió ${textoObjetos(objetos, oro)} del convoy a ${para.nombre}`
    : `${desde.nombre} envió ${textoObjetos(objetos, oro)} a ${para.nombre}`;
  await operar(cid, {
    rol, aid,
    convoy: deConvoy ? { objetos: neg(objetos), oro: -oro } : null,
    hojas: deConvoy ? {} : { [desde.sid]: { objetos: neg(objetos), oro: -oro } },
    envios: [{ aid, paraUid: para.uid, paraSheetId: para.sid, paraNombre: para.nombre, deSheetId: deConvoy ? null : desde.sid,
      deEtiqueta: deConvoy ? "Del convoy" : desde.nombre, objetos, oro, nota, origen: deConvoy ? "convoy" : "jugador" }],
    mov: { tipo: "enviar", texto, nota, objetos, oro, desde: deConvoy ? { t: "convoy", aid } : { t: "hoja", ...desde } }
  });
  if (deConvoy) aviso(cid, { tipo: "convoy", titulo: texto });
  else aviso(cid, { tipo: "envio", titulo: `${desde.nombre} te envía algo`, texto: `${textoObjetos(objetos, oro)}${nota ? `. ${nota}` : ""}`, para: [para.uid] });
}

// Split convoy gold evenly among `destinos` (characters). The rest stays in the convoy.
// The DM's split lands on the sheets; a player's split goes as envíos (their own share straight to their sheet).
export function partes(oro, n) {
  const cada = n ? Math.floor(oro / n) : 0;
  return { cada, total: cada * n, sobra: oro - cada * n };
}

export async function repartir(cid, { destinos, oro, miHoja = null, aid = "estado" }, rol = "player") {
  const { cada, total } = partes(oro, destinos.length);
  if (!cada) throw new Error("No alcanza el oro para repartir entre tantos.");
  const dm = rol === "dm";
  const directos = destinos.filter(d => dm || d.sid === miHoja?.sid);
  const porEnvio = destinos.filter(d => !directos.includes(d));
  const texto = `${dm ? "El DM" : miHoja.nombre} repartió ${total} PO del convoy: ${cada} PO para ${destinos.map(d => d.nombre).join(", ")}`;
  await operar(cid, {
    rol, aid, convoy: { oro: -total },
    hojas: Object.fromEntries(directos.map(d => [d.sid, { oro: cada }])),
    envios: porEnvio.map(d => ({ aid, paraUid: d.uid, paraSheetId: d.sid, paraNombre: d.nombre, deEtiqueta: "Reparto del convoy", objetos: [], oro: cada, origen: "reparto" })),
    mov: { tipo: "repartir", texto, objetos: [], oro: total, desde: { t: "convoy", aid }, aHojas: directos.map(d => ({ ...d, objetos: [], oro: cada })) }
  });
  aviso(cid, { tipo: "convoy", titulo: texto });
}

// ---------- Inbox ----------

export async function aceptarEnvio(cid, e) {
  await operar(cid, {
    hojas: { [e.paraSheetId]: { objetos: e.objetos || [], oro: e.oro || 0 } },
    actualizar: [{ ref: ref.envio(cid, e.id), campos: { estado: "aceptado", resueltoPor: yo(), resuelto: serverTimestamp() },
      si: d => d?.estado === "por_recibir", error: "Este envío ya no está disponible." }],
    mov: { tipo: "recibir", texto: `${e.paraNombre} recibió ${textoObjetos(e.objetos, e.oro)} (${e.deEtiqueta})`, objetos: e.objetos || [], oro: e.oro || 0 }
  });
}

// Rejecting: things from the convoy go back to the convoy; things from a teammate go back to their inbox.
export async function rechazarEnvio(cid, e) {
  const alConvoy = ORIGENES_CONVOY.includes(e.origen);
  const texto = `${e.paraNombre} rechazó ${textoObjetos(e.objetos, e.oro)}${alConvoy ? " y volvió al convoy" : ` de ${e.deEtiqueta}`}`;
  await operar(cid, {
    aid: e.aid || "estado",
    convoy: alConvoy ? { objetos: e.objetos || [], oro: e.oro || 0 } : null,
    envios: alConvoy ? [] : [{ paraUid: e.deUid, paraSheetId: e.deSheetId, paraNombre: e.deEtiqueta, deSheetId: e.paraSheetId,
      deEtiqueta: `Devuelto por ${e.paraNombre}`, objetos: e.objetos || [], oro: e.oro || 0, origen: "devuelto" }],
    actualizar: [{ ref: ref.envio(cid, e.id), campos: { estado: "rechazado", resueltoPor: yo(), resuelto: serverTimestamp() },
      si: d => d?.estado === "por_recibir", error: "Este envío ya no está disponible." }],
    mov: { tipo: "devolver", texto, objetos: e.objetos || [], oro: e.oro || 0 }
  });
  aviso(cid, alConvoy ? { tipo: "convoy", titulo: texto } : { tipo: "envio", titulo: texto, para: [e.deUid] });
}

// Envíos that arrive already approved (my own approved request) are accepted as soon as I open the campaign.
export async function aceptarAutomaticos(cid) {
  const snap = await getDocs(query(ref.envios(cid), where("paraUid", "==", yo()), where("estado", "==", "por_recibir")));
  for (const d of snap.docs) {
    const e = { id: d.id, ...d.data() };
    if (!e.autoAceptar) continue;
    try { await aceptarEnvio(cid, e); } catch (err) { console.warn("No se pudo recibir", err); }
  }
}

// ---------- Requests ("Con aprobación" mode) ----------

export function textoSolicitud(s) {
  if (s.tipo === "tomar") return `${s.deNombre} pide tomar ${textoObjetos(s.objetos, s.oro)} del convoy`;
  if (s.tipo === "enviar") return `${s.deNombre} pide enviar ${textoObjetos(s.objetos, s.oro)} del convoy a ${s.para?.nombre}`;
  return `${s.deNombre} pide repartir ${s.oro} PO del convoy entre ${(s.destinos || []).map(d => d.nombre).join(", ")}`;
}

// tipo: "tomar" | "enviar" (para) | "repartir" (destinos, oro = what gets handed out).
export async function pedir(cid, { tipo, miHoja, objetos = [], oro = 0, para = null, destinos = null, nota = "", aid = "estado" }, memberUids = []) {
  const r = doc(ref.solicitudes(cid));
  const s = limpiar({ tipo, aid, deUid: yo(), deNombre: miHoja.nombre, deSheetId: miHoja.sid, objetos, oro, para, destinos, nota, estado: "pendiente" });
  await setDoc(r, { ...s, creado: serverTimestamp() });
  aviso(cid, { tipo: "solicitud", titulo: textoSolicitud(s), texto: "Basta con que alguien más lo apruebe.", solicitudId: r.id,
    para: [...memberUids.filter(u => u !== yo()), "dm"] });
}

export async function cancelarSolicitud(cid, s) {
  await runTransaction(db, async (tx) => {
    const d = await tx.get(ref.solicitud(cid, s.id));
    if (d.data()?.estado !== "pendiente") throw new Error("Esta solicitud ya se resolvió.");
    tx.update(ref.solicitud(cid, s.id), { estado: "cancelada", resueltaPor: yo(), resueltaNombre: yoNombre(), resuelta: serverTimestamp() });
  });
}

// Approve or reject someone else's request. Approving moves things out of the convoy right away:
// the DM puts them on the sheets; a player sends them as envíos (the requester's own ones are accepted automatically).
export async function resolverSolicitud(cid, s, aprobar, rol = "player") {
  if (s.deUid === yo()) throw new Error("Otra persona tiene que aprobar tu solicitud.");
  const cierre = { ref: ref.solicitud(cid, s.id),
    campos: { estado: aprobar ? "aprobada" : "rechazada", resueltaPor: yo(), resueltaNombre: yoNombre(), resuelta: serverTimestamp() },
    si: d => d?.estado === "pendiente", error: "Esta solicitud ya se resolvió." };
  if (!aprobar) {
    await runTransaction(db, async (tx) => {
      const d = await tx.get(cierre.ref);
      if (!cierre.si(d.data())) throw new Error(cierre.error);
      tx.update(cierre.ref, cierre.campos);
    });
    aviso(cid, { tipo: "solicitud", titulo: `${yoNombre()} rechazó tu solicitud`, texto: textoSolicitud(s), para: [s.deUid] });
    return;
  }
  const dm = rol === "dm";
  const solicitante = { sid: s.deSheetId, uid: s.deUid, nombre: s.deNombre };
  const objetos = s.objetos || [];
  const aid = s.aid || "estado";
  const base = { rol, aid, actualizar: [cierre] };
  const sello = ` (aprobó ${dm ? "el DM" : yoNombre()})`;
  if (s.tipo === "tomar") {
    const texto = `${s.deNombre} tomó ${textoObjetos(objetos, s.oro)} del convoy${sello}`;
    await operar(cid, { ...base, convoy: { objetos: neg(objetos), oro: -s.oro },
      hojas: dm ? { [s.deSheetId]: { objetos, oro: s.oro } } : {},
      envios: dm ? [] : [{ paraUid: s.deUid, paraSheetId: s.deSheetId, paraNombre: s.deNombre, deEtiqueta: "Del convoy (aprobado)", objetos, oro: s.oro, origen: "aprobacion", autoAceptar: true }],
      mov: { tipo: "tomar", texto, objetos, oro: s.oro, solicitudId: s.id, desde: { t: "convoy", aid }, aHojas: dm ? [{ ...solicitante, objetos, oro: s.oro }] : [] } });
    aviso(cid, { tipo: "convoy", titulo: texto });
  } else if (s.tipo === "enviar") {
    const texto = `${s.deNombre} envió ${textoObjetos(objetos, s.oro)} del convoy a ${s.para.nombre}${sello}`;
    await operar(cid, { ...base, convoy: { objetos: neg(objetos), oro: -s.oro },
      envios: [{ paraUid: s.para.uid, paraSheetId: s.para.sid, paraNombre: s.para.nombre, deEtiqueta: "Del convoy", objetos, oro: s.oro, nota: s.nota, origen: "convoy" }],
      mov: { tipo: "enviar", texto, objetos, oro: s.oro, solicitudId: s.id, desde: { t: "convoy", aid } } });
    aviso(cid, { tipo: "convoy", titulo: texto });
  } else {
    const destinos = s.destinos || [];
    const cada = destinos.length ? s.oro / destinos.length : 0;
    const texto = `${s.deNombre} repartió ${s.oro} PO del convoy: ${cada} PO para ${destinos.map(d => d.nombre).join(", ")}${sello}`;
    await operar(cid, { ...base, convoy: { oro: -s.oro },
      hojas: dm ? Object.fromEntries(destinos.map(d => [d.sid, { oro: cada }])) : {},
      envios: dm ? [] : destinos.map(d => ({ paraUid: d.uid, paraSheetId: d.sid, paraNombre: d.nombre, deEtiqueta: "Reparto del convoy", objetos: [], oro: cada,
        origen: "reparto", autoAceptar: d.sid === s.deSheetId })),
      mov: { tipo: "repartir", texto, objetos: [], oro: s.oro, solicitudId: s.id, desde: { t: "convoy", aid }, aHojas: dm ? destinos.map(d => ({ ...d, objetos: [], oro: cada })) : [] } });
    aviso(cid, { tipo: "convoy", titulo: texto });
  }
}

// ---------- Trade (basic: one item, one price; shops come later) ----------
// venta: the player marks an item to sell → the DM answers with a price (or "no lo compran") → the player accepts
// (item out, gold in) or rejects. compra: the DM offers an item for a price → the player accepts (pays, receives) or rejects.
// estado: pendiente (sale waiting for a price) → ofertado → aceptado | rechazado | cancelado.

// Suggested price in whole PO (SRD price × quantity; selling fetches half, as the SRD says). null if unknown.
export function precioSugerido(srd, objeto, cantidad = 1, venta = false) {
  const base = srd.objetos[objeto.id]?.precio;
  if (base == null) return null;
  return Math.max(1, Math.round(base * cantidad * (venta ? 0.5 : 1)));
}
export function textoSugerido(srd, objeto, venta = false) {
  const d = srd.objetos[objeto.id];
  if (!d?.costo) return "Sin precio sugerido: no es un objeto del SRD.";
  return `Precio sugerido: ${d.costo}${d.lote ? "" : " cada uno"}${venta ? ". Al venderlo se paga la mitad (regla del SRD)." : "."} El DM decide.`;
}

export async function pedirVenta(cid, hoja, objeto, nota = "") {
  const r = doc(ref.tratos(cid));
  await setDoc(r, { ...limpiar({ sentido: "venta", uid: yo(), sheetId: hoja.sid, nombrePj: hoja.nombre, objeto, precio: null, nota, estado: "pendiente" }), creado: serverTimestamp() });
  aviso(cid, { tipo: "comercio", titulo: `${hoja.nombre} quiere vender ${textoObjetos([objeto])}`, texto: nota, para: "dm" });
}

// DM: price a sale (precio) or decline it (precio = null).
export async function responderVenta(cid, t, precio) {
  await runTransaction(db, async (tx) => {
    const d = await tx.get(ref.trato(cid, t.id));
    if (d.data()?.estado !== "pendiente") throw new Error("Esta venta ya cambió.");
    tx.update(ref.trato(cid, t.id), precio == null
      ? { estado: "rechazado", resueltoPor: yo(), resuelto: serverTimestamp() }
      : { estado: "ofertado", precio, actualizado: serverTimestamp() });
  });
  aviso(cid, precio == null
    ? { tipo: "comercio", titulo: `No compran ${textoObjetos([t.objeto])}`, texto: "El DM dice que nadie lo compra por ahora.", para: [t.uid] }
    : { tipo: "comercio", titulo: `Te ofrecen ${precio} PO por ${textoObjetos([t.objeto])}`, texto: "Acéptalo o recházalo en Comercio (desde el Convoy).", para: [t.uid] });
}

// DM: offer an item to a character for a price.
// `tienda` {tid, itemId, cantidad}: the offer answers a shop request (D5); if it is turned down the stock comes back.
export async function ofrecerCompra(cid, hoja, objeto, precio, nota = "", tienda = null) {
  const r = doc(ref.tratos(cid));
  await setDoc(r, { ...limpiar({ sentido: "compra", uid: hoja.uid, sheetId: hoja.sid, nombrePj: hoja.nombre, objeto, precio, nota, estado: "ofertado", ...(tienda ? { tienda } : {}) }), creado: serverTimestamp() });
  aviso(cid, { tipo: "comercio", titulo: `Te ofrecen ${textoObjetos([objeto])} por ${precio} PO`, texto: nota || "Acéptalo o recházalo en Comercio (desde el Convoy).", para: [hoja.uid] });
}

// The player accepts: item and gold change hands in one transaction (sheet history + convoy history entry).
export async function aceptarTrato(cid, t) {
  const venta = t.sentido === "venta";
  const texto = venta ? `${t.nombrePj} vendió ${textoObjetos([t.objeto])} por ${t.precio} PO` : `${t.nombrePj} compró ${textoObjetos([t.objeto])} por ${t.precio} PO`;
  await operar(cid, {
    hojas: { [t.sheetId]: venta ? { objetos: neg([t.objeto]), oro: t.precio } : { objetos: [t.objeto], oro: -t.precio } },
    actualizar: [{ ref: ref.trato(cid, t.id), campos: { estado: "aceptado", resueltoPor: yo(), resuelto: serverTimestamp() },
      si: d => d?.estado === "ofertado" && d?.precio === t.precio, error: "La oferta cambió. Actualiza e inténtalo de nuevo." }],
    mov: { tipo: venta ? "venta" : "compra", texto, objetos: [t.objeto], oro: t.precio }
  });
  aviso(cid, { tipo: "comercio", titulo: texto, para: "dm" });
}

// The player rejects an offer, cancels their own sale, or the DM withdraws an offer.
export async function cerrarTrato(cid, t, estadoNuevo) {
  await runTransaction(db, async (tx) => {
    const d = await tx.get(ref.trato(cid, t.id));
    if (!["pendiente", "ofertado"].includes(d.data()?.estado)) throw new Error("Este trato ya se cerró.");
    tx.update(ref.trato(cid, t.id), { estado: estadoNuevo, resueltoPor: yo(), resuelto: serverTimestamp() });
  });
  if (estadoNuevo === "rechazado") aviso(cid, { tipo: "comercio", titulo: `${t.nombrePj} rechazó ${t.precio} PO por ${textoObjetos([t.objeto])}`, para: "dm" });
}

// DM: provisions eaten in a rest, taken from open storages and from the party's inventories in one transaction.
// almacenes: { aid: [{id, nombre, cantidad}] }, hojas: { sid: [{id, nombre, cantidad}] }.
export async function consumirProvisiones(cid, { almacenes = {}, hojas = {} }, texto) {
  const negar = (l) => l.map(o => ({ ...o, cantidad: -o.cantidad }));
  await operar(cid, {
    rol: "dm",
    almacenes: Object.fromEntries(Object.entries(almacenes).filter(([, l]) => l.length).map(([a, l]) => [a, { objetos: negar(l) }])),
    hojas: Object.fromEntries(Object.entries(hojas).filter(([, l]) => l.length).map(([sid, l]) => [sid, { objetos: negar(l) }])),
    mov: { tipo: "consumir", texto, objetos: [...Object.values(almacenes).flat(), ...Object.values(hojas).flat()] }
  });
}
