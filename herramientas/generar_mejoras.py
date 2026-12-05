# Adds `mejora` (casting with a higher-level slot / cantrip upgrade) to datos/srd/conjuros.json, in Spanish and
# structured so the sheet can show the effect at each slot level or character level.
#   mejora = { texto, porNivel?: { dados, que, sobre }, extra?: { que, sobre }, trucos?: [d1, d5, d11, d17] }
#   porNivel: dice added per slot level above `sobre` (que: "daño" | "curación" | "PG temporales" | "PG");
#   extra: one more `que` (objetivo, dardo, rayo…) per slot level above `sobre`;
#   trucos: the cantrip's value at character levels 1, 5, 11 and 17.
# Common English patterns are translated automatically; the rest are written by hand in MANUAL (our own words).
import json, re, pathlib

RAIZ = pathlib.Path(__file__).resolve().parent.parent
RUTA = RAIZ / "datos/srd/conjuros.json"

MANUAL = {
 "aid": ("Los PG de cada objetivo suben 5 más por cada nivel por encima de 2.", {"porNivel": {"dados": "5", "que": "PG máximos", "sobre": 2}}),
 "animal-messenger": ("La duración sube 48 horas por cada nivel por encima de 2.", {}),
 "animate-dead": ("Animas o recuperas el control de dos muertos vivientes más por cada nivel por encima de 3 (cada uno de un cadáver o montón de huesos distinto).", {}),
 "animate-objects": ("El daño del Golpe sube 1d4 (Mediano o menor), 1d6 (Grande) o 1d12 (Enorme) por cada nivel por encima de 5.", {}),
 "arcane-hand": ("El Puño cerrado hace 2d8 más y la Mano atenazadora 2d6 más por cada nivel por encima de 5.", {}),
 "bestow-curse": ("Con espacio de nivel 4, la concentración dura hasta 10 minutos; con nivel 5 o más no requiere concentración y dura 8 horas (5–6), 24 horas (7–8) o hasta que se disipe (9).", {}),
 "chain-lightning": ("Un rayo más salta a otro objetivo por cada nivel por encima de 6.", {"extra": {"que": "rayo", "sobre": 6}}),
 "chromatic-orb": ("El daño sube 1d8 por cada nivel por encima de 1. El orbe puede saltar tantas veces como el nivel del espacio (cada criatura solo una vez).", {"porNivel": {"dados": "1d8", "que": "daño", "sobre": 1}}),
 "conjure-celestial": ("La curación y el daño suben 1d12 por cada nivel por encima de 7.", {"porNivel": {"dados": "1d12", "que": "curación y daño", "sobre": 7}}),
 "confusion": ("El radio de la esfera crece 5 pies por cada nivel por encima de 4.", {}),
 "create-or-destroy-water": ("Creas o destruyes 10 galones más, o el cubo crece 5 pies, por cada nivel por encima de 1.", {}),
 "create-undead": ("Nivel 7: cuatro necrófagos. Nivel 8: cinco necrófagos o dos ghasts o tumularios. Nivel 9: seis necrófagos, tres ghasts o tumularios, o dos momias.", {}),
 "creation": ("El cubo crece 5 pies por cada nivel por encima de 5.", {}),
 "dispel-magic": ("Terminas automáticamente un conjuro del objetivo si su nivel es igual o menor que el del espacio que usas.", {}),
 "dominate-beast": ("La concentración dura más: nivel 5 (hasta 10 minutos), 6 (hasta 1 hora) o 7+ (hasta 8 horas).", {}),
 "dominate-monster": ("Con espacio de nivel 9, la concentración dura hasta 8 horas.", {}),
 "dominate-person": ("La concentración dura más: nivel 6 (hasta 10 minutos), 7 (hasta 1 hora) u 8+ (hasta 8 horas).", {}),
 "eldritch-blast": ("Dos rayos a nivel 5, tres a nivel 11 y cuatro a nivel 17; cada uno con su tirada de ataque, al mismo objetivo o a otros.", {"trucos": ["1 rayo", "2 rayos", "3 rayos", "4 rayos"]}),
 "enhance-ability": ("Un objetivo más por cada nivel por encima de 2 (cada uno puede recibir una característica distinta).", {"extra": {"que": "objetivo", "sobre": 2}}),
 "etherealness": ("Hasta tres criaturas voluntarias más (incluido tú) por cada nivel por encima de 7; deben estar a 10 pies.", {}),
 "false-life": ("Ganas 5 PG temporales más por cada nivel por encima de 1.", {"porNivel": {"dados": "5", "que": "PG temporales", "sobre": 1}}),
 "find-steed": ("El perfil de la criatura usa el nivel del espacio como nivel del conjuro.", {}),
 "fog-cloud": ("El radio de la niebla crece 20 pies por cada nivel por encima de 1.", {}),
 "geas": ("Con espacio de nivel 7 u 8 dura 365 días; con nivel 9, hasta que lo termine uno de los conjuros indicados.", {}),
 "giant-insect": ("El perfil de la criatura usa el nivel del espacio como nivel del conjuro.", {}),
 "globe-of-invulnerability": ("La barrera bloquea conjuros de un nivel más por cada nivel por encima de 6.", {}),
 "glyph-of-warding": ("La runa explosiva hace 1d8 más por cada nivel por encima de 3; un glifo de conjuro puede guardar un conjuro de hasta el nivel del espacio.", {"porNivel": {"dados": "1d8", "que": "daño", "sobre": 3}}),
 "heal": ("La curación sube 10 por cada nivel por encima de 6.", {"porNivel": {"dados": "10", "que": "curación", "sobre": 6}}),
 "hex": ("La concentración dura más: nivel 2 (hasta 4 horas), 3–4 (hasta 8 horas) o 5+ (24 horas).", {}),
 "hunters-mark": ("La concentración dura más: nivel 3–4 (hasta 8 horas) o 5+ (hasta 24 horas).", {}),
 "magic-circle": ("La duración sube 1 hora por cada nivel por encima de 3.", {}),
 "magic-missile": ("Un dardo más por cada nivel por encima de 1.", {"extra": {"que": "dardo", "sobre": 1}}),
 "magic-weapon": ("El bono sube a +2 con espacio de nivel 3–5 y a +3 con nivel 6 o más.", {}),
 "major-image": ("Con espacio de nivel 4 o más dura hasta que se disipe, sin concentración.", {}),
 "mass-suggestion": ("Dura más con espacio de nivel 7 (10 días), 8 (30 días) o 9 (366 días).", {}),
 "modify-memory": ("Puedes alterar recuerdos de hace hasta 7 días (nivel 6), 30 días (nivel 7), 365 días (nivel 8) o de cualquier momento (nivel 9).", {}),
 "planar-binding": ("Dura más con espacio de nivel 6 (10 días), 7 (30 días), 8 (180 días) o 9 (366 días).", {}),
 "private-sanctum": ("El cubo puede crecer 100 pies por cada nivel por encima de 4.", {}),
 "scorching-ray": ("Un rayo más por cada nivel por encima de 2.", {"extra": {"que": "rayo", "sobre": 2}}),
 "shillelagh": ("El dado de daño cambia a nivel 5 (d10), 11 (d12) y 17 (2d6).", {"trucos": ["1d8", "1d10", "1d12", "2d6"]}),
 "spare-the-dying": ("El alcance se duplica a nivel 5 (30 pies), 11 (60 pies) y 17 (120 pies).", {"trucos": ["15 pies", "30 pies", "60 pies", "120 pies"]}),
 "summon-dragon": ("El perfil de la criatura usa el nivel del espacio como nivel del conjuro.", {}),
 "true-strike": ("Daño radiante extra a nivel 5 (1d6), 11 (2d6) y 17 (3d6).", {"trucos": ["—", "+1d6 radiante", "+2d6 radiante", "+3d6 radiante"]}),
 "wall-of-ice": ("El daño al aparecer sube 2d6 y el del aire helado 1d6 por cada nivel por encima de 6.", {}),
 "animal-friendship": ("Una bestia más por cada nivel por encima de 1.", {"extra": {"que": "bestia", "sobre": 1}}),
 "hold-person": ("Un humanoide más por cada nivel por encima de 2.", {"extra": {"que": "humanoide", "sobre": 2}}),
 "command": ("Una criatura más por cada nivel por encima de 1.", {"extra": {"que": "objetivo", "sobre": 1}}),
 "flame-strike": ("El daño de fuego y el radiante suben 1d6 cada uno por cada nivel por encima de 5.", {"porNivel": {"dados": "1d6", "que": "daño de fuego y radiante", "sobre": 5}}),
}

