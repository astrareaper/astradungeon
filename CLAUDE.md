# AstraDungeon: guide for working on this repo

Spanish-language D&D 2024 (SRD 5.2.1) character builder and campaign manager for the owner's own campaigns
(3–4 campaigns, up to 20 players). Live: https://astrareaper.github.io/astradungeon/

The owner writes in Spanish: **answer in Spanish**. Code comments, commit messages and docs are in English;
everything the user sees in the app is in Spanish. Identifiers are Spanish (`hoja`, `guardar`, `campana`…).

Product decisions, user flows, data model and visual identity live in the claude.ai project
"dungeons and dragons" (docs `plan-y-pendientes.md`, `flujo-de-usuarios.md`, `estructura-de-datos.md`,
`identidad-visual.md`, `contexto-para-nuevos-chats.md`). Read `plan-y-pendientes.md` before starting new work.

## Stack and hard limits
- Static site on GitHub Pages: plain HTML/CSS/ES modules, **no build step, no npm dependencies**, hash routing.
- Firebase free Spark plan: Google sign-in + Firestore only. **No Cloud Functions, no server code.**
  Firebase JS SDK 13.2.0 imported from the gstatic CDN, always through `js/firebase.js`.
- **`firestore.rules` is the only enforcement.** It is not deployed automatically: after any change, tell the owner to
  paste the whole file into Firebase console → Firestore Database → Reglas → Publicar.
- Copyright: the public site shows only SRD 5.2.1 text (CC-BY-4.0, attribution in the footer), homebrew and the
  DM's own words. Non-SRD book content goes in as mechanics + page reference only; never reword books in bulk.

## Files
- `index.html` shell (`#barra`, `#vista`, `#avisos`, footer with "hecho por astra" + SRD attribution). The top bar
  (`dibujarBarra` in `app.js`) has the logo (= home), the notification bell and a profile menu (switch profile, sign out).
- Notifications (A4): one bell in the top bar for everything. `js/notificaciones.js` keeps listeners on the avisos of every
  campaign of the active profile (outside `soltarEscuchas`; `iniciarCampana(perfil, forzar)` / `pararCampana`) and paints
  the badge: yellow count = "Para ti" (+ unseen `datos/novedades.json` news), blue dot = unread campaign log.
  `js/clasificarAvisos.js` (pure): `nivelAviso` ("para_ti" when sent to a uid or "dm", "campana" when sent to "todos";
  stored as `nivel` by `enviarAviso`), `recientes` (90 days), `cuentas`, `novedadesSinVer`. Screen
  `#/{dm|jugador}/notificaciones[/{cid}]` (`js/vistas/notificaciones.js`): Para ti cards (with Aprobar / Abrir) and
  the campaign rows, filter pills, marks read on open (actionable ones stay), DM "Escribir al grupo" when filtered to a
  campaign. There is no Avisos tab any more: old `/avisos` routes redirect to the filtered screen.
- `css/estilos.css` all styles, Astra palette as CSS variables (no inline styles).
- `js/app.js` router (`#/jugador`, `#/jugador/crear`, `#/jugador/p/{id}`, `#/jugador/c/{cid}/h/{sid}[/grupo|/convoy|/comercio|/combate|/avisos]`,
  `#/dm`, `#/dm/bestiario`, `#/dm/c/{id}[/jugadores|/convoy|/comercio|/combate[/{eid}]|/avisos|/campana]`, `#/dm/c/{cid}/h/{sid}`, `#/unirse/{code}`); calls `soltarEscuchas()`
  before each render. A second `#` is an in-page anchor (`#/dm/c/x/h/y#quien`), not part of the route.
- Homes and sections (A3): each profile's home (`#/dm`, `#/jugador`) is `vistaInicioPerfil` in `js/vistas/inicioPerfil.js`
  ("Continuar donde lo dejaste" from `recordarVisita`/`ultimaVisita`, three doors with context, "Pendiente" list: yellow dot
  = for you, blue = campaign). Section pages: `#/{dm|jugador}/personajes` and `/campanas` (`vistaInicioDM(vista, seccion)` /
  `vistaInicioJugador(vista, seccion)`, the old homes split in two) and `/biblioteca[/hechizos|/objetos|/bestiario]`
  (`js/vistas/biblioteca.js`, both profiles, with Mis bibliotecas — phase D below; old `#/dm/bestiario` still works).
  The bottom bar there is `htmlBarraSecciones(perfil, activa)` (Inicio · Personajes · Campañas · Biblioteca).
