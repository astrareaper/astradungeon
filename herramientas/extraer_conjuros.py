# Spell parser v3: find each spell name's position with pdfplumber (by font), then extract
# the text between one name and the next column by column with pdftotext crops (reliable order).
import pdfplumber, re, json, sys, subprocess
src, out_path = sys.argv[1], sys.argv[2]
pdf = pdfplumber.open(src)
TOP, BOTTOM = 30, None
HEAD = re.compile(r"^(?:Level (\d) (\w+)|(\w+) Cantrip) \((.*)\)$")

marks = []  # (pageIndex, col, top, name)
W = pdf.pages[106].width; H = pdf.pages[106].height; BOTTOM = H - 45; MID = W / 2
for pno in range(106, 175):
    page = pdf.pages[pno]
    for col, (x0, x1) in enumerate(((0, MID), (MID, W))):
        region = page.crop((x0, TOP, x1, BOTTOM))
        rows = []
        for ch in sorted(region.chars, key=lambda c: (c["top"], c["x0"])):
            sc = "SC700" in ch["fontname"]
            if ("GillSans-SemiBold" in ch["fontname"] and ch["size"] >= 11.5) or sc:
                if rows and abs(rows[-1][0] - ch["top"]) <= 4:
                    rows[-1][1].append(ch)
                else:
                    rows.append([ch["top"], [ch]])
        for top, chs in rows:
            chs.sort(key=lambda c: c["x0"])
            text = "".join(c["text"] for c in chs).strip()
            if any("SC700" in c["fontname"] for c in chs):
                text = re.sub(r"’S\b", "’s", text.title()).replace(" Of ", " of ").replace(" And ", " and ").replace(" The ", " the ")
            if text and text.replace(" ", "") != "SpellDescriptions":
                marks.append((pno, col, top - 4, text))
marks.append((175, 0, TOP, "__END__"))

def crop(pno, col, y0, y1):
    x0 = 0 if col == 0 else MID
    r = subprocess.run(["pdftotext", "-f", str(pno + 1), "-l", str(pno + 1), "-x", str(int(x0)), "-y", str(int(y0)),
                        "-W", str(int(MID)), "-H", str(max(1, int(y1 - y0))), src, "-"], capture_output=True, text=True)
    return r.stdout.replace("\f", "")

out = []
for i in range(len(marks) - 1):
    p, c, t, name = marks[i]
    p2, c2, t2, _ = marks[i + 1]
    parts = []
    cp, cc, ct = p, c, t
    while True:
        last = (cp, cc) == (p2, c2)
        parts.append(crop(cp, cc, ct, t2 if last else BOTTOM))
        if last: break
        cc += 1
        if cc == 2: cc, cp = 0, cp + 1
        ct = TOP
    text = "\n".join(parts)
    lines = [l.strip() for l in text.split("\n")]
    lines = [l for l in lines if l and l != "System Reference Document 5.2.1" and not re.fullmatch(r"\d{2,3}", l)]
    if lines and lines[0] == name: lines = lines[1:]
    head = ""
    while lines and not HEAD.match(head):
        head = (head + " " + lines.pop(0)).strip()
        if len(head) > 120: break
    m = HEAD.match(head)
    if not m:
        continue  # not a spell (e.g. stat block titles inside a spell)
    meta, body = {}, []
    last, done = None, False
    for l in lines:
        mm = re.match(r"^(Casting Time|Range|Components?|Duration): ?(.*)$", l)
        if not done and mm:
            last = mm.group(1).replace("Component", "Components").replace("Componentss", "Components")
            meta[last] = mm.group(2)
            if last == "Duration": done = True
        elif not done and last:
            meta[last] += " " + l
        elif done and not body and last == "Duration" and l[:1].islower():
            meta[last] += " " + l
        else:
            body.append(l)
    # join wrapped lines; keep paragraph breaks before run-in headings (Capitalized words ending with a period)
    paras, buf = [], ""
    for l in body:
        if buf and re.match(r"^(?:[A-Z][\w’'-]*(?: [\w’'-]+){0,5})\. ", l) and buf.endswith((".", ":", "”")):
            paras.append(buf); buf = l
        elif buf.endswith("-") and l[:1].islower():
            buf = buf[:-1] + l
        else:
            buf = (buf + " " + l).strip()
    if buf: paras.append(buf)
    ct_ = meta.get("Casting Time", ""); dur = meta.get("Duration", "")
    out.append({"name": name, "level": int(m.group(1)) if m.group(1) else 0, "school": m.group(2) or m.group(3),
                "classes": [x.strip() for x in m.group(4).split(",")], "castingTime": ct_, "range": meta.get("Range", ""),
                "components": meta.get("Components", ""), "duration": dur, "ritual": "Ritual" in ct_,
                "concentration": dur.startswith("Concentration"), "text": "\n".join(paras)})

# stat blocks embedded in spells (e.g. Draconic Spirit) end up appended to the spell before them, which is fine.
json.dump(out, open(out_path, "w"), ensure_ascii=False, indent=1)
print(len(out), "spells;", sum(1 for s in out if s["level"] == 0), "cantrips;", sum(1 for s in out if s["level"] == 1), "level 1")
