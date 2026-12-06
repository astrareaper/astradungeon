# Builds datos/srd/monstruos.json from monstruos_en.json (extraer_monstruos.py) with the Spanish names and terms in
# nombres_es.py / acciones_es.py and, when present, the Spanish summaries in resumenes_es.py (phase 3c, in batches).
# Numbers and attacks are structured; trait/action texts stay as the SRD original (English) until a summary exists.
# Run from this folder: python3 generar_monstruos.py
import json, re, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from nombres_es import NOMBRES, COLORES, EDADES, TAMANOS, TIPOS, ETIQUETAS, ALINEAMIENTOS, DANOS, CONDICIONES, SENTIDOS, HABILIDADES
from acciones_es import ACCIONES, uso_es
try:
    from resumenes_es import RESUMENES  # { monster id: { "rasgos"|"acciones"|…: { English entry name: "resumen" } } }
except ImportError:
    RESUMENES = {}

AQUI = os.path.dirname(os.path.abspath(__file__))
datos = json.load(open(os.path.join(AQUI, "monstruos_en.json"), encoding="utf-8"))

def ident(en): return re.sub(r"[^a-z0-9]+", "_", en.lower().replace("’", "")).strip("_")

def nombre_es(en):
    if en in NOMBRES: return NOMBRES[en]
    m = re.match(r"(?:(Young|Adult|Ancient) )?(\w+) Dragon( Wyrmling)?$", en)
    if m and m.group(2) in COLORES:
        color = COLORES[m.group(2)]
        if m.group(3): return f"Cría de dragón {color}"
        return f"Dragón {color} {EDADES[m.group(1)]}"
    raise SystemExit(f"Falta el nombre en español de: {en}")

def tipo_es(t):
    m = re.match(r"Swarm of (Tiny) (\w+?)s?$", t)
    if m: return {"Beast": "Enjambre de bestias diminutas", "Undead": "Enjambre de muertos vivientes diminutos"}[m.group(2)]
    m = re.match(r"(\w+)(?: \((\w+)\))?$", t)
    base = TIPOS[m.group(1)]
    return base + (f" ({ETIQUETAS[m.group(2)]})" if m.group(2) else "")

def lista(texto, tabla):
    """'Poison, Psychic; Charmed, …' → (damage types, conditions) in Spanish; what isn't in the tables stays as text."""
    danos, conds, otros = [], [], []
    for parte in re.split(r"[;,]", texto or ""):
        p = parte.strip()
        if not p: continue
        k = p.lower()
        if k in DANOS: danos.append(DANOS[k])
        elif re.sub(r"\s*\(.*\)", "", k) in CONDICIONES: conds.append(CONDICIONES[re.sub(r"\s*\(.*\)", "", k)] + (" " + re.search(r"\(.*\)", p).group(0) if "(" in p else ""))
        else: otros.append(p)
    return danos, conds, otros

IDIOMAS = {"Common": "Común", "Draconic": "Dracónico", "Abyssal": "Abisal", "Infernal": "Infernal", "Giant": "Gigante", "Elvish": "Élfico",
           "Celestial": "Celestial", "Goblin": "Goblin", "Sylvan": "Silvano", "Primordial": "Primordial", "Deep Speech": "Habla profunda",
           "Undercommon": "Infracomún", "Druidic": "Druídico", "Thieves’ Cant": "Jerga de ladrones", "Gnoll": "Gnoll", "Sahuagin": "Sahuagin",
           "Otyugh": "Otyugh", "Worg": "Huargo", "Blink Dog": "Perro intermitente", "Dwarvish": "Enano", "Gnomish": "Gnomo", "Halfling": "Mediano",
           "Orc": "Orco"}
def idiomas_es(t):
    if not t or t == "None": return "Ninguno"
    t = t.replace("Understands commands given in any language but can’t speak", "entiende órdenes en cualquier idioma pero no puede hablar")
    t = re.sub(r"[Uu]nderstands ", "entiende ", t)
    t = re.sub(r" but can’t speak( them)?", " pero no puede hablar", t)
    t = re.sub(r"plus (one|two|three|five) other languages?", lambda m: "y " + {"one": "otro idioma", "two": "otros dos idiomas", "three": "otros tres idiomas", "five": "otros cinco idiomas"}[m.group(1)], t)
    t = re.sub(r"telepathy (\d+) ft\.", r"telepatía \1 pies", t)
    t = t.replace("(works only with creatures that understand Abyssal)", "(solo con criaturas que entienden abisal)")
    t = t.replace("(doesn’t allow the receiving creature to respond telepathically)", "(quien la recibe no puede responder por telepatía)")
    t = re.sub(r"\(can’t speak in (\w+) form\)", lambda m: f"(no puede hablar en forma de {dict(bear='oso', boar='jabalí', rat='rata', tiger='tigre', wolf='lobo').get(m.group(1), m.group(1))})", t)
    t = t.replace(" and ", " y ").replace("All", "Todos")
    for en, es in sorted(IDIOMAS.items(), key=lambda x: -len(x[0])): t = re.sub(rf"\b{re.escape(en)}\b", es, t)
    for en, es in {"Ignan": "ígneo", "Aquan": "acuano", "Auran": "aurano", "Terran": "terrano"}.items(): t = t.replace(en, es)
    return t[0].upper() + t[1:]

