# Parses "Magic Items A–Z" from the SRD text into magicos_en.json (name, type line, text).
import sys, re, json
L = [l.rstrip() for l in open(sys.argv[1], encoding="utf-8").read().split("\n")[18890:23191]]
tipo_re = re.compile(r"^(Wondrous Item[,( ]|Armor \(|Weapon \(|Potion,|Ring,|Rod,|Scroll,|Staff[,( ]|Wand[,( ])")
rar = re.compile(r"(Common|Uncommon|Rare|Very Rare|Legendary|Artifact|Varies)")
idx = []
for i, l in enumerate(L):
    if i and tipo_re.match(l):
        prev = L[i - 1].strip()
        if prev and len(prev) < 60 and not prev.endswith((".", ":", ",")):
            idx.append(i)
items = []
for k, i in enumerate(idx):
    nombre = L[i - 1].strip()
    if nombre[0].islower(): nombre = L[i - 2].strip() + " " + nombre
    tipo = L[i].strip(); j = i + 1
    while not rar.search(tipo) or tipo.endswith((",", "Very")) or tipo.count("(") > tipo.count(")"):
        tipo += " " + L[j].strip(); j += 1
    while L[j].strip().startswith(("or ", "(Requires", "Rare (", "Legendary (")):
        tipo += " " + L[j].strip(); j += 1
    fin = (idx[k + 1] - 1) if k + 1 < len(idx) else len(L)
    if k + 1 < len(idx) and L[idx[k + 1] - 1].strip()[0].islower(): fin -= 1
    texto = " ".join(" ".join(x.strip() for x in L[j:fin]).split()).replace("\u0002", "")
    if nombre[0].isdigit(): continue
    texto = re.sub(r"\s*\d{3} System Reference Document 5\.2\.1\s*", " ", texto)
    items.append({"en": nombre, "tipo": " ".join(tipo.split()), "texto": texto})
json.dump(items, open("magicos_en.json", "w"), ensure_ascii=False, indent=1)
print(len(items))