- Crónica (A5): `js/vistas/cronica.js` `htmlCronica(c, {soyDm})` / `activarCronica` — the campaign's front page: "La última vez…"
  (campaign doc `ultimaVez {texto, sesion, editado}`, DM publishes with `guardarUltimaVez` + optional blue notice) and
  "La mesa" (`mesa {horario, lugar, minimo, notas}`, `guardarMesa`); (No story modules: Historia was dropped for good — it's an assistant, not an adventure.)
  Players' "Mis campañas" rows link to `#/jugador/c/{cid}/ir/cronica`.
  Sessions (phase B): the Crónica has segments Portada · Sesiones (`htmlSegmentos`; Memorial · Historia still "pronto").
  `campaigns/{cid}/sesiones/{id}` `{numero, fecha "YYYY-MM-DDTHH:MM" local, lugar, nota, estado programada|jugada|cancelada,
  asistencia {uid: {r si|no|cubranme, nombre, en, cubrir?, previa?, limpio?}}, resumen?, motivo?}` (datos.js `sesionesDe`,
  `crearSesion`, `editarSesion`, `borrarSesion`, `responderAsistencia`; rules: DM writes, a member only their own
  `asistencia` key). Pure logic in `js/sesiones.js` (`proxima`, `siguienteNumero`, `conteo`, `minimo` vs `mesa.minimo` →
  llega/puede/no_llega, `coberturasPendientes`, `fechaSesion`, `cuando`). Portada "Próxima sesión": DM programs (yellow
  notice to every player with `sesionId`), edits, closes as played (summary → `ultimaVez` + blue notice) or cancels
  (suggested when the minimum can't be reached); players answer Asisto / No asisto / Que me cubran there or straight from
  the bell (`responderSesion`; answers other than a first "sí" notify the DM). "Que me cubran" sets `disponibilidad:
  "cubranme"` on the player's own sheets (DM picks who covers via `#quien` links on the card); `limpiarCoberturas` puts the
  previous value back from the player's app once the session is closed.
  Memorial (phase C): third Crónica segment (`js/vistas/memorial.js`). `campaigns/{cid}/momentos/{id}`
  `{titulo, texto, tipo (hazana|caido|hallazgo|traicion|nivel|encuentro|otro), sesion, personajes [sheetId], nombres, secreto,
  destacado, creado, autorUid}`; DM writes, players read only `secreto == false` (`momentosDe(cid, soyDm)` queries with that
  filter for players, as the rules require). Pure logic in `js/momentos.js` (`TIPOS_MOMENTO`, `ordenarMomentos`, `visibles`,
  `destacado`, `porTipo`, `momentoDeNivel`, `caidosPorMarcar`). DM: "+ Nuevo momento" (kind, session from `sesionActual`,
  characters, secret, put on the Portada — one at a time), Revelar (then the blue notice), Borrar; the Portada shows the
  highlighted (or newest public) moment. A public "Caído" moment sets `caido {momentoId, en}` on the sheet doc
  (`marcarCaido`): "Caído" tag + dimmed party card, left out of the party level-up and party rests, unchecked in convoy
  splits (`personaje(h).caido`), "Volver a la vida" on the DM's card.
  "Subir de nivel al grupo" has "Guardarlo en el Memorial" (on by default) → a "nivel" moment.
- Biblioteca / homebrew (phase D). Pure: `js/homebrew.js` (`TIPOS_ELEMENTO` objeto|monstruo|pnj|tienda|especie|trasfondo|dote|subclase,
  `objetoDeElemento` → catalog object with stable id `propio_lib_<eid>` (`eidDeObjeto`), `publicoDe` (what players may see: a monster
  only name/size/type/description, never numbers or `notaDm`), `copiaElemento`, `diferencias`, `desactualizada`, `visDe`,
  `aplicarElementoAHoja` (species/background become the sheet's own `especiePropia`/`trasfondoPropio` + a trait; feats/subclasses →
  `rasgosPropios`)), `js/monstruosPropios.js` (`construirMonstruo` → monstruos.json shape; action mini-syntax "Mordisco: +5, 2d6+3
  perforante, alcance 5" / "salvación de DES CD 13, 6d6 fuego"), `js/kit.js` (CSV templates `COLUMNAS`/`EJEMPLOS`, `parsearCsv`
  (comma or semicolon), `leerArchivo` (CSV objects/monsters or JSON `astradungeon-biblioteca`; bad rows reported and left out),
  `exportarJson`/`exportarCsv`, effects mini-syntax "ca+1; resistencia fuego; car_fija fue 19"). Firestore ops: `js/bibliotecas.js`
  (`bibliotecas/{bid}` {autorUid, perfil, principal, visibilidad privada|enlace|publica, declaracion, version, cuentas, origen?, oculta},
  `/elementos`, `/versiones` (last 5); `users/{uid}/libro` = "Del libro" (owner-only, never shared; `LIBRO`); campaign
  `bibliotecas {bid: {nombre, ver}}`, `campaigns/{cid}/biblioteca/{bid_eid}` public copies, `/propuestas`, `/tiendas/{tid}/pedidos`;
  `reportes`, `config/admins {uids}`). Screens: `js/vistas/misBibliotecas.js` (Biblioteca home section, `#/…/biblioteca/b/{bid}`
  [`/e/{eid}` | `/nuevo/{tipo}`], `/explorar`, `/p/{bid}`, `/kit`, `/campanas`; editors reuse the custom object form with
  `datosPropio`/`rellenarPropio`), `js/vistas/bibliotecaCampana.js` (⚙ → Bibliotecas: activate, visibility per kind, reveal by hand,
  proposals; `prepararBibliotecas(c)` cache → `objetosDeCampana` (extras in reward/offer/DM-sheet catalogs, `abrirCatalogoObjetos({extras})`),
  `bestiarioConBiblioteca` (monsters `lib_<eid>` in encounters), `revelarObjetos`/`revelarMonstruos` (reward, offer, shop opening,
  encounter start)), `js/vistas/tiendas.js` (Comercio › Tiendas: DM opens a library shop, players "Pedir", DM answers with
  `ofrecerCompra(..., tienda)`, stock goes down; `devolverExistencias` gives it back once when that offer is rejected or
  withdrawn, recorded in the shop's `devueltos`). Rules: credit (`origen`) checked against the original's author/version and immutable;
  sharing needs `declaracion`; players read only campaign copies.
- Navigation shell (A2): `js/vistas/navegacion.js` — `htmlNav({atras, ruta, extra})` (44 px ‹ = one level up, tappable
  breadcrumb), `htmlCambiar` (⇄ menu), `cambiarCampanaDM` / `cambiarCampanaJugador` / `cambiarPersonaje` (⇄ lists, cached 2 min,
  keep the current tab). Used on every screen below a home (the old "← …" `.migas` links are gone, except inside the
  builder's steps and the encounter panel). `#/jugador/c/{cid}[/ir/{seccion}]` opens the character last played there
  (`irACampanaJugador` in campana.js) — what the player's ⇄ links to.
- Campaign space: every campaign screen has a bottom bar for playing (`js/vistas/campana.js`: `htmlBarra`, `pestanasJugador`
  Hoja · Grupo · Convoy · Comercio · Combate · Crónica, `pestanasDM` Crónica · Grupo · Convoy · Comercio · Combate; the DM's
  `#/dm/c/{cid}` opens the Crónica, Grupo is `#/dm/c/{cid}/grupo`; player `#/jugador/c/{cid}/h/{sid}/cronica`) and settings behind
  the ⚙ of the campaign header (`htmlCabeceraCampana`: nav row ‹ · breadcrumb · ⚙, then the title with ⇄): DM `#/dm/c/{cid}/ajustes[/jugadores|/reglas|/almacenes|/objetos|/datos]`
  (requests + invite + members, rules incl. convoy mode and rests, storages `montarAjustesAlmacenes`, key objects, data — incl.
  "Borrar campaña" (type its name; `borrarCampana` in datos.js leaves `campanasBorradas/{cid}`, deletes the invite, the DM's own
  character entries and the campaign doc; subcollections stay orphaned and unreadable; `estadoEnCampanas` drops the entry from
  players' characters when it finds the marker); old
  `/jugadores` and `/campana` routes land there), player `#/jugador/c/{cid}/h/{sid}/ajustes` (colour, "¿Vas a faltar?",
  give back a loan, leave the campaign). Party cards, notices list with quick "Aprobar", `vigilarConvoy` badges (Convoy and
  Comercio apart) + automatic receipt of approved requests. Party cards (A8, `htmlTarjetasGrupo`, `.rejilla-grupo`): one row per
  character — token with the class icon in the player's colour, name + tags, HP as a big number and a bar, then class · CA · Perc. Player home
  "Mis personajes" is a card grid with one card per copy (Personal original, Campaña, Esperando al DM, Rechazado) and filters.
- `js/avisos.js` campaign notices (the bell): `enviarAviso`, `misAvisos`, `sinLeer`, `marcarLeidos`. Sent on DM level-up
  (to the owner), character approved/rejected, player level-up picks (to "dm"), and DM messages to the party.
- `js/convoy.js` party convoy, rewards and basic trade (logic); `js/vistas/convoy.js` the Convoy screen (player and DM:
  rewards, take / send / split / leave, inbox "Por recibir", requests, "Comercio", DM move and undo, history) with several
  storages: `convoy/estado` (party convoy, always open) and DM-created ones (bank, house…: `nombre`, `abierto`,
  `capacidadObjetos` lb, `capacidadOro` PO). Every operation takes the storage id (`aid`); each storage has its own history. Every convoy change runs in one
  transaction through `operar` (re-reads convoy + sheets, writes sheet history via `escribirCambioHoja` and a convoy
  movement whose `antes`/`despues` match the stored convoy; the rules check it).
- `js/lanzar.js` casting from the sheet (pure): slot used (`nivelParaLanzar`, pact magic), higher-level casting
  (`nivelesPotenciar`, `efectoPotenciado` from the spell's `mejora`), cantrip upgrades (`valorTruco`), consumed components,
  concentration DC. The Conjuros tab shows slots centred by level (not clickable for players; the DM can correct them),
  and per spell: Lanzar, Lanzar potenciado (− Nv +, with small static text "Consume un espacio de nivel N" — no hover on mobile), Como ritual, Gratis (1 per long rest: species/feat/Mystic Arcanum),
  "Deshacer" in the notice. Under the slots (`htmlRecursosEspacios`): slot recovery from `RECUPERACIONES` in `js/lanzar.js`
  (Recuperación arcana — wizard, Recuperación natural — Land druid, own key `recuperacion:<rasgo>`; Astucia mágica — warlock
  pact slots, all at level 20), and slot trades (bard's Fuente de inspiración, druid's Resurgimiento salvaje and Archidruida;
  gained slots refill a spent one or go to `estado.espaciosExtra`). Wizard 18/20: "Sin espacio (Maestría)" and
  "Gratis (distintivo)" on the chosen spells. Concentration lives in `estado.concentracion`
  ({id, nombre, nivel, salvacion?}): banner + "Romper" on the main card, save reminder after damage, lost at 0 HP;
  the DM breaks it from the party cards.
- `js/equipo.js` equipment slots (pure): `RANURAS` (hands, armor, head, cloak, neck, gloves, bracers, belt, boots, 2 rings,
  clothes), `ranurasPara`, `ocupacion` (honours `o.ranura`, auto-places older sheets, reports conflicts), `equipar` /
  `desequipar`, two-handed and versatile (`o.dosManos`), magic weapons/armor on a base (`o.base`), attunement
  (`o.sintonizado`, max 3), `efectosActivos` (magic `efectos`: ca, ca_sin_armadura, ca_base, salvaciones, pruebas, car_fija,
  car_suma, velocidad, velocidad_minima, vision, resistencia, ataque_dano, ataque_conjuro, cd_conjuro, pg_por_nivel,
  contenedor, carga_sin_penalizacion, sin_penalizacion_armadura). The sheet has an Equipo tab; Combate lists only weapons in hand.
  `reacomodar` ("Reacomodar equipo" button when something doesn't fit: keeps what fits with its slot, the rest to the pack).
- Item charges: `cargas` on SRD magic items and the Healer's Kit (`{max, recarga, recupera: "1d6+1"|"todas", agota}`,
  parsed from the SRD text by `generar_magicos.py`; the kit in `generar_equipo.py`). Spent charges live in
  `estado.cargas[id]`; pentagrams (or a counter above 8) on the inventory row; `agota` items are used up with the last one;
  the long rest rolls `recupera` (`tirarDados`). Sorcerer's Font of Magic on the Conjuros tab: slot → points, points →
  slot (`FUENTE_COSTE`); created slots live in `estado.espaciosExtra` (added to the class slots by the engine, cleared by
  the long rest).
- Object cards and catalogs: `js/objetos.js` (pure) — `fichaObjeto(srd, o, {hoja, r, indice, reglas})` (type, key line, chips
  that explain weapon properties `PROPIEDADES`, masteries, magic `efectos` via `textoEfecto`, tool/focus summaries `RESUMEN_OBJETO`,
  and the "para ti" lines: attack/damage or AC with it, measured by running `calcular` on a copy of the sheet; proficiency,
  attunement, slot, carrying), `filtrarObjetos` (search without accents/English names, `GRUPOS`, `SUBFILTROS`, `ORDENES`).
  `js/vistas/objetos.js`: `htmlFichaObjeto` / `activarFichas` (inventory, Equipo key line `lineaRanura`, convoy) and
  `abrirCatalogoObjetos` (catalog of the SRD or of a `fuente` list with max quantities; custom objects `camposPropio`/`leerPropio`;
  `objetoDeCesta`). `js/vistas/catalogo.js` `abrirCatalogo(cfg)`: generic full-screen catalog with search, group chips,
  subfilters (`filtrosFijos`), order, basket with − n +, review step and `alConfirmar` (return false = stay open). Used by:
  "+ Añadir objetos" on playable sheets (not campaign players), DM "Preparar recompensa" (Para at the top, gold and note in the
  review), "Ofrecer un objeto a un jugador" (`uno`, suggested price), convoy "Elegir varios" and "Elegir objetos de tu
  inventario", and encounter "+ Monstruos del bestiario" (`abrirCatalogoMonstruos` in `js/vistas/combate.js`).
  Spell cards: `tarjetaConjuro` lives in `js/vistas/conjuros.js` (re-exported by hoja.js); the level-up assistant shows
  spells as cards and long lists get a search box (kept across redraws).
  Catalog cards always show a − n + counter (no typing; above 0 = in the basket), a message + pulse in the basket bar,
  validation errors inside the review (`alConfirmar` returns the text). Toasts sit above the catalog.
- Custom objects with rules: `js/objetosPropios.js` (pure) — `construirDef(datos)` → `{def, errores, avisos}` (types: equipo,
  consumible, provisiones, municion (counts for its weapon), arma, armadura, escudo, accesorio, herramienta, foco, pergamino
  (`conjuro`), contenedor (magic), tesoro, clave; magic part: rarity → suggested price, bonus, attunement, `efectos` from
  `EFECTOS_PROPIO`, charges). The definition has the SRD shape and travels with the object as `o.def` (inventory, convoy,
  envíos, trades); `registrarPropio(srd, o)` installs it in `srd.objetos` (a magic weapon/armour also installs `<id>__base`),
  called by `calcular`, `defDe` and `fichaObjeto`. Form + live preview card: `camposPropio` / `activarPropio` / `leerPropio`
  in `js/vistas/objetos.js` ("+ Crear objeto propio" in every object catalog).
- Long lists filter in place: `js/vistas/filtros.js` (`htmlFiltros` pills + search, `atributosFiltro`, `activarFiltros(raiz,
  estado)`), used by the inventory (Todo · Equipado · Armas · Armaduras · Mágicos · Consumibles · Otros), the Conjuros tab
  (Todos · Trucos · Nv n · Rituales · Concentración) and the builder's spell lists. Inventory rows end in a fixed action bar
  (`.barra-objeto`: quantity left, buttons right, Quitar last).
- "Hoja | Gestión" switch (`js/vistas/segmentos.js`): the DM's campaign sheet page has Hoja and Gestión del DM (Quién lo lleva,
  history with its alert badge, Forzar valores); custom traits are added from the Rasgos tab (`#form-rasgo`, DM mode); the
  personal character pages (player and DM) have Hoja and Campañas y opciones. The choice survives redraws of the same screen.
- Comercio is its own tab (`#/jugador/c/{cid}/h/{sid}/comercio`, `#/dm/c/{cid}/comercio`; `montarConvoy(..., {comercio: true})`);
  shops will live there; trade notices link to it.
- Joining a campaign (`vistaUnirse`): "¿Con quién juegas?" — one of my characters (sent with the join request: `enviarACampana`
  works while the join is pending, the rules allow it; approving that sheet lets the player in), "Crear uno nuevo"
  (sessionStorage `astra:crearPara`, sent when the builder saves) or later.
- Accent colours (`js/colores.js`): sheet doc `color` (index into `PALETA_PJ`, 10), unique per campaign (`coloresDeCampana`
  auto-assigns the rest, `colorLibre` on approval, `ocupados` for the picker `htmlSelectorColor`); classes `color-pj-n`;
  monster ranks `rango` (normal/elite/jefe/legendario, `rangoDe`) with reserved colours.
  Meaning colours (design session 1): CSS tokens `--rareza-*`, `--escuela-*`, `--clase-*` and classes `rareza-<slug>` /
  `escuela-<slug>` (set `--sig`) and `clase-<id>` (sets `--clase`); get the class name with `claseRareza`, `claseEscuela`,
  `claseDeClase` in `js/colores.js`. The cyan accent is for actions and progress; meaning colours never fill main buttons.
  Type helpers: `.titulo-seccion` (Pirata One section titles), `.numero-grande` + `.etiqueta-num`; `.pulso` for pentagrams.
- Personal character pages: Hoja · Editar · Campañas. Editar has the playground (`js/vistas/modoLibre.js`: `modoLibre`,
  `respaldos` ≤5 checkpoints on the characters doc via `guardarModoLibre`; level up/down with `bajarNivel` in `js/subida.js`,
  force values, back to level 1, "Rehacer en el creador" = builder draft with `editando` that replaces the character).
- Rests with provisions (`js/provisiones.js`): campaign `reglas.descansoLargo|descansoCorto` = "libre" | "provisiones";
  cost 100 / 25 points for the whole party; own provision list (group "provisiones", `provision` points; SRD rations 20);
  the DM picks food from open storages + inventories (`abrirDescansoProvisiones` in dm.js, `consumirProvisiones` in convoy.js)
  or rests without eating (noted).
- DM private notes (`js/notasDm.js`): `campaigns/{cid}/dm/objetos` (DM-only rule) `{objetos: {id: {nombre, nota, clave, oculto}}}`;
  filled from "Solo para ti (DM)" in the custom object form (rewards, offers, DM sheet); ⚙ → Objetos clave shows where each is.
- `js/estado.js` signed-in user, `users/{uid}` doc, profiles (Jugador / DM).
- Account (`js/cuenta.js`): profile fields on `users/{uid}` (`avatar` "clase:<id>"|"criatura:<id>", `colorPerfil` index into PALETA_PJ,
  `acerca`, `clasesFav` ≤3), `privacidad {version, en}` (`VERSION_PRIVACIDAD`, `aceptarPrivacidad`), `guias {player, dm}`
  (unset → "creando" → "hecha"; `marcarGuia`, `repetirGuias`), `misDatos` (download JSON), `eliminarCuenta` (campaigns I run via
  `borrarCampana`, leave the others, libraries, characters, myRequests/libro, users doc, then `deleteUser` with
  `reauthenticateWithPopup` on `auth/requires-recent-login`). Avatars: `js/avatares.js` (`AVATARES` = class icons + `CRIATURAS`,
  `htmlAvatar(id, color, {tamano})`); files in `img/avatares/` are generated by `node herramientas/generar_avatares.mjs`.
  Profile page `#/perfil` (`js/vistas/perfil.js`, menu "Mi perfil"; avatar in the top bar). Campaign colour: `enviarACampana`
  stores `colorPreferido` on the sheet; approval uses `colorParaHoja` (preferred if free, else first free + `colorPendiente`,
  and the player's campaign view shows "Tu color ya lo usa alguien" until `ponerColor` clears it).
  Privacy: `#/privacidad` (`js/vistas/privacidad.js`, readable signed out, footer link) and the one-time pop-up
  `pedirPrivacidad` from `render()` when not accepted. First-time guide: `js/vistas/guia.js` `guiaInicio(perfil, {tiene})`
  called by the profile homes (DM creates the first campaign inside it; player goes to the builder; then "Cómo funciona").
- `js/ui.js` `esc`, `toast`, `conCarga`, `mensajeError`, `cargando`.
- `js/datos.js` users, campaigns, invites, join requests. `js/personajes.js` characters, campaign sheets,
  history, checkpoints.
- `js/vivo.js` live updates: `escuchar(ref, alCambiar, elegir)` (onSnapshot that skips the first answer and
  own pending writes, fires only when `elegir(datos)` changes), `refrescarVista(vista)` (re-render keeping scroll;
  if a form is being typed, shows the floating "Hay cambios nuevos · Actualizar" button instead), `firmaDe`.
- `js/reglas.js` the rules engine: `calcular(srd, hoja, reglas)` derives everything (`reglas` = the campaign's
  `{ carga: libre|srd|detallada, pesoMonedas }`; personal sheets pass `{ carga: "srd" }`): equipment slots and magic effects,
  carrying (`r.carga`: STR × 15 by size, Goliath one size larger, detailed tiers, magic containers, `ajustes.cargaIlimitada`),
  and the rest (level-aware: features by level,
  `{placeholders}` and `usos: "prog:<column>"` filled from the class table, subclass, feats and level-up picks);
  `construirAutomatico` builds a level 1 character. `js/encuesta.js` the 8-question class survey.
  `js/srd.js` loads `datos/srd/*.json` and merges `niveles.json` into the classes (`fusionarNiveles`).
- `js/pregenerado.js` `generarPregenerado(srd, {clase, nivel}, azar)`: "Personaje pregenerado": random species,
  background, lineage, size, name, age, looks; recommended class build and level-up picks.
- DM's own characters: DM home has a "Personajes" section (`+ Crear personaje` → `#/dm/crear`, the same builder with
  `perfil: "dm"` and its own draft; "Personaje pregenerado"). They are `characters` with `perfil: "dm"` (`misPersonajes("dm")`;
  the player's list excludes them), open at `#/dm/p/{id}` (`vistaPersonajeDM`), and join the DM's own campaigns as a
  PNJ (`anadirPnjACampana`: sheet `mode: "pnj"`, `status: "activo"`, owner = DM). PNJ show a "PNJ" tag on party cards,
  level up with the recommended picks automatically and are part of the convoy and rewards (unassigned ones are
  handled by the DM: envíos to them land in the DM's "Por recibir").
- Who plays a campaign sheet (`js/personajes.js`): `controlDe(h)` = `h.jugadorUid || h.ownerUid` (use it for envíos,
  trades and notices, never `ownerUid` directly); `loJuega(h, uid)` (a DM's own PNJ only counts once lent).
  Sheet fields `jugadorUid`, `jugadorNombre`, `asignacion` ("prestamo" | "acompanante"), `acompanaA` (sheetId), `asignadoEn`:
  set only by the DM (`asignarHoja`), cleared by the DM, the owner or whoever plays it (`liberarHoja`, "Recuperar" /
  "Devolver"). Loans: a PNJ, or a player's character whose owner marked `disponibilidad: "cubranme"`
  (owner only: null = "Juego yo", "bloqueado", "cubranme"; `marcarDisponibilidad` ends a loan when leaving "cubranme").
  Companions: PNJ only, tied to a player's character (shown right after it in Grupo). Level-up picks: `quienElige(h)`
  (null = recommended picks automatically: PNJ and lent PNJ; companion → its player; player sheets → owner, never the
  person covering). Handing a PNJ over for good: `entregas/{sid}` (`ofrecerEntrega` → `aceptarEntrega` creates the
  player's own `characters` doc and turns the sheet into their Principal; `limpiarEntregados` drops it from the DM's list).
  The DM's sheet page has a "Quién lo lleva" section (`#quien`); the player's campaign view has the character switch
  (`htmlSelectorPj`, chips under the title, keeps the section) and "¿Vas a faltar?"; the owner of a covered sheet sees it
  read-only. "Mis personajes" is grouped by campaign (last opened first, `recordarPj`/`ultimosPj` in localStorage), then
  "Personales"; "Por personaje" groups by character; offers of a PNJ show on top with Aceptar / Rechazar.
- Import / export: `js/importar.js` (pure) — file format `{formato: "astradungeon", version: 1, nombre, hoja, notas?, origen?}`;
  `leerImportacion(srd, texto)` checks it (unknown spells/skills/feats dropped, unknown objects become custom ones, errors
  for unknown class/species/background), fills defaults and returns a preview `resumen`; `migrar` is where older versions
  will be upgraded when the format changes. `js/vistas/importar.js`: "Importar" panel on the player and DM homes (paste or
  upload → Revisar → Guardar personaje, `origin.importado`) and "Exportar JSON" on personal character pages.
  Custom species/background (imports, homebrew): `identidad.especie = "propia"` + `especiePropia {nombre, tamano,
  velocidad, vision}`, `identidad.trasfondo = "propio"` + `trasfondoPropio {nombre, habilidades, herramienta}`; always read
  them through `especieDe` / `trasfondoDe` in `js/reglas.js`, never `srd.especies[...]` directly (the builder excepted).
- Sheet header (A6, bold direction): class line + name + species/background, the class icon large and faint behind it
  (`.marca-clase`, class colour via `clase-<id>`), HP ring `.anillo-pg` (its `aria-label` "Puntos de golpe: n de max"),
  "− Daño" / "+ Curar" (`data-pg`), big numbers `.hoja-numeros` (CA first; spell DC and attack in the class colour).
  `montarHojaJugable` remembers the active tab per route (`PESTANA_RECORDADA`) so full redraws keep it, and the pentagram
  just tapped gets `.pulso` after the redraw.
- Rarity and school (A7): inventory rows of magic items get `con-rareza brilla-rareza rareza-<slug>` (card, ◆ and tinted type
  line in the rarity colour, glow for legendary/artifact); spell cards (`tarjetaConjuro`) carry `escuela-<slug>`, a 2-letter
  tile `.tile-escuela` and the school name in its colour. `htmlFiltros(..., {escuelas})` adds a school select (`data-filtro2`,
  must match too; `escuelasDe(conjuros)` in hoja.js) — used by the Conjuros tab and Biblioteca › Hechizos.
- XP levelling (A9): `js/experiencia.js` (pure: `UMBRALES` SRD table, `umbral`, `nivelPorXp`, `progreso`, `porExperiencia(c)`,
  `progresionDe(h)`, `xpDe`, `listaParaSubir`, `subenConElGrupo`, `companerosQueSiguen`, `repartir`) and `js/vistas/experiencia.js`
  (screens). Campaign `reglas.nivelacion` "hitos" | "experiencia" (⚙ → Reglas and the creation form). The party shares one XP
  track `campaign.xpGrupo` (each member's XP; `guardarXpGrupo`, DM only) and levels together; per sheet
  `identidad.progresion` (DM only, via the select under each party card): "grupo" (default) · "individual" (own
  `identidad.xp`) · "fijo" · "dueno" (a companion levels with the sheet it goes with). DM Grupo: "Experiencia" card (bar,
  "+ PX" for the party or an individual sheet), "Lista para subir" tags, "Subir de nivel al grupo" (only "grupo" sheets +
  companions that follow them). Encounter results: "Dar experiencia" (share per character present → party pool and
  individual sheets; `e.xpDado`). Notices: blue "El grupo ganó N PX", yellow to the DM "puede subir a nivel N". Sheets in XP
  campaigns get `.barra-xp` at the top of the header (`infoXp`). Rules suggest, never block: nothing levels up by itself.
  Who may use which rule: `opcionesProgresion(h)` ("fijo" only for the DM's characters: PNJ / companions; "dueno" only with
  `acompanaA`). Approving a character in an XP campaign asks for its rule (applied after approval with `guardarHojaCampana`).
  Gap safeguard `reglas.difNivel` (default 3, 0 = no limit; ⚙ → Reglas): `limiteNivel` = party level (`nivelGrupo`, highest
  "grupo" sheet) + gap; own XP is capped under it (`xpConTope`, never lowering a sheet's XP), "Lista para subir" stops there,
  a manual "Subir nivel" past it asks first, tags "N niveles detrás del grupo" (`nivelesDetras`) / "sobre el límite".
- `js/subida.js` level-up logic: `pasosNivel` (what to choose at level n), `sugerir`, `aplicarNivel`,
  `nivelesPendientes`. `js/vistas/subida.js` the assistant screen, opened from a banner on the playable sheet.
- `js/vistas/`: `inicio.js`, `jugador.js`, `creador.js` (wizard, draft in localStorage), `personajes.js`,
  `hoja.js` (sheet HTML, in-play controls, `montarHojaJugable` → returns `{ recibir(nueva) }`), `dm.js`.
  Playable sheets have a `modo`: "personal" (the player's original: everything free), "jugador" (campaign copy: no adding
  items or "+", consumables only "Usar", "Vender" asks the DM for an offer, "Quitar" asks a reason, gold up needs a reason
  and notifies the DM, no rests, inspiration can only be spent) and "dm" (everything, plus marking items consumable).
  Reasons travel to the campaign history as `motivo` (`guardar(hoja, antes, motivo)`). Rests for the party: DM's Grupo tab.
  Notes: on playable sheets the Historia tab has the notebook `#form-nota` (`historia.cuaderno`, players may change `historia`).
  Long logs fold: `js/vistas/plegable.js` `htmlPlegable(clave, titulo, cuerpo, {extra})` / `activarPlegables(raiz)` (closed by
  default, open state kept in sessionStorage) — convoy history per storage and the DM sheet's change history.
- `datos/srd/magicos.json` 278 SRD magic items (Spanish name, own summary, rarity, attunement, slot, bases, effects,
  charges, suggested price by rarity), generated by `herramientas/generar_magicos.py` from `herramientas/magicos/`
  (a_n.py, o_z.py hand-written Spanish; srd_en.json parsed from the PDF by extraer_srd.py). Ids start with `m_`;
  `js/srd.js` adds them to `srd.objetos` and the group "magicos". Spells have `mejora` (higher-level / cantrip upgrade),
  generated by `herramientas/generar_mejoras.py`.
- `datos/srd/monstruos.json` the SRD bestiary (330 stat blocks, ≈570 KB, loaded apart with `cargarMonstruos()` in
  `js/srd.js`, only for the DM): Spanish names, size/type/alignment, AC, HP, speeds, abilities and saves, skills, damage
  and condition immunities, senses, languages, CR/XP; traits and actions with Spanish names, structured attacks
  (`ataque {tipo, bono, alcance, rango, dano[{media, dados, tipo}]}` or `{salvacion, cd, dano}`) and the SRD text in
  English until a Spanish `resumen` exists. Built by `herramientas/monstruos/`: `extraer_monstruos.py <srd.txt>` →
  `monstruos_en.json`, then `generar_monstruos.py` with `nombres_es.py`, `acciones_es.py` and (phase 3c, by batches)
  `resumenes_es.py` (batches 1–2 done: 44 common monsters, 127 entries; `{id: {seccion: {nombreEn: resumen}}}`). `js/vistas/bestiario.js`: `#/dm/bestiario` (search, type and CR filters) and `htmlFichaMonstruo`.
- Encounters (phase 3b): `js/iniciativa.js` (pure: `CONDICIONES`, `estadoVida` Sano/Tocado/Debilitado/Moribundo/Derrotado,
  `ordenar` by initiative then the DM's `desempate`, `escalaIniciativa` 0–20 growing by 5, `moverEnTabla` (keeps its value
  while touching an equal one, otherwise one less than the one above / one more than the one below at the top),
  `moverEnLinea`, `iniciales`, `siguienteColor`), `js/combate.js` (re-exports them; `moverTurno`, `vistaPublica`, Firestore ops) and `js/vistas/combate.js`. The game is played at the table: only
  the DM writes; players watch. `campaigns/{cid}/encuentros/{eid}` is public (name, estado preparando/en_curso/terminado,
  ronda, turnoId, `orden` with names, monsters' health state and conditions) and `encuentros/{eid}/dm/privado` holds the
  numbers (participants with AC, HP, initiative, bestiary id); `guardarEncuentro` writes both in one batch. DM: Combate tab
  (`#/dm/c/{cid}/combate[/{eid}]`): new encounter, add the party / bestiary monsters (numbered "Lobo 1, 2") / quick creatures,
  initiative (typed or rolled for monsters, same kind shares a roll; then fixed: tap the number to correct it), a timeline
  (tokens: class icon in the player's accent colour `color-pj-n`, monsters' initials; drag sideways = new value) and ≡ drag in
  the table (`js/vistas/iconosClase.js` icons), start, optional turn tracker (Anterior/Siguiente,
  rounds), damage/heal, condition chips ("+ Estado"), stat block, finish (XP of defeated monsters, "Dar recompensa" →
  Convoy), "Duplicar" (fresh copy: same participants, no initiative, monsters at full HP); party HP is redrawn live from a
  listener on the campaign's sheets. Player: Combate tab with the public order redrawn in place by a listener, and `vigilarCombate` puts a quiet
  "Combate en curso" banner on every other tab. **No turn prompts and nothing for players to answer** (owner's decision:
  actions are declared and rolled at the table; players spend their spells on their own sheet; the DM notes results).
- `datos/srd/` static SRD JSON (12 classes, 9 species, 4 backgrounds, 339 spells, equipment incl. 76 adventuring gear
  items with `resumen`, `consumible`, numeric suggested `precio` in PO and `lote` for ammunition (generated by
  `herramientas/generar_equipo.py`), rules; feats incl.
  general and epic boons in `origenes.json`). `niveles.json` = level 1–20 features, `alSubir` choices, catalogs
  (metamagic, invocations) and the SRD subclass per class; it is **generated**: edit `herramientas/niveles/<clase>.json`
  (readable, Spanish, distances in feet only) and run `python3 herramientas/generar_niveles.py` (validates spell/skill
  ids and placeholders). `herramientas/` also has the scripts that built the rest from the SRD PDF.

## Data model essentials
- `characters/{id}`: owner's personal copy `{ownerUid, name, sheet, campaigns:[{campaignId, campaignName, sheetId, mode}]}`.
- `campaigns/{cid}` `{dmUid, members, memberUids, inviteCode…}`; subcollections `requests` (`join_{uid}`,
  `pj_{sheetId}`), `sheets/{sid}` (campaign copy, `status` pendiente/activo/rechazado), `sheets/{sid}/history`,
  `checkpoints`, `entregas/{sid}` (`{sheetId, paraUid, paraNombre, nombrePj, tipo: "principal", estado: ofrecida → aceptada |
  rechazada | retirada}`), `avisos` (`{tipo, titulo, texto, para: ["todos"|"dm"|uid…], deUid, deNombre, enlace, solicitudId?, creado, leidoPor}`;
  `enlace: "convoy"` = each person's own Convoy tab).
  Convoy: `convoy/estado` `{modo: libre|aprobacion, contenido: {oro, objetos}, ultimoMovimiento}`, `convoy/estado/movimientos`
  (create-only; DM may set `deshecho`), `envios` (`por_recibir` → `aceptado`/`rechazado`/`cancelado`, `autoAceptar` for
  approved requests), `solicitudes` (`pendiente` → `aprobada`/`rechazada` by someone else / `cancelada` by the requester).
  Objects travel as `{id, nombre, descripcion?, consumible?, cantidad}`; custom ids start with `propio_`.
  Trade: `tratos` `{sentido: venta (player sells, DM prices) | compra (DM offers), uid, sheetId, nombrePj, objeto, precio,
  nota, estado: pendiente → ofertado → aceptado | rechazado | cancelado}`; accepting moves item + gold in one `operar`.
  Suggested prices (`precioSugerido`): SRD price × quantity, half when selling; always a placeholder the DM can change.
  Campaign `reglas` `{ carga, pesoMonedas }`. Inventory objects may carry `ranura`, `dosManos`, `base`, `sintonizado`,
  `contenedor` (inside a magic container), `peso` (custom objects), `consumible`.
  `invites/{code}`. `users/{uid}/myRequests`. Party members can read every sheet of their campaign (party view).
- A sheet (`hoja`) stores only choices and state: `identidad`, `caracteristicas`, `elecciones`, `ajustes`
  (DM-forced values), `estado` (HP, slots, uses, inspiration), `inventario`, `rasgosPropios`, `historia`.
  Never store derived values.
- **Campaign sheet saves** go only through `guardarHojaCampana` (or the convoy's `operar`, which uses the same
  `escribirCambioHoja`): a transaction re-reads the stored sheet, applies
  only the top-level sections this edit changed, and writes a history doc whose `antes`/`despues` match exactly
  (the rules check this). Players may only change `estado`, `inventario`, `historia`, and inside `elecciones` only
  `porNivel`, `trucos`, `conjuros`, `libro`, `maestrias` (level-up picks; flagged as an alert for the DM).
- Level-up picks: `elecciones.porNivel[n][alSubir.id || alSubir.tipo]` (subclass in `porNivel[3].subclase`, or forced
  by the DM in `identidad.subclase`). Feats: `{ id, mejoras: { car: n } }`.
- Run every write through `limpiar()` (Firestore rejects `undefined`).

## Rules of the product
- **Rolls: automatic or typed** (owner's decision 2026-12-17: no dedicated dice-roller module; the existing rolls stay, each with
  a box to type a physical roll). Ability scores: "Tirar dados (4d6)" (`tirarCaracteristicas`) or "Usar mi tirada" (`#tirada-fisica`,
  six totals). Monster initiative: "Tirar iniciativa de monstruos" (`tirarD20`, same kind shares a roll) or typed in the table.
  Item charges "1d6+1 al amanecer": the long rest sets `estado.recargaPendiente[id]`; on the item, type the result + Recargar
  (`data-recargar`, capped by `maximoDados`) or "Tirar por mí" (`data-recargar-auto`, `tirarDados`).
- **Calculation guide** (plan-y-pendientes.md "Guía de cálculos"): automate only always-on, always-visible numbers; anything
  situational is text played at the table. Homebrew traits carry ≤3 `efectos` (`js/efectos.js` `EFECTOS_RASGO`,
  `validarEfectos`, `efectosDeRasgos`; UI `js/vistas/efectos.js` fold "Números que la hoja calcula sola") on library
  feats/species/backgrounds/subclasses (`datos.efectos` → `aplicarElementoAHoja` copies them to the trait) and on the DM's
  custom trait (`#form-rasgo`). `calcular` pushes them into the magic effects list (CA, saves, checks, `iniciativa`, speed,
  vision, resistance, `habilidad` and `salvacion_comp` proficiency, `car_suma`, HP per level, spell DC/attack).
- Notebook: `historia.cuaderno [{id, titulo, texto, en}]` (Historia tab, list of titles, click opens; `cuadernoDe` shows an
  old `historia.notas` as the note "Notas" until the notebook is saved, then `notas` is dropped). Note objects: custom type
  `nota` (`def.nota`, `def.texto`): the card shows a "Leer" fold with the text; the description is the outside.
- Rules suggest, never block: every value can be Rules / Roll / Custom.
- The player owns the character; each DM decides what enters their campaign.
- Mobile first. Pentagrams (★ style from the Astra logo) are the toggle/slot indicator, including heroic inspiration.
  Class resources use their own icon (`icono` on the feature: llama, luz, nota, espiral, chispa, hoja, mano, corazon,
  rayo, diana, libro; colours in `.icono-*`); pools above 8 show as a − n/N + counter.

## Tests (run all before every push)
- `node pruebas/lanzar.test.mjs` (casting), `node pruebas/equipo.test.mjs` (slots, hands, magic effects, carrying, charges)
  and `node pruebas/importar.test.mjs` (JSON import/export round trip, custom species/background).
- `node pruebas/objetos.test.mjs` (object cards, "para ti", catalog filters, custom objects with rules),
  `node pruebas/combate.test.mjs` (initiative scale, table/timeline reorder rules, initials), `node pruebas/colores.test.mjs`
  `node pruebas/avisos.test.mjs` (notification levels, 90-day window, counts, news) and `node pruebas/experiencia.test.mjs` (XP table,
  progression rules, who levels with the party), `node pruebas/sesiones.test.mjs` (next session, numbering, attendance, minimum),
  `node pruebas/momentos.test.mjs` (Memorial order, secrets, highlighted moment, level-up and fallen moments),
  `node pruebas/biblioteca.test.mjs` (library elements, public copies, versions, monster builder, CSV/JSON kit, elements onto sheets).
- `node --check` misses some template-literal errors: the simulation (or loading the page) is the real syntax check.
- `node pruebas/motor.test.mjs`: 432 class/species/background combinations through the engine, plus every class
  levelled 1→20 with the assistant's suggested picks.
- `cd pruebas/simulacion && python3 prueba_flujo.py`: whole player + DM flow in headless Chromium
  (`/opt/pw-browsers`), with in-memory Firebase stubs in `pruebas/simulacion/`. The stub enforces the campaign
  history rule and the convoy movement rule, can switch user (`window.__cambiarUsuario`) and polls for `onSnapshot`; other security rules are **not** tested. When adding a Firestore
  function to `js/firebase.js`, add it to the stub too.

## Working conventions
- Commit to `main` and push only when the owner agrees; GitHub Pages deploys in ~1 minute (hard refresh to see it).
- **Before every push run `python3 herramientas/versionar.py`**: it stamps `?v=<date>` on every relative import, on
  `index.html` (css, app.js) and on the SRD JSON fetch, so browsers don't mix cached old modules with new ones.
  New relative imports must use the same form (`from "./x.js?v=…"`); the script rewrites them all consistently.
- After a session that changes status or decisions, update the project doc `plan-y-pendientes.md`.
