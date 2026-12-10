// Campaign notices (shown in the one bell of the top bar, A4): campaigns/{cid}/avisos/{id}.
// { tipo, titulo, texto, para: ["todos"] | [uid…] | ["dm"], nivel: "para_ti" | "campana", deUid, deNombre, enlace, creado, leidoPor: [uid…] }
// Anyone in the campaign can read them; each person only marks their own as read.
import { db, doc, collection, getDocs, setDoc, updateDoc, serverTimestamp, arrayUnion } from "./firebase.js?v=202612100132";
import { estado, nombreEnPerfil } from "./estado.js?v=202612100132";
import { ms } from "./ui.js?v=202612100132";
import { nivelDePara } from "./clasificarAvisos.js?v=202612100132";

const yo = () => estado.user.uid;

// Sends a notice. `para`: "todos", "dm" or a list of player uids.
// `enlace` "convoy" opens each person's own Convoy tab; `solicitudId` adds a quick "Aprobar" button.
// `sesionId` (phase B) adds the attendance buttons while the session is programmed and unanswered.
export async function enviarAviso(cid, { tipo = "general", titulo, texto = "", para = "todos", enlace = "", solicitudId = "", sesionId = "" }) {
  const ref = doc(collection(db, "campaigns", cid, "avisos"));
  await setDoc(ref, {
    tipo, titulo, texto, enlace, ...(solicitudId ? { solicitudId } : {}), ...(sesionId ? { sesionId } : {}),
    para: Array.isArray(para) ? para : [para], nivel: nivelDePara(para),
    deUid: yo(), deNombre: nombreEnPerfil(),
    creado: serverTimestamp(), leidoPor: [yo()]
  });
  return ref.id;
}

// Notices meant for me in this campaign, newest first. `soyDm` decides whether "dm" notices count.
export async function misAvisos(cid, soyDm) {
  const snap = await getDocs(collection(db, "campaigns", cid, "avisos"));
  return snap.docs.map(d => ({ id: d.id, ...d.data() }))
    .filter(a => paraMi(a, soyDm))
    .sort((a, b) => ms(b.creado) - ms(a.creado));
}

export function paraMi(a, soyDm) {
  const para = a.para || ["todos"];
  return para.includes("todos") || para.includes(yo()) || (soyDm && para.includes("dm"));
}

export const sinLeer = (avisos) => avisos.filter(a => !(a.leidoPor || []).includes(yo()));

export async function marcarLeidos(cid, avisos) {
  await Promise.all(sinLeer(avisos).map(a => updateDoc(doc(db, "campaigns", cid, "avisos", a.id), { leidoPor: arrayUnion(yo()) })));
}
