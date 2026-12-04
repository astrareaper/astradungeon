# AstraDungeon

Character builder and campaign manager for D&D 2024 (5E compatible), in Spanish. It's a static site on GitHub Pages with Firebase (Google sign-in + Firestore).

Live site: https://astrareaper.github.io/astradungeon/

## Structure
- `index.html`: app shell
- `css/estilos.css`: styles
- `js/app.js`: sign-in state, top bar, routing (`#/jugador`, `#/dm`, `#/dm/c/{id}`, `#/unirse/{código}`)
- `js/datos.js`: all Firestore reads and writes
- `js/vistas/`: screens (sign-in, welcome, DM, player)
- `firestore.rules`: security rules. **They are not deployed automatically:** after changing them, paste the file into Firebase console → Firestore Database → Rules → Publish.

## Running locally
Serve the folder with any static server (for example `python3 -m http.server`) and add `localhost` to Firebase → Authentication → Settings → Authorized domains.

## License note
Rules content comes from the SRD 5.2.1 by Wizards of the Coast LLC, under CC-BY-4.0 (attribution in the site footer).
