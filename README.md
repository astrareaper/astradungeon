# AstraDungeon

Character builder and campaign manager for D&D 2024 (5E compatible), in Spanish. It's a static site on GitHub Pages with Firebase (Google sign-in + Firestore).

Live site: https://astrareaper.github.io/astradungeon/

## Structure
- `index.html`: app shell
- `css/estilos.css`: styles
- `js/app.js`: sign-in state, top bar, routing (`#/jugador`, `#/dm`, `#/dm/c/{id}`, `#/unirse/{código}`)
- `js/datos.js`, `js/personajes.js`: Firestore reads and writes
- `js/vivo.js`: live updates (Firestore listeners) while a screen is open
- `js/reglas.js`: rules engine; `js/encuesta.js`: class survey
- `js/vistas/`: screens (sign-in, welcome, DM, player, builder, sheet)
- `CLAUDE.md`: working guide for Claude sessions on this repo
- `firestore.rules`: security rules. **They are not deployed automatically:** after changing them, paste the file into Firebase console → Firestore Database → Rules → Publish.

## Running locally
Serve the folder with any static server (for example `python3 -m http.server`) and add `localhost` to Firebase → Authentication → Settings → Authorized domains.

## License note
Rules content comes from the SRD 5.2.1 by Wizards of the Coast LLC, under CC-BY-4.0 (attribution in the site footer).

## SRD data (`datos/srd/`)
Static JSON files with the official SRD 5.2.1 content the builder uses, in Spanish:
- `clases.json`: the 12 classes (level 1 features, proficiencies, starting equipment, spellcasting, progression tables, survey tags)
- `origenes.json`: 9 species, 4 backgrounds, origin and fighting-style feats
- `conjuros.json`: all 339 SRD spells (Spanish name, mechanics, Spanish summary for levels 0–1, original English text)
- `equipo.json`: weapons, armor, packs, tools and mastery properties
- `reglas.json`: abilities, skills, standard array, point buy, schools, languages

How it was generated (`herramientas/`):
1. `python3 herramientas/extraer_conjuros.py SRD_CC_v5.2.1.pdf spells_en.json`: parses the spells from the PDF (needs `pdfplumber` and `pdftotext`)
2. `python3 herramientas/generar_conjuros.py spells_en.json`: merges in the Spanish names and summaries from `conjuros_es.py`
3. `python3 herramientas/generar_equipo.py`: builds `equipo.json`
`clases.json`, `origenes.json` and `reglas.json` were written by hand from the SRD.

## Tests
- `node pruebas/motor.test.mjs`: builds every class × species × background combination (432) and checks skills, AC, HP, spells and attacks.
- `python3 pruebas/simulacion/prueba_flujo.py`: runs the whole flow (sign-in, survey, builder, campaign, invite, join, send character, DM review and approval) in headless Chromium, with Firebase replaced by the in-memory stand-ins in `pruebas/simulacion/`. Security rules are not tested there.
