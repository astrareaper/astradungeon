# End-to-end test of the whole player/DM flow in headless Chromium, with Firebase replaced by in-memory stand-ins.
# Usage: python3 pruebas/simulacion/prueba_flujo.py   (from the repo root)
import http.server, threading, socketserver, os, sys, re, functools
from playwright.sync_api import sync_playwright

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SIM = os.path.dirname(os.path.abspath(__file__))
Handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=RAIZ)
Handler.log_message = lambda *a: None
srv = socketserver.TCPServer(("127.0.0.1", 0), Handler); puerto = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{puerto}/index.html"
errores, pasos = [], []

def paso(t): pasos.append(t); print("·", t, flush=True)

with sync_playwright() as p:
    nav = p.chromium.launch(executable_path="/opt/pw-browsers/chromium-1243/chrome-linux64/chrome")
    pag = nav.new_page(viewport={"width": 420, "height": 900})
    pag.on("pageerror", lambda e: errores.append(f"pageerror: {e}"))
    pag.on("console", lambda m: m.type == "error" and "ERR_FAILED" not in m.text and errores.append(f"console: {m.text}"))
    pag.on("dialog", lambda d: d.accept())
    def stub(route):
        nombre = route.request.url.split("/")[-1]
        route.fulfill(path=os.path.join(SIM, nombre), content_type="application/javascript")
    pag.route("https://www.gstatic.com/**", stub)
    pag.route("https://fonts.googleapis.com/**", lambda r: r.abort())
    pag.route("https://fonts.gstatic.com/**", lambda r: r.abort())

    pag.goto(URL)
    pag.click("#entrar"); paso("sign-in")
    pag.fill("input[name=nombre]", "Erik"); pag.click("#form-bienvenida button[type=submit]")
    pag.wait_for_selector("text=Mis personajes"); paso("welcome → player home")

    # ---- builder with survey
    pag.click("text=+ Crear personaje"); pag.click("#con-encuesta")
    for i in range(8):
        pag.locator(".respuesta").first.click()
    pag.wait_for_selector("text=Tus clases recomendadas"); paso("survey → results")
    pag.screenshot(path="/tmp/ad_resultados.png", full_page=True)
    pag.locator("[data-clase]").first.click()
    pag.wait_for_selector("text=Elige tu especie")
    pag.locator("[data-especie='elfo']").click(); pag.click("#seguir"); paso("species")
    pag.locator("[data-trasfondo]").first.click()
    pag.wait_for_selector(".resumen-vivo"); paso("review screen")
    pag.click("#tirar"); pag.wait_for_selector(".resumen-vivo")
    pag.screenshot(path="/tmp/ad_revision.png", full_page=True)
    pag.click("#seguir")
    pag.fill("input[name=nombre]", "Thalia"); pag.fill("textarea[name=trasfondo]", "Creció en el bosque.")
    pag.click("#form-detalles button[type=submit]")
    pag.wait_for_selector(".hoja-cabecera"); paso("saved → sheet")
    for t in ["combate", "rasgos", "inventario", "historia", "estadisticas"]:
        pag.click(f"[data-pestana={t}]")
    if pag.locator("[data-pestana=conjuros]").count(): pag.click("[data-pestana=conjuros]")
    pag.screenshot(path="/tmp/ad_hoja.png", full_page=True)
    personaje_url = pag.url

    # ---- in-play: damage, heal, spend a slot or use, rests
    antes = pag.inner_text(".vida-texto strong")
    pag.fill("#cantidad-pg", "3"); pag.click(".ajuste-pg[data-pg='-1']")
    despues = pag.inner_text(".vida-texto strong")
    if antes == despues: errores.append(f"HP did not change: {antes}")
    if pag.locator("[data-pestana=conjuros]").count():
        pag.click("[data-pestana=conjuros]")
        n0 = pag.locator("[data-gastar^='espacio'].disponible").count()
        if n0: 
            pag.locator("[data-gastar^='espacio'].disponible").first.click()
            if pag.locator("[data-gastar^='espacio'].disponible").count() != n0 - 1: errores.append("slot not spent")
    pag.click("#descanso-largo")
    if pag.inner_text(".vida-texto strong") != antes: errores.append(f"long rest did not restore HP: {pag.inner_text('.vida-texto strong')} vs {antes}")
    pag.wait_for_timeout(900)
    pag.fill("#cantidad-pg", "2"); pag.click(".ajuste-pg[data-pg='-1']"); pag.wait_for_timeout(900)
    guardado = pag.evaluate("() => [...window.__db.entries()].filter(([k]) => k.startsWith('characters/')).map(([,v]) => v.sheet.estado.pg)")
    paso(f"in-play controls work, saved HP values: {guardado}")
    # inspiration pentagram toggles
    pag.click("[data-gastar='inspiracion']"); pag.wait_for_timeout(100)
    # inventory: gold, add custom item, quantity, equip
    pag.click("[data-pestana=inventario]")
    pag.fill("#oro", "42"); pag.press("#oro", "Tab")
    pag.fill("#agregar-objeto input[name=nombre]", "Poción de curación"); pag.fill("#agregar-objeto input[name=cantidad]", "2")
    pag.click("#agregar-objeto button[type=submit]")
    if "Poción de curación" not in pag.inner_text(".inventario"): errores.append("custom item not added")
    pag.select_option("#agregar-objeto select[name=id]", "escudo"); pag.click("#agregar-objeto button[type=submit]")
    ca0 = pag.inner_text(".hoja-resumen .dato strong")
    pag.locator(".inventario li", has_text="Escudo").locator("[data-equipar]").click()
    ca1 = pag.inner_text(".hoja-resumen .dato strong")
    pag.wait_for_timeout(900)
    inv = pag.evaluate("() => [...window.__db.entries()].filter(([k]) => k.startsWith('characters/')).map(([,v]) => [v.sheet.inventario.oro, v.sheet.inventario.objetos.length, v.sheet.estado.inspiracion])")
    paso(f"inventory edits work (AC {ca0} → {ca1} with shield), saved: {inv}")
    pag.screenshot(path="/tmp/ad_hoja_juego.png", full_page=True)

    # ---- builder manual for each class (quick smoke)
    for clase in ["barbaro", "mago", "picaro", "brujo", "clerigo"]:
        pag.goto(URL + "#/jugador/crear")
        if pag.locator("#nuevo").count(): pag.click("#nuevo")
        pag.click("#manual"); pag.click(f"[data-clase={clase}]")
        pag.locator("[data-especie='humano']").click(); pag.click("#seguir")
        pag.locator("[data-trasfondo]").nth(1).click(); pag.wait_for_selector(".resumen-vivo")
        pag.click("#seguir"); pag.fill("input[name=nombre]", f"PJ {clase}"); pag.click("#form-detalles button[type=submit]")
        pag.wait_for_selector(".hoja-cabecera")
    paso("manual builder for 5 classes")

    # ---- DM: create campaign, invite code
    pag.goto(URL + "#/dm"); pag.wait_for_selector("#activar")
    pag.click("#activar"); pag.wait_for_selector("text=Mis campañas")
    pag.click("#nueva"); pag.fill("#form-nueva input[name=nombre]", "Icewind Dale"); pag.click("#form-nueva button[type=submit]")
    pag.wait_for_selector(".barra-campana"); pag.click("[data-pestana-campana=jugadores]")
    pag.wait_for_selector(".codigo"); codigo = pag.inner_text(".codigo").strip(); paso(f"campaign created, code {codigo}")

    # ---- player joins
    pag.goto(URL + f"#/unirse/{codigo}"); pag.click("#enviar"); pag.wait_for_selector("text=Mis solicitudes"); paso("join request sent")
    pag.goto(URL + "#/dm"); pag.locator("a.campana").first.click(); pag.wait_for_selector(".barra-campana")
    if pag.inner_text('[data-pestana-campana=jugadores] .cuenta-barra').strip() != "1": errores.append("no pending-request count on the Jugadores tab")
    pag.click("[data-pestana-campana=jugadores]"); pag.wait_for_selector(".aprobar"); pag.click(".aprobar")
    pag.wait_for_selector("text=Jugadores (1)"); paso("DM approved join")

    # ---- player sends character
    pag.goto(personaje_url); pag.wait_for_selector("#form-enviar"); pag.click("#form-enviar button"); pag.wait_for_selector("text=Esperando al DM"); paso("character sent")
    pag.goto(URL + "#/dm"); pag.locator("a.campana").first.click(); pag.click("[data-pestana-campana=jugadores]"); pag.click("text=Revisar hoja")
    pag.fill("#form-rasgo input[name=nombre]", "Hija del bosque"); pag.fill("#form-rasgo textarea[name=texto]", "Ventaja para orientarse en bosques.")
    pag.click("#form-rasgo button"); pag.wait_for_selector("#aprobar"); pag.click("#aprobar")
    pag.wait_for_selector(".tarjeta-pj"); paso("DM added trait and approved")
    pag.screenshot(path="/tmp/ad_dm.png", full_page=True)
    texto = pag.inner_text(".rejilla-personajes")
    if "Thalia" not in texto: errores.append("Thalia not in party panel")
    pag.goto(personaje_url); pag.wait_for_selector("text=Aprobado"); paso("player sees approval")

    # ---- player plays from the campaign sheet (history entry as player)
    pag.click(".lista li[data-cid] a"); pag.wait_for_selector(".hoja-cabecera")
    pag.click(".ajuste-pg[data-pg='-1']"); pag.click("[data-pestana=inventario]")
    for sel in ["#agregar-objeto", "#descanso-largo", "[data-cantidad]", "#oro"]:
        if pag.locator(sel).count(): errores.append(f"campaign player still has {sel}")
    oro0 = int(pag.inner_text(".oro-valor strong"))
    pag.click("[data-oro='10']"); pag.click("[data-oro='5']")
    if "Sumar 15 PO" not in pag.inner_text("#oro-razon"): errores.append("gold reason form not shown")
    pag.fill("#oro-razon input[name=detalle]", "Vendí una gema"); pag.click("#oro-razon button[type=submit]")
    pag.click("[data-oro='-1']")
    pag.wait_for_timeout(1000)
    oro1 = pag.evaluate("""() => [...window.__db.entries()].filter(([k]) => /^campaigns\/[^/]+\/sheets\/[^/]+$/.test(k)).map(([,v]) => v.sheet.inventario.oro)[0]""")
    if oro1 != oro0 + 14: errores.append(f"gold buttons: {oro0} -> {oro1}")
    motivo = pag.evaluate("""() => [...window.__db.entries()].filter(([k]) => /\/history\//.test(k)).map(([,v]) => v.reason).join(' | ')""")
    if "Vendí una gema" not in motivo: errores.append("gold reason not in the history: " + motivo[:200])
    paso(f"player edits on campaign sheet (gold {oro0} → {oro1} with a reason; no add/rest/+ controls)")
    # the DM changes the sheet while the player still has it open: the player's next click must still save
    pag.evaluate("""() => { for (const [k, v] of window.__db) if (/^campaigns\\/[^/]+\\/sheets\\/[^/]+$/.test(k)) v.sheet.ajustes = { ...(v.sheet.ajustes || {}), ca: 19 }; }""")
    antes_pg = pag.evaluate("""() => [...window.__db.entries()].filter(([k]) => /^campaigns\\/[^/]+\\/sheets\\/[^/]+$/.test(k)).map(([,v]) => [v.sheet.ajustes?.ca, v.sheet.estado?.pg])""")[0][1]
    pag.click(".ajuste-pg[data-pg='-1']"); pag.wait_for_timeout(1000)
    hojas = pag.evaluate("""() => [...window.__db.entries()].filter(([k]) => /^campaigns\\/[^/]+\\/sheets\\/[^/]+$/.test(k)).map(([,v]) => [v.sheet.ajustes?.ca, v.sheet.estado?.pg])""")
    if not hojas or hojas[0][0] != 19: errores.append(f"player save overwrote the DM's change: {hojas}")
    if not hojas or hojas[0][1] != antes_pg - 1: errores.append(f"player save after a DM change was rejected: {antes_pg} -> {hojas}")
    paso(f"player saves over a newer DM change, kept DM value (ca, pg): {hojas}")
    # live update: a change made elsewhere appears on the open sheet without reloading
    pag.wait_for_timeout(800)
    pag.evaluate("""(n) => { for (const [k, v] of window.__db) if (/^campaigns\\/[^/]+\\/sheets\\/[^/]+$/.test(k)) v.sheet.estado = { ...(v.sheet.estado || {}), pg: n }; }""", 3)
    pag.wait_for_timeout(1200)
    vida = pag.inner_text(".vida-texto strong")
    if not vida.startswith("3 /"): errores.append(f"live update not shown on player sheet: {vida}")
    paso(f"live update on the player's sheet ({vida})")

    # ---- DM: checkpoint, level-up, history with alert, forced values, revert
    pag.goto(URL + "#/dm"); pag.locator("a.campana").first.click(); pag.wait_for_selector("#form-punto")
    pag.evaluate("""(n) => { for (const [k, v] of window.__db) if (/^campaigns\\/[^/]+\\/sheets\\/[^/]+$/.test(k)) v.sheet.estado = { ...(v.sheet.estado || {}), pg: n }; }""", 5)
    pag.wait_for_timeout(1200)
    if "5/" not in pag.inner_text(".rejilla-personajes"): errores.append("live update not shown in the DM party table")
    pag.fill("#form-punto input", "a medio escribir")
    pag.evaluate("""(n) => { for (const [k, v] of window.__db) if (/^campaigns\\/[^/]+\\/sheets\\/[^/]+$/.test(k)) v.sheet.estado = { ...(v.sheet.estado || {}), pg: n }; }""", 6)
    pag.wait_for_timeout(1200)
    if not pag.locator("#aviso-vivo").count(): errores.append("no 'update' button while typing")
    if pag.input_value("#form-punto input") != "a medio escribir": errores.append("live update wiped a form being typed")
    pag.click("#aviso-vivo"); pag.wait_for_timeout(500)
    if "6/" not in pag.inner_text(".rejilla-personajes"): errores.append("update button did not refresh")
    paso("live party table; typing is kept and the update button refreshes")
    pag.fill("#form-punto input", "Cierre de sesión 1"); pag.click("#form-punto button"); pag.wait_for_selector("text=Cierre de sesión 1")
    pag.locator("[data-subir]").first.click(); pag.wait_for_selector("text=Antes de subir de nivel")
    nivel = pag.inner_text(".tarjeta-pj small >> nth=0"); paso(f"checkpoint + level-up ({nivel})")
    pag.locator(".tarjeta-pj-enlace").first.click(); pag.wait_for_selector(".historial")
    hist = pag.inner_text(".historial")
    if "Alerta" not in hist: errores.append("no alert for gold increase: " + hist[:600])
    if "Subida de nivel" not in hist: errores.append("level-up not in history")
    pag.fill("#form-forzar input[name=ca]", "18"); pag.fill("#form-forzar input[name=motivo]", "Escudo mágico"); pag.click("#form-forzar button")
    pag.wait_for_selector("text=Cambio forzado")
    if pag.inner_text(".hoja-resumen .dato strong") != "18": errores.append("forced AC not applied")
    pag.locator("[data-revertir]").first.click(); pag.wait_for_selector("text=Reversión")
    pag.evaluate("""() => { for (const [k, v] of window.__db) if (/^campaigns\\/[^/]+\\/sheets\\/[^/]+$/.test(k)) v.sheet.estado = { ...(v.sheet.estado || {}), pg: 2 }; }""")
    pag.wait_for_timeout(1200)
    if not pag.inner_text(".vida-texto strong").startswith("2 /"): errores.append("live update not shown on the DM's sheet view")
    paso("DM history, alert, forced value, revert")
    pag.goto(URL + "#/dm"); pag.locator("a.campana").first.click(); pag.locator("[data-restaurar]").last.click(); pag.wait_for_timeout(800)
    paso("checkpoint restore")

    # ---- level-up assistant: DM raises the party to level 3, the player picks the subclass and the new skill
    pag.goto(URL + "#/dm"); pag.locator("a.campana").first.click(); pag.wait_for_selector("[data-subir]")
    for _ in range(2):
        pag.locator("[data-subir]").first.click(); pag.wait_for_timeout(900)
    # the test uses one account as DM and player: notices sent by "the DM" count as already read, so unmark them
    pag.evaluate("""() => { for (const [k, v] of window.__db) if (/\/avisos\//.test(k)) v.leidoPor = []; }""")
    pag.goto(URL + "#/jugador"); pag.wait_for_selector("a.tarjeta-pj[data-tipo=campana]")
    tarjeta = pag.inner_text("a.tarjeta-pj[data-tipo=campana] >> nth=0")
    if "Mejoras de nivel pendientes" not in tarjeta: errores.append("no pending badge on the player home")
    if "aviso" not in tarjeta: errores.append("no unread notices on the campaign card: " + tarjeta)
    pag.click("[data-filtro=personal]")
    if pag.locator("a.tarjeta-pj[data-tipo=campana]:visible").count(): errores.append("Personal filter still shows campaign cards")
    pag.click("[data-filtro=agrupar]")
    if not pag.locator(".grupo-nombre:visible").count(): errores.append("group-by-character shows no headers")
    pag.screenshot(path="/tmp/ad_cuadricula.png", full_page=True)
    paso("character grid: tags, pending badge, unread notices, filters")
    pag.click("[data-filtro=todos]"); pag.locator("a.tarjeta-pj[data-tipo=campana]").first.click(); pag.wait_for_selector(".barra-campana")
    if not pag.inner_text('[data-pestana-campana=avisos] .cuenta-barra').strip(): errores.append("no unread count on the bell")
    pag.click("[data-pestana-campana=avisos]"); pag.wait_for_selector(".avisos-lista")
    if "subió a nivel" not in pag.inner_text(".avisos-lista"): errores.append("level-up notice missing")
    pag.click("[data-pestana-campana=grupo]"); pag.wait_for_selector(".tarjeta-pj")
    if "Thalia" not in pag.inner_text(".rejilla-personajes"): errores.append("party tab without Thalia")
    pag.screenshot(path="/tmp/ad_grupo.png", full_page=True)
    paso("campaign bar: notices tab and party tab")
    pag.goto(personaje_url); pag.wait_for_selector(".aviso-subida a")  # notice on the personal copy page
    pag.click(".aviso-subida a"); pag.wait_for_selector("[data-abrir-subida]")
    aviso = pag.inner_text(".aviso-subida")
    if "nivel 3" not in aviso: errores.append("level-up banner: " + aviso)
    pag.click("[data-abrir-subida]"); pag.wait_for_selector(".subida")
    if pag.locator('[data-subida="guardar"]').is_enabled(): errores.append("level-up could be saved with nothing picked")
    pag.locator("input[data-paso=subclase]").first.check(); pag.wait_for_selector("text=Frenesí")
    pag.click('[data-subida="sugerir"]'); pag.wait_for_timeout(300)
    pag.screenshot(path="/tmp/ad_asistente.png", full_page=True)
    pag.click('[data-subida="guardar"]'); pag.wait_for_selector(".hoja-cabecera"); pag.wait_for_timeout(1200)
    elegido = pag.evaluate("""() => [...window.__db.entries()].filter(([k]) => /^campaigns\\/[^/]+\\/sheets\\/[^/]+$/.test(k)).map(([,v]) => v.sheet.elecciones.porNivel?.[3])[0]""")
    if not elegido or elegido.get("subclase") != "berserker": errores.append(f"level 3 choices not saved: {elegido}")
    if pag.locator(".aviso-subida").count(): errores.append("banner still shown after saving the level")
    pag.click("[data-pestana=rasgos]")
    if "Frenesí" not in pag.inner_text("[data-panel=rasgos]"): errores.append("subclass feature not on the sheet")
    if not pag.locator(".pentagrama.icono-llama").count(): errores.append("rage uses not drawn with the flame icon")
    paso(f"level-up assistant: Berserker + {elegido.get('conocimiento_primigenio') if elegido else '?'}")
    pag.screenshot(path="/tmp/ad_subida.png", full_page=True)
    # level 4: Ability Score Improvement split by hand (+1 / +1)
    pag.goto(URL + "#/dm"); pag.locator("a.campana").first.click(); pag.wait_for_selector("[data-subir]")
    pag.locator("[data-subir]").first.click(); pag.wait_for_timeout(900)
    pag.goto(personaje_url); pag.click(".lista li[data-cid] a"); pag.wait_for_selector(".aviso-subida")
    pag.click("[data-abrir-subida]"); pag.wait_for_selector(".subida")
    pag.locator("input[data-paso=dote][value=mejora_caracteristica]").check(); pag.wait_for_selector(".mejoras")
    pag.click("[data-mejora=con][data-delta='1']"); pag.click("[data-mejora=sab][data-delta='1']")
    pag.click('[data-subida="sugerir"]'); pag.wait_for_timeout(300)  # fills the new weapon mastery, keeps the ASI
    pag.screenshot(path="/tmp/ad_asi.png", full_page=True)
    pag.click('[data-subida="guardar"]'); pag.wait_for_selector(".hoja-cabecera"); pag.wait_for_timeout(1200)
    dote = pag.evaluate("""() => [...window.__db.entries()].filter(([k]) => /^campaigns\\/[^/]+\\/sheets\\/[^/]+$/.test(k)).map(([,v]) => v.sheet.elecciones.porNivel?.[4]?.dote)[0]""")
    if not dote or dote.get("mejoras") != {"con": 1, "sab": 1}: errores.append(f"level 4 ASI not saved: {dote}")
    paso(f"level 4 ability score improvement {dote.get('mejoras') if dote else '?'}")

    # ---- phase 2: convoy and rewards, with a second player (Bea, character Brom) added straight to the stub
    cid = pag.evaluate("""() => [...window.__db.keys()].find(k => /^campaigns\/[^/]+$/.test(k)).split('/')[1]""")
    thalia = pag.evaluate("""(cid) => [...window.__db.entries()].find(([k, v]) => k.startsWith(`campaigns/${cid}/sheets/`) && k.split('/').length === 4 && v.name === 'Thalia')[0].split('/')[3]""", cid)
    pag.evaluate("""([cid, sid]) => {
      const db = window.__db, ts = { toMillis: () => Date.now(), toDate: () => new Date() };
      db.set('users/u_bea', { displayName: 'Bea', activeProfile: 'player', profiles: { player: { name: 'Bea', active: true } } });
      const c = db.get('campaigns/' + cid); c.memberUids.push('u_bea'); c.members.u_bea = { name: 'Bea', joinedAt: ts };
      const hoja = JSON.parse(JSON.stringify(db.get(`campaigns/${cid}/sheets/${sid}`).sheet));
      hoja.historia.nombre = 'Brom'; hoja.inventario = { oro: 5, objetos: [] };
      db.set(`campaigns/${cid}/sheets/brom`, { characterId: 'x', ownerUid: 'u_bea', ownerName: 'Bea', name: 'Brom', mode: 'principal', status: 'activo', sheet: hoja, createdAt: ts, updatedAt: ts });
    }""", [cid, thalia])
    hoja_de = lambda sid: pag.evaluate("([cid, sid]) => JSON.parse(JSON.stringify(window.__db.get(`campaigns/${cid}/sheets/${sid}`).sheet.inventario))", [cid, sid])
    convoy = lambda: pag.evaluate("(cid) => JSON.parse(JSON.stringify(window.__db.get(`campaigns/${cid}/convoy/estado`) || null))", cid)
    cant = lambda inv, id: sum(o["cantidad"] for o in inv["objetos"] if o["id"] == id)
    def como(uid, nombre):
        pag.evaluate("(u) => window.__cambiarUsuario(u)", {"uid": uid, "displayName": nombre, "email": f"{uid}@prueba.test"} if uid else None)
        pag.wait_for_timeout(300)
    def convoy_de(ruta):
        pag.goto(URL + ruta); pag.wait_for_selector(".convoy-cabeza")

    # DM reward to the convoy: gold, an SRD item and a custom item with a note
    convoy_de(f"#/dm/c/{cid}/convoy")
    pag.click("#recompensa summary"); pag.fill("#form-recompensa input[name=oro]", "100")
    pag.select_option("#form-recompensa select[name=srd]", "daga"); pag.fill("#form-recompensa input[name=cant_srd]", "2"); pag.click("#agregar-srd")
    pag.fill("#form-recompensa input[name=propio]", "Amuleto de la luna"); pag.fill("#form-recompensa input[name=desc_propio]", "Brilla de noche."); pag.click("#agregar-propio")
    pag.fill("#form-recompensa input[name=propio]", "Poción de la abuela"); pag.check("#form-recompensa input[name=consumible_propio]"); pag.click("#agregar-propio")
    pag.fill("#form-recompensa textarea[name=nota]", "Del cofre del dragón")
    pag.screenshot(path="/tmp/ad_recompensa.png", full_page=True)
    pag.click("#form-recompensa button[type=submit]"); pag.wait_for_selector(".objetos-convoy li:has-text('Daga')"); pag.wait_for_timeout(300)
    cv = convoy()
    if not cv or cv["contenido"]["oro"] != 100 or len(cv["contenido"]["objetos"]) != 3: errores.append(f"reward not in the convoy: {cv}")
    amuleto = next((o["id"] for o in (cv or {}).get("contenido", {}).get("objetos", []) if o.get("nombre") == "Amuleto de la luna"), None)
    if not pag.evaluate("(cid) => [...window.__db.entries()].some(([k, v]) => k.startsWith(`campaigns/${cid}/avisos/`) && v.tipo === 'recompensa')", cid): errores.append("no reward notice")
    paso("DM reward to the convoy (100 PO, 2 daggers, custom amulet)")

    # Thalia (libre): take a dagger, send the amulet to Brom, leave 10 PO in the convoy
    convoy_de(f"#/jugador/c/{cid}/h/{thalia}/convoy")
    t0 = hoja_de(thalia)
    li = pag.locator(".objetos-convoy li", has_text="Daga"); li.locator("[data-cant]").fill("1"); li.locator("[data-tomar]").click()
    pag.wait_for_selector(".objetos-convoy li:has-text('Daga') >> text=Tomar"); pag.wait_for_timeout(400)
    if cant(hoja_de(thalia), "daga") != cant(t0, "daga") + 1: errores.append("dagger not taken into Thalia's sheet")
    li = pag.locator(".objetos-convoy li", has_text="Amuleto"); li.locator("[data-destino]").select_option("brom"); li.locator("[data-enviar]").click(); pag.wait_for_timeout(600)
    li = pag.locator(".objetos-convoy li", has_text="Poción de la abuela"); li.locator("[data-tomar]").click(); pag.wait_for_timeout(600)
    pag.goto(URL + f"#/jugador/c/{cid}/h/{thalia}"); pag.wait_for_selector(".hoja-cabecera"); pag.click("[data-pestana=inventario]")
    pocion = pag.locator(".inventario li", has_text="Poción de la abuela")
    if not pocion.locator("[data-usar]").count(): errores.append("custom consumable has no Usar button")
    pocion.locator("[data-usar]").click(); pag.wait_for_timeout(900)
    if pag.locator(".inventario li", has_text="Poción de la abuela").count(): errores.append("used consumable not removed")
    armadura = pag.locator(".inventario li").filter(has_not=pag.locator("[data-usar]")).first
    armadura.locator("[data-quitar-motivo]").click(); armadura.locator("select[name=motivo]").select_option("Se perdió"); armadura.locator("button[type=submit]").click(); pag.wait_for_timeout(900)
    if "Se perdió" not in pag.evaluate("""(sid) => [...window.__db.entries()].filter(([k]) => k.includes(`/sheets/${sid}/history/`)).map(([,v]) => v.reason).join(' | ')""", thalia): errores.append("removal reason not in history")
    paso("campaign player: consumable Usar, Quitar with a reason")
    convoy_de(f"#/jugador/c/{cid}/h/{thalia}/convoy")
    pag.wait_for_selector("#form-mio"); pag.fill("#form-mio input[name=oro]", "10"); pag.click("#form-mio button[type=submit]"); pag.wait_for_timeout(600)
    cv = convoy()
    if cv["contenido"]["oro"] != 110: errores.append(f"deposit: convoy gold {cv['contenido']['oro']}")
    if any(o["id"] == amuleto for o in cv["contenido"]["objetos"]): errores.append("amulet still in the convoy after sending it")
    pag.screenshot(path="/tmp/ad_convoy.png", full_page=True)
    paso("player takes, sends to a teammate and leaves gold (libre)")

    # Bea accepts the amulet from her inbox
    como("u_bea", "Bea"); convoy_de(f"#/jugador/c/{cid}/h/brom/convoy")
    if pag.inner_text('[data-pestana-campana=convoy] .cuenta-barra').strip() != "1": errores.append("no 'por recibir' count on Bea's Convoy tab")
    pag.click("[data-aceptar]"); pag.wait_for_timeout(600)
    if cant(hoja_de("brom"), amuleto) != 1: errores.append(f"amulet not in Brom's sheet: {hoja_de('brom')}")
    paso("teammate accepts what was sent")

    # DM switches to "Con aprobación"; Bea asks for 20 PO; Erik (another player) approves from the notice
    como(None, "Erik"); convoy_de(f"#/dm/c/{cid}/convoy"); pag.click("[data-modo=aprobacion]"); pag.wait_for_timeout(500)
    if convoy()["modo"] != "aprobacion": errores.append("mode not changed")
    como("u_bea", "Bea"); convoy_de(f"#/jugador/c/{cid}/h/brom/convoy")
    pag.fill("#oro-cant", "20"); pag.click("#oro-tomar"); pag.wait_for_selector("[data-cancelar]")
    if convoy()["contenido"]["oro"] != 110: errores.append("gold left the convoy before approval")
    if pag.locator("[data-aprobar]").count(): errores.append("Bea can approve her own request")
    oro_brom = hoja_de("brom")["oro"]
    como(None, "Erik"); pag.goto(URL + f"#/jugador/c/{cid}/h/{thalia}/avisos"); pag.wait_for_selector("[data-aprobar-solicitud]")
    pag.click("[data-aprobar-solicitud]"); pag.wait_for_timeout(600)
    if convoy()["contenido"]["oro"] != 90: errores.append(f"approved gold not taken from the convoy: {convoy()['contenido']['oro']}")
    como("u_bea", "Bea"); pag.goto(URL + f"#/jugador/c/{cid}/h/brom"); pag.wait_for_selector(".hoja-cabecera"); pag.wait_for_timeout(1200)
    if hoja_de("brom")["oro"] != oro_brom + 20: errores.append(f"approved gold not received automatically: {oro_brom} -> {hoja_de('brom')['oro']}")
    paso("approval mode: request, approval from the notice, automatic delivery")

    # Thalia sends 5 PO of her own to Brom; Bea rejects; it comes back to Thalia
    como(None, "Erik"); convoy_de(f"#/jugador/c/{cid}/h/{thalia}/convoy")
    oro_t = hoja_de(thalia)["oro"]
    pag.fill("#form-mio input[name=oro]", "5"); pag.select_option("#form-mio select[name=destino]", "brom"); pag.click("#form-mio button[type=submit]"); pag.wait_for_timeout(600)
    como("u_bea", "Bea"); convoy_de(f"#/jugador/c/{cid}/h/brom/convoy"); pag.click("[data-rechazar]"); pag.wait_for_timeout(600)
    como(None, "Erik"); convoy_de(f"#/jugador/c/{cid}/h/{thalia}/convoy")
    if pag.locator("[data-rechazar]").count(): errores.append("a returned envío can be rejected again")
    pag.click("[data-aceptar]"); pag.wait_for_timeout(600)
    if hoja_de(thalia)["oro"] != oro_t: errores.append(f"rejected gold did not come back: {oro_t} -> {hoja_de(thalia)['oro']}")
    paso("rejected envío goes back to the sender")

    # DM: long rest for the whole party
    pag.evaluate("""(cid) => { for (const [k, v] of window.__db) if (k.startsWith(`campaigns/${cid}/sheets/`) && k.split('/').length === 4) v.sheet.estado = { ...(v.sheet.estado || {}), pg: 1 }; }""", cid)
    pag.goto(URL + f"#/dm/c/{cid}"); pag.wait_for_selector("[data-descanso-grupo=largo]"); pag.click("[data-descanso-grupo=largo]"); pag.wait_for_timeout(900)
    pgs = pag.evaluate("""(cid) => [...window.__db.entries()].filter(([k, v]) => k.startsWith(`campaigns/${cid}/sheets/`) && k.split('/').length === 4 && v.status === 'activo').map(([, v]) => v.sheet.estado.pg)""", cid)
    if any(x == 1 for x in pgs): errores.append(f"group long rest did not heal: {pgs}")
    paso(f"DM long rest for the party (PG {pgs})")

    # DM: split the gold, then undo Thalia's dagger
    convoy_de(f"#/dm/c/{cid}/convoy")
    t1, b1 = hoja_de(thalia)["oro"], hoja_de("brom")["oro"]
    pag.click(".repartir summary"); pag.click("#repartir"); pag.wait_for_timeout(600)
    if hoja_de(thalia)["oro"] != t1 + 45 or hoja_de("brom")["oro"] != b1 + 45 or convoy()["contenido"]["oro"] != 0: errores.append("DM split did not give 45 PO each")
    d0 = cant(hoja_de(thalia), "daga")
    pag.wait_for_selector(".historial"); pag.locator(".historial li", has_text="Thalia tomó Daga").locator("[data-deshacer]").click(); pag.wait_for_timeout(700)
    if cant(hoja_de(thalia), "daga") != d0 - 1 or not any(o["id"] == "daga" and o["cantidad"] == 2 for o in convoy()["contenido"]["objetos"]): errores.append("undo did not return the dagger")
    pag.wait_for_selector(".historial li.deshecho")
    pag.screenshot(path="/tmp/ad_convoy_dm.png", full_page=True)
    paso("DM splits gold and undoes a move")

    # ---- trade: Thalia sells a dagger, the DM answers with the suggested price, Thalia accepts
    pag.goto(URL + f"#/jugador/c/{cid}/h/{thalia}"); pag.wait_for_selector(".hoja-cabecera"); pag.click("[data-pestana=inventario]")
    inv0 = hoja_de(thalia)
    pag.screenshot(path="/tmp/ad_inv_campana.png", full_page=True)
    fila = pag.locator(".inventario li", has=pag.locator("[data-vender]")).first
    fila.locator("[data-vender]").click()
    if fila.locator("input[name=cantidad]").count(): fila.locator("input[name=cantidad]").fill("1")
    fila.locator("input[name=nota]").fill("En la herrería"); fila.locator("button[type=submit]").click(); pag.wait_for_timeout(900)
    tr = pag.evaluate("(cid) => [...window.__db.entries()].filter(([k]) => k.startsWith(`campaigns/${cid}/tratos/`)).map(([, v]) => JSON.parse(JSON.stringify(v)))", cid)
    vendido = tr[0]["objeto"]["id"] if tr else None
    if not tr or tr[0]["estado"] != "pendiente" or tr[0]["objeto"]["cantidad"] != 1: errores.append(f"sale not created: {tr}")
    pag.click("[data-pestana=inventario]")
    if "En venta" not in pag.inner_text(".inventario"): errores.append("item not marked 'En venta'")
    convoy_de(f"#/dm/c/{cid}/convoy")
    ph = pag.get_attribute("#comercio [data-precio]", "placeholder")
    if not ph: errores.append(f"no suggested sale price for {vendido}")
    pag.click("#comercio [data-ofertar]"); pag.wait_for_timeout(600)
    convoy_de(f"#/jugador/c/{cid}/h/{thalia}/convoy")
    pag.click("#comercio [data-aceptar-trato]"); pag.wait_for_timeout(800)
    inv1 = hoja_de(thalia)
    if inv1["oro"] != inv0["oro"] + int(ph or 0) or cant(inv1, vendido) != cant(inv0, vendido) - 1: errores.append(f"sale not applied: {inv0['oro']}→{inv1['oro']}, {vendido} {cant(inv0, vendido)}→{cant(inv1, vendido)}")
    paso(f"trade: player sells {vendido}, DM offers the suggested {ph} PO, player accepts")

    # ---- trade: the DM offers a Potion of Healing to Brom, Bea accepts and can use it
    pag.evaluate("(cid) => { window.__db.get(`campaigns/${cid}/sheets/brom`).sheet.inventario.oro = 60; }", cid)
    convoy_de(f"#/dm/c/{cid}/convoy")
    pag.click("#comercio details.ofrecer summary"); pag.select_option("#form-ofrecer select[name=destino]", "brom")
    pag.select_option("#form-ofrecer select[name=srd]", "pocion_de_curacion")
    if pag.get_attribute("#form-ofrecer input[name=precio]", "placeholder") != "50": errores.append("suggested price for a potion should be 50")
    pag.fill("#form-ofrecer input[name=precio]", "45"); pag.click("#form-ofrecer button[type=submit]"); pag.wait_for_timeout(600)
    pag.screenshot(path="/tmp/ad_comercio_dm.png", full_page=True)
    como("u_bea", "Bea"); convoy_de(f"#/jugador/c/{cid}/h/brom/convoy")
    if pag.inner_text('[data-pestana-campana=convoy] .cuenta-barra').strip() != "1": errores.append("offer not counted on Bea's Convoy tab")
    pag.click("#comercio [data-aceptar-trato]"); pag.wait_for_timeout(800)
    b = hoja_de("brom")
    if b["oro"] != 15 or cant(b, "pocion_de_curacion") != 1: errores.append(f"purchase not applied: {b}")
    pag.goto(URL + f"#/jugador/c/{cid}/h/brom"); pag.wait_for_selector(".hoja-cabecera"); pag.click("[data-pestana=inventario]")
    if not pag.locator(".inventario li", has_text="Poción de curación").locator("[data-usar]").count(): errores.append("SRD potion is not a consumable")
    paso("trade: DM offers a potion for 45 PO, player buys it")
    como(None, "Erik")
    nav.close()
srv.shutdown()
print(f"\n{len(pasos)} pasos OK, {len(errores)} errores")
for e in errores[:20]: print(" -", e)
sys.exit(1 if errores else 0)
