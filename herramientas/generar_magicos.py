# Builds datos/srd/magicos.json: the SRD 5.2.1 magic items with Spanish name and our own short summary
# (herramientas/magicos/a_n.py, o_z.py), rarity, attunement, slot, possible base weapons/armor, effects,
# charges and a suggested price by rarity (SRD values; consumables half, except spell scrolls).
# herramientas/magicos/srd_en.json is the English text parsed from the SRD PDF by magicos/extraer_srd.py.
import json, re, pathlib, sys, unicodedata
RAIZ = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "herramientas"))
from magicos.a_n import OBJETOS as A
from magicos.o_z import OBJETOS as B

en = {x["en"]: x for x in json.loads((RAIZ / "herramientas/magicos/srd_en.json").read_text(encoding="utf-8"))}
equipo = json.loads((RAIZ / "datos/srd/equipo.json").read_text(encoding="utf-8"))
armas = {a["en"].lower(): a for a in equipo["armas"]}
armaduras = {a["en"].lower(): a for a in equipo["armaduras"]}

RAREZA = {"Common": "común", "Uncommon": "poco común", "Rare": "rara", "Very Rare": "muy rara", "Legendary": "legendaria", "Artifact": "artefacto", "Varies": "variable"}
PRECIO = {"Common": 100, "Uncommon": 400, "Rare": 4000, "Very Rare": 40000, "Legendary": 200000}
CATEGORIA = {"Wondrous Item": "maravilloso", "Armor": "armadura", "Weapon": "arma", "Potion": "poción", "Ring": "anillo",
             "Rod": "vara", "Scroll": "pergamino", "Staff": "bastón", "Wand": "varita"}
CLASES = {"Bard": "bardo", "Cleric": "clérigo", "Druid": "druida", "Paladin": "paladín", "Sorcerer": "hechicero", "Warlock": "brujo",
          "Wizard": "mago", "Spellcaster": "lanzador de conjuros", "Dwarf": "enano"}
RANURAS = [(r"Amulet|Necklace|Periapt|Medallion|Brooch|Scarab|Talisman", "cuello"), (r"Cloak|Cape|Mantle|Wings", "capa"),
           (r"Boots|Slippers", "botas"), (r"Gloves|Gauntlets", "guantes"), (r"Bracers", "brazales"), (r"Belt", "cinturon"),
           (r"Helm|Hat|Circlet|Headband|Goggles|Eyes", "cabeza"), (r"Robe", "ropa")]

def slug(t):
    t = unicodedata.normalize("NFKD", t).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "_", t).strip("_")

def bases(categoria, parentesis):
    p = (parentesis or "").lower()
    if categoria == "arma":
        if "any ammunition" in p: return ["flechas", "virotes", "balas_de_honda", "balas_de_fuego", "agujas"]
        if "any melee" in p: return [a["id"] for a in equipo["armas"] if a["alcance"] == "cuerpo a cuerpo"]
        if "any simple or martial" in p: return [a["id"] for a in equipo["armas"]]
        nombres = [x.strip() for x in re.split(r",| or ", p) if x.strip()]
        return [armas[n]["id"] for n in nombres if n in armas] or [a["id"] for a in equipo["armas"]]
    if categoria == "armadura":
        if "shield" in p: return ["escudo"]
        todas = [a for a in equipo["armaduras"] if a["categoria"] != "escudo"]
        if p.startswith("any"):
            cats = [c for c, k in (("ligera", "light"), ("media", "medium"), ("pesada", "heavy")) if k in p]
            res = [a["id"] for a in todas if a["categoria"] in cats]
            if "except hide" in p: res = [x for x in res if armaduras.get("hide armor", {}).get("id") != x]
            return res
        nombres = [x.strip() for x in re.split(r",| or ", p) if x.strip()]
        res = []
        for n in nombres:
            n = n if n in armaduras else n + " armor" if n + " armor" in armaduras else n
            if n in armaduras: res.append(armaduras[n]["id"])
            elif n == "chain shirt" and "chain shirt" in armaduras: res.append(armaduras[n]["id"])
        return res
    return []

