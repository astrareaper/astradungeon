# Parses the SRD 5.2.1 stat blocks ("Monsters A–Z" and "Animals") from the SRD text into monstruos_en.json:
# numbers and structure; texts stay in English (Spanish names and summaries are added by generar_monstruos.py).
# Run: python3 extraer_monstruos.py <srd.txt>   (the text extracted from SRD_CC_v5.2.1.pdf)
import sys, re, json
L = [re.sub(r"[ \t]+", " ", l.replace("\u0002", "")).rstrip() for l in open(sys.argv[1], encoding="utf-8").read().split("\n")]
inicio = next(i for i, l in enumerate(L) if l.strip() == "Monsters A–Z" and i > 20000)
pie = re.compile(r"^\s*\d{3} System Reference Document 5\.2\.1\s*$|^\s*System Reference Document 5\.2\.1 \d{3}\s*$")
L = [("" if pie.match(l) else l) for l in L]
ca_re = re.compile(r"^AC (\d+)(.*?) Initiative ([+−-]\d+) \((\d+)\)")
TAM = r"(Tiny|Small|Medium|Large|Huge|Gargantuan)"
tipo_re = re.compile(rf"^{TAM}( or {TAM})? (.+?), (.+)$")
bloques = [i for i in range(inicio, len(L)) if ca_re.match(L[i]) and tipo_re.match(L[i - 1].strip())]

def num(s): return int(s.replace("−", "-").replace(",", ""))
SECCIONES = {"Traits": "rasgos", "Actions": "acciones", "Bonus Actions": "adicionales", "Reactions": "reacciones", "Legendary Actions": "legendarias"}
PEQ = {"of", "the", "in", "and", "or", "to", "a", "an", "on", "per", "with", "from", "by", "at", "for"}
def es_entrada(l):
    m = re.match(r"^([A-Z][^.]{0,70}?)\. (.*)$", l) or re.match(r"^([A-Z][^.]{0,70}?)\.$", l)
    if not m: return None
    nombre = m.group(1)
    if ":" in nombre or nombre.count("(") != nombre.count(")"): return None
    sin_par = re.sub(r"\([^)]*\)", "", nombre).strip()
    palabras = sin_par.replace("–", " ").replace("-", " ").split()
    if not palabras or any(not (w[0].isupper() or w[0].isdigit() or w in PEQ) for w in palabras): return None
    return nombre, (m.group(2) if m.lastindex and m.lastindex >= 2 else "")

def ataque(texto):
    a = {}
    m = re.match(r"(Melee or Ranged|Melee|Ranged) Attack Roll: ([+−-]\d+), (.*?)\. Hit: (.*)", texto)
    if m:
        a["tipo"] = {"Melee": "cuerpo a cuerpo", "Ranged": "a distancia", "Melee or Ranged": "cuerpo a cuerpo o a distancia"}[m.group(1)]
        a["bono"] = num(m.group(2))
        r = m.group(3)
        if (x := re.search(r"reach (\d+) ft", r)): a["alcance"] = int(x.group(1))
        if (x := re.search(r"range (\d+)(?:/(\d+))? ft", r)): a["rango"] = [int(x.group(1))] + ([int(x.group(2))] if x.group(2) else [])
        a["dano"] = [{"media": int(d[0]), "dados": d[1].replace(" ", ""), "tipo": d[2].lower()} for d in re.findall(r"(\d+) \(([\dd +−–-]+)\) (\w+) damage", m.group(4))]
        if not a["dano"] and (x := re.match(r"(\d+) (\w+) damage", m.group(4))): a["dano"] = [{"media": int(x.group(1)), "dados": "", "tipo": x.group(2).lower()}]
        return a
    m = re.match(r"(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw: DC (\d+)", texto)
    if m:
        return {"salvacion": m.group(1)[:3].lower(), "cd": int(m.group(2)),
                "dano": [{"media": int(d[0]), "dados": d[1].replace(" ", ""), "tipo": d[2].lower()} for d in re.findall(r"(\d+) \(([\dd +−–-]+)\) (\w+) damage", texto)]}
    return None

