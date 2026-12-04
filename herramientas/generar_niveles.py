# Builds datos/srd/niveles.json from the hand-written per-class files in herramientas/niveles/.
# Each file holds a class's level 1-20 features (same shape as clases.json "rasgos"), the choices made
# when levelling up ("alSubir"), extra progression columns, catalogs (metamagic, invocations) and the SRD subclass.
# At load time js/srd.js merges these into the classes: a feature with the same name and level replaces
# the one in clases.json, anything else is appended.
# Usage: python3 herramientas/generar_niveles.py  (validates spell/skill ids and placeholders, then writes)
import json, re, sys, pathlib

raiz = pathlib.Path(__file__).resolve().parent.parent
srd = raiz / "datos" / "srd"
clases = {c["id"]: c for c in json.loads((srd / "clases.json").read_text())["clases"]}
conjuros = {c["id"] for c in json.loads((srd / "conjuros.json").read_text())["conjuros"]}
habilidades = {h["id"] for h in json.loads((srd / "reglas.json").read_text())["habilidades"]}

ORDEN = ["barbaro", "bardo", "clerigo", "druida", "guerrero", "monje", "paladin", "explorador", "picaro", "hechicero", "brujo", "mago"]
FIJOS = {"5xnivel", "nivel"}
errores = []

def revisar_rasgo(cid, r, prog):
    for marca in re.findall(r"\{(\w+)\}", r["texto"]):
        if marca not in prog and marca not in FIJOS:
            errores.append(f"{cid}: '{r['nombre']}' uses unknown placeholder {{{marca}}}")
    u = r.get("usos")
    if isinstance(u, str) and u.startswith("prog:") and u[5:] not in prog:
        errores.append(f"{cid}: '{r['nombre']}' uses unknown progression {u}")
    if re.search(r"\d+(,\d+)? m\b", r["texto"]):
        errores.append(f"{cid}: '{r['nombre']}' has metres; use feet only")
    for e in r.get("efectos", []):
        for s in e.get("conjuros", []):
            if s not in conjuros:
                errores.append(f"{cid}: '{r['nombre']}' unknown spell id {s}")

def revisar_eleccion(cid, a):
    for h in a.get("recomendadas", []) + (a["de"] if isinstance(a.get("de"), list) else []):
        if h not in habilidades:
            errores.append(f"{cid}: alSubir {a.get('id')} unknown skill {h}")
    for o in a.get("opcionesExtra", []):
        for s in o.get("recomendados", []):
            if s not in conjuros:
                errores.append(f"{cid}: {o['id']} unknown spell id {s}")

salida = {"fuente": "SRD 5.2.1 (CC-BY-4.0). Rasgos de nivel 1 a 20 y subclases del SRD, adaptados al español por AstraDungeon.", "clases": {}}
for cid in ORDEN:
    f = raiz / "herramientas" / "niveles" / f"{cid}.json"
    d = json.loads(f.read_text())
    prog = {**clases[cid]["progresion"], **d.get("progresion", {})}
    for k, v in d.get("progresion", {}).items():
        if len(v) != 20:
            errores.append(f"{cid}: progression {k} has {len(v)} values")
    for r in d["rasgos"]:
        revisar_rasgo(cid, r, prog)
    for a in d.get("alSubir", []):
        revisar_eleccion(cid, a)
    for cat in d.get("catalogos", {}).values():
        for o in cat:
            if o.get("conjuroLibre") and o["conjuroLibre"] not in conjuros:
                errores.append(f"{cid}: catalog {o['id']} unknown spell id {o['conjuroLibre']}")
    for sub in d.get("subclases", []):
        for r in sub["rasgos"]:
            revisar_rasgo(f"{cid}/{sub['id']}", r, prog)
        for a in sub.get("alSubir", []):
            revisar_eleccion(f"{cid}/{sub['id']}", a)
    d.pop("id"); d.pop("fuente", None)
    salida["clases"][cid] = d

if errores:
    print("\n".join(errores)); sys.exit(1)
(srd / "niveles.json").write_text(json.dumps(salida, ensure_ascii=False, separators=(",", ":")) + "\n")
print("datos/srd/niveles.json written:", sum(len(c["rasgos"]) for c in salida["clases"].values()), "class features,",
      sum(len(s["rasgos"]) for c in salida["clases"].values() for s in c["subclases"]), "subclass features")
