# Builds datos/srd/conjuros.json from the parsed SRD spells (English) plus the Spanish names/summaries.
# Usage: python3 herramientas/generar_conjuros.py spells_en.json, then python3 herramientas/aplicar_conjuros_es.py
# (Spanish names/summaries for levels 2-9 and Spanish material components).
import json, re, sys, unicodedata
sys.path.insert(0, "herramientas")
from conjuros_es import ES, ES_TIEMPO, ES_DURACION, ES_ALCANCE

reglas = json.load(open("datos/srd/reglas.json"))
ESCUELAS, CLASES = reglas["escuelas"], reglas["clasesEn"]

def slug(nombre):
    s = unicodedata.normalize("NFKD", nombre.replace("’", "")).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")

def traducir(texto, tabla):
    for en, es in tabla:
        texto = texto.replace(en, es)
    return texto

spells = json.load(open(sys.argv[1]))
salida = []
for s in spells:
    es_nombre, resumen = ES.get(s["name"], (None, ""))
    salida.append({
        "id": slug(s["name"]),
        "nombre": es_nombre or s["name"],
        "en": s["name"],
        "nivel": s["level"],
        "escuela": ESCUELAS.get(s["school"], s["school"]),
        "clases": [CLASES[c] for c in s["classes"] if c in CLASES],
        "tiempo": traducir(s["castingTime"].split(", which")[0], ES_TIEMPO),
        "alcance": traducir(s["range"], ES_ALCANCE),
        "componentes": s["components"],
        "duracion": traducir(s["duration"], ES_DURACION),
        "ritual": s["ritual"],
        "concentracion": s["concentration"],
        "resumen": resumen,
        "textoOriginal": s["text"]
    })

faltan = [s["en"] for s in salida if s["nivel"] <= 1 and not s["resumen"]]
if faltan:
    print("Sin resumen en español:", faltan)
json.dump({"fuente": "SRD 5.2.1 (CC-BY-4.0). Nombres y resúmenes en español adaptados por AstraDungeon; texto original en inglés.",
           "conjuros": salida}, open("datos/srd/conjuros.json", "w"), ensure_ascii=False, indent=1)
print(len(salida), "conjuros;", sum(1 for s in salida if s["nivel"] <= 1), "de nivel 0-1 con resumen en español")