def dados_nivel(texto, que):
    return texto

def traducir(cid, nivel, tipo, en):
    if cid in MANUAL:
        t, datos = MANUAL[cid]
        return {"texto": t, **datos}
    if tipo == "Cantr":
        m = re.match(r"^The damage increases by (\d+d\d+) when you reach levels 5 \((\d+d\d+)\), 11 \((\d+d\d+)\), and 17 \((\d+d\d+)\)\.$", en)
        if m:
            d1, d5, d11, d17 = m.groups()
            return {"texto": f"El daño sube a nivel 5 ({d5}), 11 ({d11}) y 17 ({d17}).", "trucos": [d1, d5, d11, d17]}
    m = re.match(r"^(?:The|All the|Both types of|The base|The initial|The Cold|The Bludgeoning|The damage \(both initial and later\)|The)\s*(?:damage)?\s*(?:\(both initial and later\) )?increases? by (\d+d\d+) for (?:each|every) (?:spell )?slot level above (\d)\.$", en)
    if not m:
        m = re.match(r"^(?:The |All the |Both types of |The base |The initial |The Cold |The Bludgeoning )?damage(?: \(both initial and later\))? increases? by (\d+d\d+) for (?:each|every) (?:spell )?slot level above (\d)\.$", en)
    if m:
        d, n = m.groups()
        return {"texto": f"El daño sube {d} por cada nivel por encima de {n}.", "porNivel": {"dados": d, "que": "daño", "sobre": int(n)}}
    m = re.match(r"^The healing increases by (\d+d\d+) for each spell slot level above (\d)\.$", en)
    if m:
        d, n = m.groups()
        return {"texto": f"La curación sube {d} por cada nivel por encima de {n}.", "porNivel": {"dados": d, "que": "curación", "sobre": int(n)}}
    m = re.match(r"^You can target one additional creature for each spell slot level above (\d)\.$", en)
    if m:
        n = m.group(1)
        return {"texto": f"Un objetivo más por cada nivel por encima de {n}.", "extra": {"que": "objetivo", "sobre": int(n)}}
    return None

datos = json.loads(RUTA.read_text(encoding="utf-8"))
faltan = []
n = 0
for c in datos["conjuros"]:
    c.pop("mejora", None)
    m = re.search(r"(Using a Higher-Level Spell Slot|Cantrip Upgrade)\.\s*(.*)", c["textoOriginal"], re.S)
    if not m: continue
    en = " ".join(m.group(2).split())
    # the paragraph ends at the first blank line in the original; keep only its first sentence block
    mej = traducir(c["id"], c["nivel"], m.group(1)[:5], en)
    if not mej:
        faltan.append(f"{c['id']}: {en}")
        continue
    c["mejora"] = mej
    n += 1
RUTA.write_text(json.dumps(datos, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
print(f"{n} conjuros con mejora")
if faltan:
    print("SIN TRADUCIR:\n" + "\n".join(faltan))
    raise SystemExit(1)
