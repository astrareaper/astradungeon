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
    pag.goto(URL + "#/dm"); pag.wait_for_selector("text=Activar perfil de DM")
    pag.click("#activar"); pag.wait_for_selector("text=Mis campañas")
    pag.click("#nueva"); pag.fill("#form-nueva input[name=nombre]", "Icewind Dale"); pag.click("#form-nueva button[type=submit]")
    pag.wait_for_selector(".codigo"); codigo = pag.inner_text(".codigo").strip(); paso(f"campaign created, code {codigo}")

    # ---- player joins
    pag.goto(URL + f"#/unirse/{codigo}"); pag.click("#enviar"); pag.wait_for_selector("text=Mis solicitudes"); paso("join request sent")
    pag.goto(URL + "#/dm"); pag.locator("a.campana").first.click(); pag.wait_for_selector(".aprobar"); pag.click(".aprobar")
    pag.wait_for_selector("text=Panel del grupo"); paso("DM approved join")

    # ---- player sends character
    pag.goto(personaje_url); pag.wait_for_selector("#form-enviar"); pag.click("#form-enviar button"); pag.wait_for_selector("text=Esperando al DM"); paso("character sent")
    pag.goto(URL + "#/dm"); pag.locator("a.campana").first.click(); pag.click("text=Revisar hoja")
    pag.fill("#form-rasgo input[name=nombre]", "Hija del bosque"); pag.fill("#form-rasgo textarea[name=texto]", "Ventaja para orientarse en bosques.")
    pag.click("#form-rasgo button"); pag.wait_for_selector("#aprobar"); pag.click("#aprobar")
    pag.wait_for_selector(".tabla"); paso("DM added trait and approved")
    pag.screenshot(path="/tmp/ad_dm.png", full_page=True)
    texto = pag.inner_text(".tabla")
    if "Thalia" not in texto: errores.append("Thalia not in party panel")
    pag.goto(personaje_url); pag.wait_for_selector("text=Aprobado"); paso("player sees approval")

    # ---- player plays from the campaign sheet (history entry as player)
    pag.click(".lista li[data-cid] a"); pag.wait_for_selector(".hoja-cabecera")
    pag.click(".ajuste-pg[data-pg='-1']"); pag.click("[data-pestana=inventario]"); pag.fill("#oro", "999"); pag.press("#oro", "Tab")
    pag.wait_for_timeout(1000); paso("player edits on campaign sheet")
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
    if "5 /" not in pag.inner_text(".tabla"): errores.append("live update not shown in the DM party table")
    pag.fill("#form-punto input", "a medio escribir")
    pag.evaluate("""(n) => { for (const [k, v] of window.__db) if (/^campaigns\\/[^/]+\\/sheets\\/[^/]+$/.test(k)) v.sheet.estado = { ...(v.sheet.estado || {}), pg: n }; }""", 6)
    pag.wait_for_timeout(1200)
    if not pag.locator("#aviso-vivo").count(): errores.append("no 'update' button while typing")
    if pag.input_value("#form-punto input") != "a medio escribir": errores.append("live update wiped a form being typed")
    pag.click("#aviso-vivo"); pag.wait_for_timeout(500)
    if "6 /" not in pag.inner_text(".tabla"): errores.append("update button did not refresh")
    paso("live party table; typing is kept and the update button refreshes")
    pag.fill("#form-punto input", "Cierre de sesión 1"); pag.click("#form-punto button"); pag.wait_for_selector("text=Cierre de sesión 1")
    pag.locator("[data-subir]").first.click(); pag.wait_for_selector("text=Antes de subir de nivel")
    nivel = pag.inner_text(".tabla tbody tr td small"); paso(f"checkpoint + level-up ({nivel})")
    pag.click("text=Ver hoja"); pag.wait_for_selector(".historial")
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
    pag.goto(URL + "#/jugador"); pag.wait_for_selector("a.tarjeta.campana")
    if "Mejoras de nivel pendientes" not in pag.inner_text("a.tarjeta.campana >> nth=0"): errores.append("no pending badge on the player home")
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
    nav.close()
srv.shutdown()
print(f"\n{len(pasos)} pasos OK, {len(errores)} errores")
for e in errores[:20]: print(" -", e)
sys.exit(1 if errores else 0)
