// Small UI helpers: HTML escaping, toasts, loading states, dates.

export function esc(texto) {
  return String(texto ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

// `accion` ({ texto, alHacer }) adds a button (e.g. "Deshacer") and keeps the notice a little longer.
export function toast(mensaje, tipo = "ok", accion = null) {
  const zona = document.getElementById("avisos");
  const el = document.createElement("div");
  el.className = `aviso aviso-${tipo}`;
  el.textContent = mensaje;
  if (accion) {
    const b = document.createElement("button");
    b.className = "btn btn-chico aviso-accion";
    b.textContent = accion.texto;
    b.onclick = () => { el.remove(); accion.alHacer(); };
    el.appendChild(b);
  }
  zona.appendChild(el);
  while (zona.children.length > 2) zona.firstElementChild.remove(); // keep at most two on screen
  const dura = accion ? 7000 : 3200;
  setTimeout(() => el.classList.add("salir"), dura);
  setTimeout(() => el.remove(), dura + 500);
}

// Runs an async action while disabling the button, and reports errors in Spanish.
export async function conCarga(boton, accion) {
  const texto = boton.textContent;
  boton.disabled = true;
  boton.textContent = "Un momento…";
  try {
    return await accion();
  } catch (e) {
    console.error(e);
    toast(mensajeError(e), "error");
  } finally {
    boton.disabled = false;
    boton.textContent = texto;
  }
}

export function mensajeError(e) {
  const codigos = {
    "permission-denied": "No tienes permiso para hacer eso.",
    "unavailable": "Sin conexión. Revisa tu internet e inténtalo de nuevo.",
    "not-found": "No se encontró lo que buscabas."
  };
  return codigos[e?.code] || e?.message || "Algo salió mal.";
}

export function cargando(vista, texto = "Cargando…") {
  vista.innerHTML = `<div class="cargando"><svg class="giro" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 4.5 L29.11 32.5 L5.26 15.2 L34.74 15.2 L10.89 32.5 Z"/></svg> ${esc(texto)}</div>`;
}

export function fecha(ts) {
  const d = ts?.toDate ? ts.toDate() : null;
  return d ? d.toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" }) : "";
}

export function ms(ts) {
  return ts?.toMillis ? ts.toMillis() : Date.now();
}
