// Small UI helpers: HTML escaping, toasts, loading states, dates.

export function esc(texto) {
  return String(texto ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function toast(mensaje, tipo = "ok") {
  const zona = document.getElementById("avisos");
  const el = document.createElement("div");
  el.className = `aviso aviso-${tipo}`;
  el.textContent = mensaje;
  zona.appendChild(el);
  setTimeout(() => el.classList.add("salir"), 3200);
  setTimeout(() => el.remove(), 3700);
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
  vista.innerHTML = `<div class="cargando"><span class="dado">🎲</span> ${esc(texto)}</div>`;
}

export function fecha(ts) {
  const d = ts?.toDate ? ts.toDate() : null;
  return d ? d.toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" }) : "";
}

export function ms(ts) {
  return ts?.toMillis ? ts.toMillis() : Date.now();
}