monstruos = []
for k, i in enumerate(bloques):
    nombre = L[i - 2].strip()
    tm = tipo_re.match(L[i - 1].strip())
    fin = bloques[k + 1] - 2 if k + 1 < len(bloques) else len(L)
    cuerpo = [l.strip() for l in L[i:fin]]
    # a group heading right before the next block ("Animated Objects") isn't part of this one
    while cuerpo and cuerpo[-1] == "": cuerpo.pop()
    if k + 1 < len(bloques) and cuerpo and "." not in cuerpo[-1] and len(cuerpo[-1]) < 40 and (len(cuerpo) < 2 or cuerpo[-2].endswith((".", ")"))):
        cuerpo.pop()
    m = ca_re.match(cuerpo[0])
    mo = {"en": nombre, "tamano": tm.group(1) + (f" or {tm.group(3)}" if tm.group(3) else ""), "tipoEn": tm.group(4), "alineamientoEn": tm.group(5),
          "ca": int(m.group(1)), "caNota": m.group(2).strip(), "iniciativa": num(m.group(3)), "iniciativaFija": int(m.group(4))}
    j = 1
    def linea_completa(prefijo):
        global j
        if not cuerpo[j].startswith(prefijo): return None
        t = cuerpo[j]; j += 1
        while j < len(cuerpo) and cuerpo[j] and not re.match(r"^(HP|Speed|MOD|Str|Int|Skills|Senses|Languages|CR|Resistances|Immunities|Vulnerabilities|Gear|Traits|Actions|Bonus Actions|Reactions|Legendary Actions)\b", cuerpo[j]):
            t += " " + cuerpo[j]; j += 1
        return t[len(prefijo):].strip()
    hp = linea_completa("HP ")
    x = re.match(r"(\d+)(?: \((.+)\))?", hp)
    mo["pg"] = int(x.group(1)); mo["pgDados"] = (x.group(2) or "").replace(" ", "")
    vel = linea_completa("Speed ")
    mo["velocidad"] = {}
    for parte in vel.split(","):
        parte = parte.strip()
        if (x := re.match(r"(Fly|Swim|Climb|Burrow)? ?(\d+) ft\.?(?: \((hover)\))?", parte)):
            clave = {"Fly": "volar", "Swim": "nadar", "Climb": "trepar", "Burrow": "excavar", None: "caminar"}[x.group(1)]
            mo["velocidad"][clave] = int(x.group(2))
            if x.group(3): mo["velocidad"]["levitar"] = True
    car, sal = {}, {}
    while j < len(cuerpo) and not cuerpo[j].startswith("Str "): j += 1
    for l in cuerpo[j:j + 2]:
        for c, v, mod, s in re.findall(r"(Str|Dex|Con|Int|Wis|Cha) ?(\d+) ([+−-]\d+) ([+−-]?\d+)", l):  # the SRD has a couple of typos ("Con22", "2")
            k2 = {"Str": "fue", "Dex": "des", "Con": "con", "Int": "int", "Wis": "sab", "Cha": "car"}[c]
            car[k2] = int(v); sal[k2] = num(s)
    j += 2
    mo["car"] = car; mo["salvaciones"] = sal
    CAMPOS = [("Skills ", "habilidadesEn"), ("Resistances ", "resistenciasEn"), ("Vulnerabilities ", "vulnerabilidadesEn"), ("Immunities ", "inmunidadesEn"),
              ("Gear ", "equipoEn"), ("Senses ", "sentidosEn"), ("Languages ", "idiomasEn"), ("CR ", "vdEn")]
    while j < len(cuerpo):
        campo = next(((p, c) for p, c in CAMPOS if cuerpo[j].startswith(p)), None)
        if not campo:
            if cuerpo[j] == "": j += 1; continue
            break
        mo[campo[1]] = linea_completa(campo[0])
    x = re.match(r"([\d/]+) \((?:XP )?([\d,]+)(?: XP)?(?:, or ([\d,]+) in lair)?; PB \+(\d+)\)", mo.get("vdEn", ""))
    if x:
        mo["vd"] = x.group(1); mo["px"] = num(x.group(2)); mo["bonoComp"] = int(x.group(4))
        if x.group(3): mo["pxGuarida"] = num(x.group(3))
    if (x := re.search(r"Passive Perception (\d+)", mo.get("sentidosEn", ""))): mo["percepcionPasiva"] = int(x.group(1))
    # trait and action sections
    seccion, actual = None, None
    for l in cuerpo[j:]:
        if l in SECCIONES:
            seccion = SECCIONES[l]; mo.setdefault(seccion, []); actual = None; continue
        if not l or seccion is None: continue
        # a new entry starts only after a finished sentence ("…it has Advantage. on" lines are continuations)
        e = es_entrada(l) if not (actual and actual["texto"] and not actual["texto"].rstrip().endswith((".", ")", "”", '"'))) else None
        if e and e[0].startswith("Legendary Action Uses"):
            mo["legendariasIntro"] = l; actual = None; continue
        if e:
            actual = {"nombreEn": e[0], "texto": e[1]}
            mo[seccion].append(actual)
        elif actual:
            actual["texto"] = (actual["texto"] + " " + l).strip()
        elif seccion == "legendarias":
            mo.setdefault("legendariasIntro", "")
            mo["legendariasIntro"] = (mo["legendariasIntro"] + " " + l).strip()
    for s in SECCIONES.values():
        for a in mo.get(s, []):
            a["texto"] = re.sub(r"\s+", " ", a["texto"].replace("- ", "-")).strip()
            if (x := ataque(a["texto"])): a["ataque"] = x
            if (r := re.search(r"\((Recharge [\d–-]+|\d+/Day[^)]*)\)", a["nombreEn"])): a["usoEn"] = r.group(1)
    monstruos.append(mo)

json.dump(monstruos, open("monstruos_en.json", "w"), ensure_ascii=False, indent=1)
print(len(monstruos), "monstruos")
