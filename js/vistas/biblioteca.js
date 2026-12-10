// Biblioteca (block A3): a profile section for the player and the DM. Today it holds the SRD (spells, objects, bestiary)
// to browse; "Mis bibliotecas" (create, import, use, share) is phase D and shows as "pronto".
import { esc, cargando, mensajeError } from "../ui.js?v=202612100150";
import { cargarSrd } from "../srd.js?v=202612100150";
import { fichaObjeto, GRUPOS, grupoDe } from "../objetos.js?v=202612100150";
import { htmlFichaObjeto, activarFichas } from "./objetos.js?v=202612100150";
import { tarjetaConjuro } from "./conjuros.js?v=202612100150";
import { escuelasDe } from "./hoja.js?v=202612100150";
import { htmlFiltros, atributosFiltro, activarFiltros } from "./filtros.js?v=202612100150";
import { claseEscuela } from "../colores.js?v=202612100150";
import { icono } from "./campana.js?v=202612100150";
import { htmlNav, htmlBarraSecciones, baseDe } from "./navegacion.js?v=202612100150";
import { vistaBestiario } from "./bestiario.js?v=202612100150";
import { htmlMisBibliotecas, activarMisBibliotecas, vistaLibreria, vistaElemento, vistaExplorar, vistaPublica, vistaKit, vistaDeCampanas } from "./misBibliotecas.js?v=202612100150";

const filtros = {}; // pills and search survive redraws

export async function vistaBiblioteca(vista, perfil, sub = "", ...resto) {
  if (sub === "bestiario") return vistaBestiario(vista, perfil);
  // Mis bibliotecas (phase D)
  if (sub === "b" && resto[0]) {
    if (resto[1] === "e" && resto[2]) return vistaElemento(vista, perfil, resto[0], resto[2]);
    if (resto[1] === "nuevo" && resto[2]) return vistaElemento(vista, perfil, resto[0], null, resto[2]);
    return vistaLibreria(vista, perfil, resto[0]);
  }
  if (sub === "p" && resto[0]) return vistaPublica(vista, perfil, resto[0]);
  if (sub === "explorar") return vistaExplorar(vista, perfil);
  if (sub === "kit") return vistaKit(vista, perfil);
  if (sub === "campanas") return vistaDeCampanas(vista, perfil);
  cargando(vista, "Abriendo la biblioteca…");
  let srd;
  try { srd = await cargarSrd(); } catch (e) { vista.innerHTML = `<p class="error">${esc(mensajeError(e))}</p>`; return; }
  const base = `${baseDe(perfil)}/biblioteca`;
  const nav = (titulo) => htmlNav({ atras: { href: base, texto: "Biblioteca" }, ruta: [{ texto: "Biblioteca", href: base }, { texto: titulo }] });

  if (sub === "hechizos") {
    const lista = [...srd.listaConjuros].sort((a, b) => a.nivel - b.nivel || a.nombre.localeCompare(b.nombre));
    const cuantos = (n) => lista.filter(c => c.nivel === n).length;
    const niveles = [...new Set(lista.map(c => c.nivel))];
    vista.innerHTML = `${nav("Hechizos")}<section class="lista-biblioteca">
      <h1 class="titulo-pagina">Hechizos <small>${lista.length} del SRD</small></h1>
      ${htmlFiltros("conj", [["", "Todos", lista.length], ...niveles.map(n => [`n${n}`, n === 0 ? "Trucos" : `Nv ${n}`, cuantos(n)])], { buscar: "Buscar por nombre, escuela o clase", escuelas: escuelasDe(lista) })}
      ${lista.map(c => `<div ${atributosFiltro("conj", [`n${c.nivel}`, claseEscuela(c.escuela)], `${c.nombre} ${c.en || ""} ${c.escuela} ${(c.clases || []).join(" ")}`)}>${tarjetaConjuro(srd, c.id)}</div>`).join("")}
    </section>`;
    activarFiltros(vista, filtros);
    return;
  }

  if (sub === "objetos") {
    const ids = Object.keys(srd.objetos).filter(id => !id.endsWith("__base"));
    const porGrupo = (g) => ids.filter(id => grupoDe(srd, id) === g).length;
    const grupos = GRUPOS.filter(([g]) => porGrupo(g));
    const nombre = (id) => srd.objetos[id].nombre || id;
    const orden = ids.sort((a, b) => nombre(a).localeCompare(nombre(b)));
    vista.innerHTML = `${nav("Objetos")}<section class="lista-biblioteca">
      <h1 class="titulo-pagina">Objetos <small>${ids.length} del SRD</small></h1>
      ${htmlFiltros("obj", [["", "Todos", ids.length], ...grupos.map(([g, t]) => [g, t, porGrupo(g)])], { buscar: "Buscar por nombre" })}
      ${orden.map(id => {
        const d = srd.objetos[id];
        return `<div ${atributosFiltro("obj", [grupoDe(srd, id)], `${d.nombre} ${d.en || ""} ${d.rareza || ""}`)}>${htmlFichaObjeto(fichaObjeto(srd, { id, cantidad: 1 }), { compacta: true })}</div>`;
      }).join("")}
    </section>`;
    activarFiltros(vista, filtros);
    activarFichas(vista);
    return;
  }

  const nObjetos = Object.keys(srd.objetos).filter(id => !id.endsWith("__base")).length;
  const nMagicos = (srd.equipo?.magicos || []).length;
  vista.innerHTML = `<div class="con-barra biblioteca">
    <h1 class="titulo-pagina">Biblioteca</h1>
    <p class="sub">Tuya, seas jugador o DM: el SRD 5.2.1 en español y tu homebrew.</p>
    <section class="tarjeta biblioteca-srd">
      <header class="encabezado"><h2 class="titulo-seccion">SRD 5.2.1</h2><span class="etiqueta">Siempre activa</span></header>
      <div class="mosaico-biblioteca">
        <a href="${base}/hechizos">${icono("hoja")}<strong class="numero-grande">${srd.listaConjuros.length}</strong><span>Hechizos</span></a>
        <a href="${base}/objetos">${icono("convoy")}<strong class="numero-grande">${nObjetos}</strong><span>Objetos · ${nMagicos} mágicos</span></a>
        <a href="${base}/bestiario">${icono("combate")}<strong class="numero-grande">330</strong><span>Bestiario</span></a>
      </div>
    </section>
    ${await htmlMisBibliotecas(perfil)}
  </div>${htmlBarraSecciones(perfil, "biblioteca")}`;
  activarMisBibliotecas(vista, perfil);
}
