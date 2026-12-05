# Applies the Spanish names/summaries for level 2-9 spells and the Spanish material components (all levels)
# from herramientas/conjuros_es_altos.py to datos/srd/conjuros.json. The original English text stays in textoOriginal.
# Usage: python3 herramientas/aplicar_conjuros_es.py
import json, re, sys, pathlib
raiz = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(raiz / "herramientas"))
from conjuros_es_altos import ES_ALTOS, MATERIALES, OTROS

ruta = raiz / "datos" / "srd" / "conjuros.json"
datos = json.loads(ruta.read_text())
faltan = []
for c in datos["conjuros"]:
    if c["nivel"] >= 2:
        if c["en"] not in ES_ALTOS:
            faltan.append(c["en"]); continue
        c["nombre"], c["resumen"] = ES_ALTOS[c["en"]]
    m = re.search(r"M \((.*)\)$", c["componentes"])
    if m:
        if m.group(1) in MATERIALES:
            c["componentes"] = c["componentes"][:m.start(1)] + MATERIALES[m.group(1)] + ")"
        elif not re.search(r"[áéíóúñ]| de | una? ", m.group(1)):
            faltan.append("material: " + m.group(1))
    for campo in ("tiempo", "alcance"):
        c[campo] = OTROS.get(c[campo], c[campo])
if faltan:
    print("Missing:", faltan); sys.exit(1)
datos["fuente"] = "SRD 5.2.1 (CC-BY-4.0). Nombres, resúmenes y componentes en español adaptados por AstraDungeon; texto original en inglés."
ruta.write_text(json.dumps(datos, ensure_ascii=False, indent=1))
print("conjuros.json:", len(datos["conjuros"]), "spells, all with Spanish name and summary")
