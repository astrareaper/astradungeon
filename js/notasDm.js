// DM-only notes about custom objects (campaigns/{cid}/dm/objetos, readable and writable only by the DM):
// { objetos: { <objectId>: { nombre, nota, clave, oculto, creado } } }. A key object that "doesn't show" keeps its
// mark only here, so players can't find it in their sheets.
import { db, doc, getDoc, setDoc } from "./firebase.js?v=202612092040";
import { limpiar } from "./personajes.js?v=202612092040";

const ref = (cid) => doc(db, "campaigns", cid, "dm", "objetos");

export async function leerNotasObjetos(cid) {
  const s = await getDoc(ref(cid));
  return s.exists() ? (s.data().objetos || {}) : {};
}
// lista: [{ id, nombre, privado: { nota, clave, oculto } }]; cambios: { id: {...} | null } (null deletes)
export async function guardarNotasObjetos(cid, lista = [], cambios = {}) {
  const todas = await leerNotasObjetos(cid);
  for (const x of lista) if (x.privado) todas[x.id] = { nombre: x.nombre, ...x.privado, creado: Date.now() };
  for (const [id, v] of Object.entries(cambios)) { if (v === null) delete todas[id]; else todas[id] = { ...todas[id], ...v }; }
  await setDoc(ref(cid), { objetos: limpiar(todas) });
}
