// Class-recommendation survey for new players. Each answer adds points to tags;
// each class has weighted tags in datos/srd/clases.json ("etiquetas").

export const PREGUNTAS = [
  { id: "pelea", texto: "En una pelea, ¿dónde te ves?", respuestas: [
    { texto: "Al frente, recibiendo y dando golpes", tags: { cuerpo_a_cuerpo: 3, resistente: 2 } },
    { texto: "De lejos, con arco o con magia", tags: { distancia: 3, dano_magico: 2, magia: 1 } },
    { texto: "Moviéndome rápido entre los enemigos", tags: { agil: 3, sigilo: 1, disciplina: 1 } },
    { texto: "Atrás, ayudando y curando", tags: { apoyo: 3, sanacion: 3 } } ] },
  { id: "poder", texto: "¿De dónde viene tu poder?", respuestas: [
    { texto: "De mi fuerza y mi entrenamiento", tags: { simple: 2, cuerpo_a_cuerpo: 1, tactico: 1, disciplina: 1 } },
    { texto: "De un dios o de mi fe", tags: { fe: 4 } },
    { texto: "De la naturaleza", tags: { naturaleza: 4, animales: 1 } },
    { texto: "De la magia", tags: { magia: 4 } } ] },
  { id: "magia", texto: "Si usas magia, ¿cómo la conseguiste?", respuestas: [
    { texto: "La estudié en libros", tags: { estudio: 4, magia: 1 } },
    { texto: "Nací con ella", tags: { dano_magico: 2, carisma: 2, magia: 1 } },
    { texto: "Hice un pacto con un ser misterioso", tags: { misterio: 4 } },
    { texto: "No quiero usar magia", tags: { simple: 2, cuerpo_a_cuerpo: 1, furia: 1, agil: 1, magia: -3, dano_magico: -2 } } ] },
  { id: "fuera", texto: "Fuera del combate prefieres…", respuestas: [
    { texto: "Hablar y convencer a la gente", tags: { social: 3, carisma: 2, liderazgo: 1 } },
    { texto: "Explorar y rastrear", tags: { exploracion: 3, naturaleza: 2 } },
    { texto: "Investigar misterios", tags: { estudio: 2, astuto: 2, control: 1 } },
    { texto: "Colarte donde no debes", tags: { sigilo: 3, astuto: 2 } } ] },
  { id: "complejidad", texto: "¿Cuánto quieres pensar en tu turno?", respuestas: [
    { texto: "Poco: acciones claras y directas", tags: { simple: 4, complejo: -3 } },
    { texto: "Algo: algunas opciones útiles", tags: { versatil: 2, tactico: 2 } },
    { texto: "Mucho: me gusta combinar cosas", tags: { complejo: 4, control: 2, simple: -2 } } ] },
  { id: "problemas", texto: "Cuando el grupo está en problemas, tú…", respuestas: [
    { texto: "Te lanzas sin pensar", tags: { furia: 4, cuerpo_a_cuerpo: 1 } },
    { texto: "Tienes un plan", tags: { tactico: 3, control: 2 } },
    { texto: "Curas y proteges a todos", tags: { sanacion: 3, apoyo: 2, fe: 1 } },
    { texto: "Desapareces y atacas por la espalda", tags: { sigilo: 3, astuto: 2 } } ] },
  { id: "animales", texto: "¿Te gustaría tener animales como compañeros?", respuestas: [
    { texto: "Sí, me encantaría", tags: { animales: 4, naturaleza: 2 } },
    { texto: "Me da igual", tags: {} } ] },
  { id: "describe", texto: "¿Cuál te describe mejor?", respuestas: [
    { texto: "Protector leal", tags: { resistente: 2, fe: 2, liderazgo: 2 } },
    { texto: "Artista carismático", tags: { creativo: 4, social: 2 } },
    { texto: "Solitario de los bosques", tags: { naturaleza: 2, exploracion: 3 } },
    { texto: "Estudioso curioso", tags: { estudio: 3, magia: 1 } },
    { texto: "Pícaro encantador", tags: { astuto: 3, sigilo: 1, carisma: 1 } },
    { texto: "Guerrero disciplinado", tags: { disciplina: 3, cuerpo_a_cuerpo: 1, tactico: 1 } } ] }
];

const RAZONES = {
  cuerpo_a_cuerpo: "te gusta el combate cuerpo a cuerpo", distancia: "prefieres atacar desde lejos",
  resistente: "quieres aguantar los golpes", simple: "buscas un estilo directo y fácil de jugar",
  furia: "te lanzas sin pensarlo dos veces", naturaleza: "te atrae la naturaleza", animales: "quieres compañeros animales",
  liderazgo: "te gusta inspirar a los demás", social: "disfrutas hablar y convencer", magia: "quieres usar magia",
  apoyo: "te gusta ayudar al grupo", creativo: "tienes alma de artista", versatil: "te gusta tener opciones",
  sanacion: "quieres curar a tus amigos", fe: "tu poder viene de la fe", complejo: "te gusta combinar estrategias",
  tactico: "te gusta tener un plan", agil: "quieres moverte rápido", disciplina: "valoras la disciplina",
  sigilo: "te gusta pasar desapercibido", astuto: "eres astuto", dano_magico: "quieres lanzar magia poderosa",
  carisma: "tu personalidad es tu fuerza", misterio: "te atraen los pactos y los misterios", estudio: "te encanta estudiar",
  control: "te gusta controlar la batalla", exploracion: "te encanta explorar"
};

export function puntuar(clases, respuestas) {
  const tags = {};
  PREGUNTAS.forEach((p, i) => {
    const r = p.respuestas[respuestas[i]];
    if (!r) return;
    for (const [t, v] of Object.entries(r.tags)) tags[t] = (tags[t] || 0) + v;
  });
  return clases.map(c => {
    let puntos = 0;
    const aportes = [];
    for (const [t, peso] of Object.entries(c.etiquetas || {})) {
      const v = (tags[t] || 0) * peso;
      puntos += v;
      if (v > 0) aportes.push([t, v]);
    }
    // small nudge towards easier classes for players who asked for simplicity
    if ((tags.simple || 0) > 2) puntos -= (c.dificultad - 1) * 2;
    aportes.sort((a, b) => b[1] - a[1]);
    const razones = aportes.slice(0, 2).map(([t]) => RAZONES[t]).filter(Boolean);
    return { clase: c, puntos, razones };
  }).sort((a, b) => b.puntos - a.puntos);
}

// Background suggestion for a class: the one whose abilities best match the class priorities.
export function trasfondoSugerido(clase, trasfondos) {
  const peso = (t) => t.caracteristicas.reduce((s, c) => s + clase.matriz[c], 0)
    + (clase.conjuros && t.dote.id === "iniciado_en_la_magia" ? 2 : 0);
  return [...trasfondos].sort((a, b) => peso(b) - peso(a))[0];
}

// Species suggestion: a simple flavor match per class.
const ESPECIE_CLASE = {
  barbaro: "goliat", bardo: "mediano", clerigo: "enano", druida: "elfo", guerrero: "humano", monje: "humano",
  paladin: "draconido", explorador: "elfo", picaro: "mediano", hechicero: "draconido", brujo: "tiflin", mago: "gnomo"
};
export const especieSugerida = (claseId) => ESPECIE_CLASE[claseId] || "humano";
