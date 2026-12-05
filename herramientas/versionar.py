# Stamps a version on every local JS/CSS/JSON URL so browsers fetch the new files after each push
# (GitHub Pages and browsers cache each file ~10 minutes; mixing old and new modules can break the app).
#   python3 herramientas/versionar.py          -> version = current date and time (YYYYMMDDHHMM)
#   python3 herramientas/versionar.py 2026a    -> a version of your choice
# Rewrites: relative imports in js/ ("./x.js" / "../x.js" -> "...x.js?v=VER"), index.html (css and app.js) and the
# SRD JSON fetch in js/srd.js. Every importer gets the same URL, so each module still loads once.
# Run it right before committing a push; the tests run fine with or without versions.
import re, sys, pathlib, datetime

RAIZ = pathlib.Path(__file__).resolve().parent.parent
VER = sys.argv[1] if len(sys.argv) > 1 else datetime.datetime.now().strftime("%Y%m%d%H%M")

def cambiar(ruta, patron, reemplazo):
    texto = ruta.read_text(encoding="utf-8")
    nuevo = re.sub(patron, reemplazo, texto)
    if nuevo != texto:
        ruta.write_text(nuevo, encoding="utf-8")
        return 1
    return 0

n = 0
# relative module imports (static and dynamic), dropping any previous ?v=
for js in sorted((RAIZ / "js").rglob("*.js")):
    n += cambiar(js, r'((?:from|import)\s*\(?\s*")(\.\.?/[^"?]+\.js)(\?v=[^"]*)?(")', rf'\1\2?v={VER}\4')
n += cambiar(RAIZ / "index.html", r'(href="css/estilos\.css|src="js/app\.js)(\?v=[^"]*)?"', rf'\1?v={VER}"')
n += cambiar(RAIZ / "js/srd.js", r'fetch\(`\$\{base\}\$\{nombre\}\.json(\?v=[^`]*)?`\)', f'fetch(`${{base}}${{nombre}}.json?v={VER}`)')
print(f"versión {VER}: {n} archivos actualizados")