def sentidos_es(t):
    res = []
    for en, es in SENTIDOS.items():
        for m in re.finditer(rf"{en} (\d+)( ft\.)?", t or ""):
            if en != "Passive Perception": res.append({"tipo": es, "pies": int(m.group(1))})
    return res

def habilidades_es(t):
    return {HABILIDADES[m.group(1)]: int(m.group(2).replace("−", "-")) for m in re.finditer(r"([A-Z][a-z]+(?: [A-Za-z]+)*?) ([+−-]\d+)", t or "") if m.group(1) in HABILIDADES}

def entrada(a, mid, seccion):
    base = re.sub(r"\s*\(.*\)", "", a["nombreEn"]).strip()
    uso = re.search(r"\((.*)\)", a["nombreEn"])
    nombre = ACCIONES.get(base) or base
    e = {"nombre": nombre + (f" ({uso_es(uso.group(1))})" if uso else ""), "nombreEn": a["nombreEn"], "texto": a["texto"]}
    if (r := RESUMENES.get(mid, {}).get(seccion, {}).get(a["nombreEn"])): e["resumen"] = r
    if "ataque" in a:
        at = dict(a["ataque"])
        at["dano"] = [{**d, "tipo": DANOS.get(d["tipo"], d["tipo"]), "dados": d["dados"].replace("–", "-").replace("−", "-")} for d in at.get("dano", [])]
        if "salvacion" in at: at["salvacion"] = {"str": "fue", "dex": "des", "con": "con", "int": "int", "wis": "sab", "cha": "car"}[at["salvacion"]]
        e["ataque"] = at
    return e

monstruos = []
for m in datos:
    mid = ident(m["en"])
    tam = " o ".join(TAMANOS[t] for t in m["tamano"].split(" or "))
    resist, _, resist_otro = lista(m.get("resistenciasEn"), DANOS)
    vuln, _, _ = lista(m.get("vulnerabilidadesEn"), DANOS)
    inm, inm_cond, inm_otro = lista(m.get("inmunidadesEn"), DANOS)
    x = {
        "id": mid, "nombre": nombre_es(m["en"]), "en": m["en"], "tamano": tam, "tipo": tipo_es(m["tipoEn"]),
        "alineamiento": ALINEAMIENTOS.get(m["alineamientoEn"], m["alineamientoEn"]),
        "ca": m["ca"], "iniciativa": m["iniciativa"], "pg": m["pg"], "pgDados": m["pgDados"].replace("−", "-").replace("–", "-"), "velocidad": m["velocidad"],
        "car": m["car"], "salvaciones": m["salvaciones"], "habilidades": habilidades_es(m.get("habilidadesEn")),
        "resistencias": resist, "vulnerabilidades": vuln, "inmunidades": inm, "inmunidadesCondicion": inm_cond,
        "sentidos": sentidos_es(m.get("sentidosEn")), "percepcionPasiva": m.get("percepcionPasiva", 10),
        "idiomas": idiomas_es(m.get("idiomasEn")), "vd": m["vd"], "px": m["px"], "bonoComp": m["bonoComp"],
    }
    if m.get("pxGuarida"): x["pxGuarida"] = m["pxGuarida"]
    otros = resist_otro + inm_otro
    otros = [o.replace("Damage type chosen for the Draconic Origin trait below", "el tipo de daño elegido en su rasgo Origen dracónico") for o in otros]
    if otros: x["notasDefensa"] = otros  # unusual entries (e.g. "Damage type chosen for the Draconic Origin trait")
    if m.get("equipoEn"): x["equipoEn"] = m["equipoEn"]
    for s in ("rasgos", "acciones", "adicionales", "reacciones", "legendarias"):
        if m.get(s): x[s] = [entrada(a, mid, s) for a in m[s]]
    if m.get("legendariasIntro"):
        u = re.search(r"Legendary Action Uses: (\d+)(?: \((\d+) in Lair\))?", m["legendariasIntro"])
        x["accionesLegendarias"] = {"usos": int(u.group(1)), **({"usosGuarida": int(u.group(2))} if u.group(2) else {})} if u else None
        x["legendariasIntro"] = (f"Usos de acción legendaria: {u.group(1)}" + (f" ({u.group(2)} en su guarida)" if u.group(2) else "") +
            ". Justo después del turno de otra criatura puede gastar un uso para realizar una de estas acciones; recupera todos los usos al empezar su turno.") if u else m["legendariasIntro"]
    monstruos.append(x)

ids = [m["id"] for m in monstruos]
assert len(ids) == len(set(ids)), "ids repetidos"
VD = {"0": 0, "1/8": 0.125, "1/4": 0.25, "1/2": 0.5}
monstruos.sort(key=lambda m: m["nombre"])
salida = os.path.join(AQUI, "..", "..", "datos", "srd", "monstruos.json")
json.dump({"fuente": "SRD 5.2.1 (CC-BY-4.0)", "monstruos": monstruos}, open(salida, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
sin_es = sorted({a["nombreEn"] for m in monstruos for s in ("rasgos", "acciones", "adicionales", "reacciones", "legendarias") for a in m.get(s, []) if a["nombre"] == re.sub(r"\s*\(.*\)", "", a["nombreEn"]).strip() and a["nombre"] not in ACCIONES.values()})
print(f"{len(monstruos)} monstruos → datos/srd/monstruos.json ({os.path.getsize(salida) // 1024} KB); acciones sin nombre en español: {len(sin_es)}")
if sin_es: print(sin_es[:20])
