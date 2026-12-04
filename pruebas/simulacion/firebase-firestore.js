// In-memory stand-in for Firestore (tests only). Security rules are NOT enforced here.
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
const snap = (ref) => ({ id: ref.id, exists: () => datos.has(ref.path), data: () => datos.has(ref.path) ? datos.get(ref.path) : undefined });
export async function getDoc(ref) { return snap(ref); }
export async function setDoc(ref, d) { datos.set(ref.path, resolver(clon(d))); }
export async function updateDoc(ref, d) { if (!datos.has(ref.path)) throw Object.assign(new Error("no existe " + ref.path), { code: "not-found" }); const o = datos.get(ref.path); aplicar(o, d); }
export const where = (campo, op, valor) => ({ campo, op, valor });
export const query = (col, ...filtros) => ({ ...col, filtros });
export async function getDocs(q) {
  const pref = q.path + "/";
  const docs = [];
  for (const [path, d] of datos) {
    if (!path.startsWith(pref) || path.slice(pref.length).includes("/")) continue;
    const ok = (q.filtros || []).every(f => f.op === "==" ? d[f.campo] === f.valor : f.op === "array-contains" ? (d[f.campo] || []).includes(f.valor) : true);
    if (ok) docs.push({ id: path.slice(pref.length), data: () => d });
  }
  return { docs };
}
export function writeBatch() {
  const ops = [];
  return { set: (r, d) => ops.push(() => setDoc(r, d)), update: (r, d) => ops.push(() => updateDoc(r, d)), delete: (r) => ops.push(async () => datos.delete(r.path)),
    commit: async () => { for (const op of ops) await op(); } };
}
