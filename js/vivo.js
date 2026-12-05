// Live updates: listens to Firestore documents and lists while a screen is open, so changes made by
// someone else (the DM, a player, another tab) show up without reloading.
// Every listener is stopped when the route changes (app.js calls soltarEscuchas before each render).
import { onSnapshot } from "./firebase.js?v=202612051730";
import { estado } from "./estado.js?v=202612051730";

let escuchas = [];

export function soltarEscuchas() {
  for (const parar of escuchas) parar();
  escuchas = [];
  quitarAviso();
}

// Comparable text for data, ignoring key order and timestamps (they change on every save).
export function firmaDe(v) {
  return JSON.stringify(v, (k, x) => {
    if (x && typeof x === "object" && typeof x.toMillis === "function") return undefined;
    if (x && typeof x === "object" && !Array.isArray(x)) return Object.fromEntries(Object.keys(x).sort().map(c => [c, x[c]]));
    return x;
  });
}

const datosDe = (snap) => snap.docs
  ? snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => a.id.localeCompare(b.id))
  : (snap.exists() ? { id: snap.id, ...snap.data() } : null);

// Calls `alCambiar(datos)` whenever the document or query changes, skipping the first answer
// (the screen already loaded it) and this device's own unsaved echoes.
// `elegir(datos)` picks the part that matters, so unrelated changes don't trigger anything.
export function escuchar(ref, alCambiar, elegir = (x) => x) {
  let ultima = null;
  const parar = onSnapshot(ref, (snap) => {
    if (snap.metadata?.hasPendingWrites) return;
    const datos = datosDe(snap);
    const firma = firmaDe(elegir(datos));
    if (ultima === null) { ultima = firma; return; }
    if (firma === ultima) return;
    ultima = firma;
    alCambiar(datos);
  }, (e) => console.warn("Actualización en vivo detenida", e));
  escuchas.push(parar);
  return parar;
}

// True while the person is typing in a form on this screen, so a refresh would lose what they wrote.
function editando(vista) {
  const activo = document.activeElement;
  if (activo && vista.contains(activo) && activo.matches("input, textarea, select")) return true;
  return [...vista.querySelectorAll("input:not([type=checkbox]):not([type=radio]), textarea")]
    .some(c => c.value !== c.defaultValue);
}

let temporizador = null;
// Redraws the current screen with the new data, keeping the scroll position. If the person is in
// the middle of a form, shows a floating "update" button instead of wiping what they typed.
export function refrescarVista(vista, mensaje = "Hay cambios nuevos") {
  clearTimeout(temporizador);
  temporizador = setTimeout(async () => {
    if (editando(vista)) return mostrarAviso(vista, mensaje);
    const y = window.scrollY;
    await estado.render();
    window.scrollTo(0, y);
  }, 300);
}

function mostrarAviso(vista, mensaje) {
  if (document.getElementById("aviso-vivo")) return;
  const b = document.createElement("button");
  b.id = "aviso-vivo";
  b.className = "aviso-vivo";
  b.innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 4.5 L29.11 32.5 L5.26 15.2 L34.74 15.2 L10.89 32.5 Z"/></svg> ${mensaje} · Actualizar`;
  b.onclick = async () => {
    quitarAviso();
    const y = window.scrollY;
    await estado.render();
    window.scrollTo(0, y);
  };
  document.body.appendChild(b);
}

function quitarAviso() {
  document.getElementById("aviso-vivo")?.remove();
}