def ficha(en_nombre, nombre, resumen, extra, variante=None):
    x = en[en_nombre]
    tipo = x["tipo"]
    cat_en = next(k for k in CATEGORIA if tipo.startswith(k))
    categoria = CATEGORIA[cat_en]
    m = re.match(re.escape(cat_en) + r"\s*\(([^)]*)\)", tipo)
    parentesis = m.group(1) if m else ""
    rareza_en = variante[1] if variante else next((r for r in ["Very Rare", "Uncommon", "Common", "Rare", "Legendary", "Artifact", "Varies"] if r in tipo), "Varies")
    sinto = re.search(r"Requires Attunement(?: by (?:a |an )?([^)]*))?", tipo)
    por = None
    if sinto and sinto.group(1):
        por = ", ".join(CLASES.get(c.strip(), c.strip()) for c in re.split(r",| or ", sinto.group(1).replace("a Creature Attuned to a Belt of Dwarvenkind", "")) if c.strip())
    if "ranura" in extra: ranura = extra["ranura"]
    elif categoria == "armadura": ranura = "mano" if "Shield" in parentesis else "cuerpo"
    elif categoria in ("arma", "bastón", "vara", "varita"): ranura = "mano"
    elif categoria == "anillo": ranura = "anillo"
    elif categoria == "maravilloso": ranura = next((r for pat, r in RANURAS if re.search(pat, en_nombre)), None)
    else: ranura = None
    consumible = extra.get("consumible", categoria in ("poción", "pergamino"))
    if categoria == "arma" and "Ammunition" in parentesis: ranura, consumible = None, True
    precio = PRECIO.get(rareza_en)
    if precio and consumible and en_nombre != "Spell Scroll": precio //= 2
    lote = 10 if "Ammunition" in parentesis else None
    sufijo = f" {variante[0]}" if variante else ""
    o = {
        "id": "m_" + slug(en_nombre.split(",")[0] + sufijo),
        "nombre": nombre + sufijo, "en": en_nombre, "tipo": "magico", "categoria": categoria,
        "rareza": RAREZA[rareza_en], "sintonizacion": bool(sinto), "sintonizacionPor": por,
        "ranura": ranura, "bases": bases(categoria, parentesis) if categoria in ("arma", "armadura") else [],
        "resumen": variante[3] if variante and len(variante) > 3 else resumen,
        "efectos": (variante[2] if variante else []) or extra.get("efectos", []),
        "cargas": cargas(extra.get("cargas"), x["texto"]), "consumible": consumible or None,
        "costo": f"{precio:,} PO".replace(",", ".") if precio else None,
        "precio": (precio / lote if lote else precio) if precio else None, "lote": lote,
        "peso": extra.get("peso"), "textoOriginal": x["texto"],
    }
    return {k: v for k, v in o.items() if v not in (None, [], False) or k in ("sintonizacion",)}

# Charges: what the item regains at dawn, read from the SRD text ("regain(s) 1d6 + 1 expended charges daily at dawn",
# "regains 1 expended charge", "regains all expended charges"): recupera = "1d6+1" | "1" | "todas".
def cargas(c, texto):
    if not c: return None
    c = dict(c)
    m = re.search(r"regains? (all|\d+d\d+(?: ?\+ ?\d+)?|\d+) expended charges? daily at dawn", texto)
    if re.search(r"(crumbles|destroyed)[^.]*last charge|last charge[^.]*(crumbles|destroyed)", texto): c["agota"] = True
    if m:
        c["recarga"] = "amanecer"
        c["recupera"] = "todas" if m.group(1) == "all" else m.group(1).replace(" ", "")
    return c

objetos, vistos = [], set()
for en_nombre, nombre, resumen, extra in A + B:
    if en_nombre not in en: raise SystemExit(f"no está en el SRD: {en_nombre}")
    vistos.add(en_nombre)
    if extra.get("variantes"):
        for v in extra["variantes"]: objetos.append(ficha(en_nombre, nombre, resumen, extra, v))
        if en_nombre == "Potions of Healing":  # the plain potion is adventuring gear (pocion_de_curacion)
            pass
    else:
        objetos.append(ficha(en_nombre, nombre, resumen, extra))
faltan = sorted(set(en) - vistos)
if faltan: raise SystemExit("sin traducir: " + ", ".join(faltan))
ids = [o["id"] for o in objetos]
assert len(ids) == len(set(ids)), "ids repetidos"
(RAIZ / "datos/srd/magicos.json").write_text(json.dumps({"fuente": "SRD 5.2.1 (CC-BY-4.0). Nombres y resúmenes en español adaptados por AstraDungeon; texto original en inglés.", "objetos": objetos}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
print(f"{len(objetos)} objetos mágicos ({len(vistos)} del SRD)")
