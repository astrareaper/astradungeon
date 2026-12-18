// In-memory stand-in for Firestore (tests only). Security rules are NOT enforced here,
// except the campaign-sheet history rule (see updateDoc) and the convoy movement rule (see setDoc).
const datos = (window.__db = window.__db || new Map());
let n = 0;
const nuevoId = () => "id" + (++n) + Math.random().toString(36).slice(2, 6);
const TS = () => { const d = new Date(); return { toMillis: () => d.getTime(), toDate: () => d }; };
const S = (tipo, v) => ({ __s: tipo, v });
export const getFirestore = () => ({});
export const serverTimestamp = () => S("ts");
export const arrayUnion = (...v) => S("union", v);
export const arrayRemove = (...v) => S("remove", v);
export const deleteField = () => S("del");
export function collection(_db, ...seg) { return { tipo: "col", path: seg.join("/") }; }
export function doc(a, ...seg) {
  if (a && a.tipo === "col" && !seg.length) { const id = nuevoId(); return { tipo: "doc", path: `${a.path}/${id}`, id }; }
  const path = seg.join("/"); return { tipo: "doc", path, id: seg[seg.length - 1] };
}
const clon = (x) => structuredClone(x);
// Copy returned to the app, like real Firestore (keeps timestamp objects as they are).
const copia = (v) => Array.isArray(v) ? v.map(copia) : (v && typeof v === "object" && !v.toMillis) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copia(x)])) : v;
function resolver(v) {
  if (v && v.__s === "ts") return TS();
  if (Array.isArray(v)) return v.map(resolver);
  if (v && typeof v === "object" && !v.toMillis) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, resolver(x)]));
  return v;
}
function aplicar(obj, campos) {
  for (const [k, v] of Object.entries(campos)) {
    const partes = k.split("."); let o = obj;
    for (const p of partes.slice(0, -1)) o = (o[p] ??= {});
    const ult = partes[partes.length - 1];
    if (v && v.__s === "del") delete o[ult];
    else if (v && v.__s === "union") o[ult] = [...new Set([...(o[ult] || []), ...v.v])];
    else if (v && v.__s === "remove") o[ult] = (o[ult] || []).filter(x => !v.v.includes(x));
    else o[ult] = resolver(v);
  }
}
const canon = (v) => JSON.stringify(v, (k, x) => x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(c => [c, x[c]])) : x);
const snap = (ref) => ({ id: ref.id, exists: () => datos.has(ref.path), data: () => datos.has(ref.path) ? copia(datos.get(ref.path)) : undefined });
export async function getDoc(ref) { return snap(ref); }
export async function setDoc(ref, d) {
  // Same check as the convoy rule: a changed "contenido" needs a movement by the same person whose
  // "antes"/"despues" match exactly what is stored and what is being stored.
  revisarConvoy(ref.path, d);
  datos.set(ref.path, resolver(clon(d)));
}
// Same check as the convoy rule, for any storage (campaigns/x/convoy/{id}): a changed "contenido" needs a movement by
// the same person whose "antes"/"despues" match exactly what is stored and what is being stored.
function revisarConvoy(path, d) {
  if (!/^campaigns\/[^/]+\/convoy\/[^/]+$/.test(path) || !("contenido" in d)) return;
  const antes = datos.get(path)?.contenido || { oro: 0, objetos: [] };
  if (canon(antes) === canon(d.contenido)) return;
  const m = datos.get(`${path}/movimientos/${d.ultimoMovimiento}`);
  if (!m || canon(m.antes) !== canon(antes) || canon(m.despues) !== canon(d.contenido))
    throw Object.assign(new Error("Missing or insufficient permissions."), { code: "permission-denied" });
}
export async function updateDoc(ref, d) {
  if (!datos.has(ref.path)) throw Object.assign(new Error("no existe " + ref.path), { code: "not-found" });
  const o = datos.get(ref.path);
  // Same check as conHistorial() in firestore.rules: a changed campaign sheet needs a history entry
  // whose "antes" is exactly what is stored and whose "despues" is exactly what is being stored.
  if (/^campaigns\/[^/]+\/sheets\/[^/]+$/.test(ref.path) && "sheet" in d && canon(d.sheet) !== canon(o.sheet)) {
    const h = datos.get(`${ref.path}/history/${d.lastChangeId}`);
    if (!h || canon(h.antes) !== canon(o.sheet) || canon(h.despues) !== canon(d.sheet)) {
      if (h) datos.delete(`${ref.path}/history/${d.lastChangeId}`);
      throw Object.assign(new Error("Missing or insufficient permissions."), { code: "permission-denied" });
    }
  }
  revisarConvoy(ref.path, d);
  aplicar(o, d);
}
export const where = (campo, op, valor) => ({ campo, op, valor });
export const query = (col, ...filtros) => ({ ...col, filtros });
export async function getDocs(q) {
  const pref = q.path + "/";
  const docs = [];
  for (const [path, d] of datos) {
    if (!path.startsWith(pref) || path.slice(pref.length).includes("/")) continue;
    const ok = (q.filtros || []).every(f => f.op === "==" ? d[f.campo] === f.valor : f.op === "array-contains" ? (d[f.campo] || []).includes(f.valor) : f.op === "in" ? (f.valor || []).includes(d[f.campo]) : true);
    if (ok) docs.push({ id: path.slice(pref.length), ref: { path, id: path.slice(pref.length) }, data: () => copia(d) });
  }
  return { docs };
}
export function writeBatch() {
  const ops = [];
  return { set: (r, d) => ops.push(() => setDoc(r, d)), update: (r, d) => ops.push(() => updateDoc(r, d)), delete: (r) => ops.push(async () => datos.delete(r.path)),
    commit: async () => { for (const op of ops) await op(); } };
}
export async function runTransaction(_db, fn) {
  const ops = [];
  const tx = { get: (r) => snap(r), set: (r, d) => { ops.push(() => setDoc(r, d)); return tx; }, update: (r, d) => { ops.push(() => updateDoc(r, d)); return tx; } };
  const res = await fn(tx);
  for (const op of ops) await op();
  return res;
}
// Live listener stand-in: checks for changes every 200 ms and answers like the real onSnapshot.
export function onSnapshot(ref, alCambiar) {
  let ultima;
  const mirar = async () => {
    const r = ref.tipo === "doc" ? snap(ref) : await getDocs(ref);
    const firma = JSON.stringify(ref.tipo === "doc" ? r.data() : r.docs.map(d => [d.id, d.data()]));
    if (firma === ultima) return;
    ultima = firma;
    alCambiar(Object.assign(r, { metadata: { hasPendingWrites: false } }));
  };
  mirar();
  const t = setInterval(mirar, 200);
  return () => clearInterval(t);
}
