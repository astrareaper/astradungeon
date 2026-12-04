// Shared app state: the signed-in Firebase user and their users/{uid} document.
export const estado = {
  user: null,      // Firebase Auth user
  usuario: null,   // data of users/{uid}, or null if first sign-in
  render: () => {} // set by app.js; re-draws the current route
};

export const PERFILES = {
  player: { nombre: "Jugador", ruta: "#/jugador" },
  dm: { nombre: "DM", ruta: "#/dm" }
};

export function perfilActivo() {
  return estado.usuario?.activeProfile || "player";
}

export function tienePerfil(perfil) {
  return !!estado.usuario?.profiles?.[perfil]?.active;
}

export function nombreEnPerfil(perfil = perfilActivo()) {
  return estado.usuario?.profiles?.[perfil]?.name || estado.usuario?.displayName || "Aventurero";
}
