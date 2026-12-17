# Phase 3c, batch 1 (2026-12-16): Spanish summaries of the traits and actions of the monsters a table meets most often
# at low levels. Own wording of the SRD 5.2.1 rules (CC-BY-4.0). Keys: monster id → section → English entry name.
# generar_monstruos.py puts each one in the entry's `resumen` (the bestiary then shows it instead of the English text).

TACTICAS = "Ventaja en ataques contra una criatura si un aliado suyo no incapacitado está a 1,5 m (5 pies) de ella."
PARADA = "Reacción al recibir un golpe cuerpo a cuerpo empuñando un arma: +2 a su CA contra ese ataque (puede fallar)."

RESUMENES = {
    "goblin_minion": {"acciones": {"Dagger": "Cuerpo a cuerpo o a distancia +4, alcance 5 pies o rango 20/60. 4 (1d4+2) perforante."}},
    "goblin_warrior": {"acciones": {
        "Scimitar": "Cuerpo a cuerpo +4, alcance 5 pies. 5 (1d6+2) cortante, +2 (1d4) cortante si atacó con ventaja.",
        "Shortbow": "A distancia +4, rango 80/320. 5 (1d6+2) perforante, +2 (1d4) perforante si atacó con ventaja."}},
    "goblin_boss": {
        "acciones": {
            "Multiattack": "Dos ataques, con Cimitarra o Arco corto en cualquier combinación.",
            "Scimitar": "Cuerpo a cuerpo +4, alcance 5 pies. 5 (1d6+2) cortante, +2 (1d4) cortante si atacó con ventaja.",
            "Shortbow": "A distancia +4, rango 80/320. 5 (1d6+2) perforante, +2 (1d4) perforante si atacó con ventaja."},
        "reacciones": {"Redirect Attack": "Cuando lo atacan y lo ve: intercambia el sitio con un aliado Pequeño o Mediano a 5 pies, que pasa a ser el objetivo del ataque."}},
    "kobold_warrior": {
        "rasgos": {"Pack Tactics": TACTICAS, "Sunlight Sensitivity": "Bajo la luz del sol tiene desventaja en pruebas de característica y tiradas de ataque."},
        "acciones": {"Dagger": "Cuerpo a cuerpo o a distancia +4, alcance 5 pies o rango 20/60. 4 (1d4+2) perforante."}},
    "bandit": {"acciones": {
        "Scimitar": "Cuerpo a cuerpo +3, alcance 5 pies. 4 (1d6+1) cortante.",
        "Light Crossbow": "A distancia +3, rango 80/320. 5 (1d8+1) perforante."}},
    "bandit_captain": {
        "acciones": {
            "Multiattack": "Dos ataques, con Cimitarra o Pistola en cualquier combinación.",
            "Scimitar": "Cuerpo a cuerpo +5, alcance 5 pies. 6 (1d6+3) cortante.",
            "Pistol": "A distancia +5, rango 30/90. 8 (1d10+3) perforante."},
        "reacciones": {"Parry": PARADA}},
    "guard": {"acciones": {"Spear": "Cuerpo a cuerpo o a distancia +3, alcance 5 pies o rango 20/60. 4 (1d6+1) perforante."}},
    "cultist": {"acciones": {"Ritual Sickle": "Cuerpo a cuerpo +3, alcance 5 pies. 3 (1d4+1) cortante más 1 necrótico."}},
    "cultist_fanatic": {"acciones": {
        "Pact Blade": "Cuerpo a cuerpo +4, alcance 5 pies. 6 (1d8+2) cortante más 7 (2d6) necrótico.",
        "Spellcasting": "Lanza con Sabiduría (CD 12, +4 al ataque de conjuro). A voluntad: Luz, Taumaturgia. 2/día: Orden imperiosa. 1/día: Inmovilizar persona."}},
    "skeleton": {"acciones": {
        "Shortsword": "Cuerpo a cuerpo +5, alcance 5 pies. 6 (1d6+3) perforante.",
        "Shortbow": "A distancia +5, rango 80/320. 6 (1d6+3) perforante."}},
    "zombie": {
        "rasgos": {"Undead Fortitude": "Si el daño lo deja a 0 PG, salvación de CON (CD 5 + daño recibido); si la supera queda a 1 PG. No funciona contra daño radiante ni críticos."},
        "acciones": {"Slam": "Cuerpo a cuerpo +3, alcance 5 pies. 5 (1d8+1) contundente."}},
    "ghoul": {"acciones": {
        "Multiattack": "Dos ataques de Mordisco.",
        "Bite": "Cuerpo a cuerpo +4, alcance 5 pies. 5 (1d6+2) perforante más 3 (1d6) necrótico.",
        "Claw": "Cuerpo a cuerpo +4, alcance 5 pies. 4 (1d4+2) cortante. Si el objetivo no es muerto viviente ni elfo: salvación de CON CD 10 o queda paralizado hasta el final de su siguiente turno."}},
    "wolf": {
        "rasgos": {"Pack Tactics": TACTICAS},
        "acciones": {"Bite": "Cuerpo a cuerpo +4, alcance 5 pies. 5 (1d6+2) perforante; si el objetivo es Mediano o menor, queda derribado."}},
    "dire_wolf": {
        "rasgos": {"Pack Tactics": TACTICAS},
        "acciones": {"Bite": "Cuerpo a cuerpo +5, alcance 5 pies. 8 (1d10+3) perforante; si el objetivo es Grande o menor, queda derribado."}},
    "worg": {"acciones": {"Bite": "Cuerpo a cuerpo +5, alcance 5 pies. 7 (1d8+3) perforante; el siguiente ataque contra el objetivo antes del próximo turno del huargo tiene ventaja."}},
    "giant_spider": {
        "rasgos": {"Spider Climb": "Trepa superficies difíciles, incluso por el techo, sin hacer pruebas.",
                   "Web Walker": "Ignora las restricciones de movimiento de las telarañas y sabe dónde está cualquier criatura que toque su misma telaraña."},
        "acciones": {
            "Bite": "Cuerpo a cuerpo +5, alcance 5 pies. 7 (1d8+3) perforante más 7 (2d6) veneno.",
            "Web (Recharge 5–6)": "Recarga 5–6. Una criatura que vea a 60 pies: salvación de DES CD 13 o queda apresada hasta que se destruya la telaraña (CA 10, 5 PG, vulnerable al fuego, inmune a veneno y psíquico)."}},
    "bugbear_warrior": {
        "rasgos": {"Abduct": "No gasta movimiento extra para mover a una criatura que tenga agarrada."},
        "acciones": {
            "Grab": "Cuerpo a cuerpo +4, alcance 10 pies. 9 (2d6+2) contundente; si el objetivo es Mediano o menor, queda agarrado (escapar CD 12).",
            "Light Hammer": "Cuerpo a cuerpo o a distancia +4 (con ventaja si tiene agarrado al objetivo), alcance 10 pies o rango 20/60. 9 (3d4+2) contundente."}},
    "hobgoblin_warrior": {
        "rasgos": {"Pack Tactics": TACTICAS},
        "acciones": {
            "Longsword": "Cuerpo a cuerpo +3, alcance 5 pies. 12 (2d10+1) cortante.",
            "Longbow": "A distancia +3, rango 150/600. 5 (1d8+1) perforante más 7 (3d4) veneno."}},
    "gnoll_warrior": {"acciones": {
        "Rend": "Cuerpo a cuerpo +4, alcance 5 pies. 5 (1d6+2) perforante.",
        "Bone Bow": "A distancia +3, rango 150/600. 6 (1d10+1) perforante."}},
    "ogre": {"acciones": {
        "Greatclub": "Cuerpo a cuerpo +6, alcance 5 pies. 13 (2d8+4) contundente.",
        "Javelin": "Cuerpo a cuerpo o a distancia +6, alcance 5 pies o rango 30/120. 11 (2d6+4) perforante."}},
    "owlbear": {"acciones": {
        "Multiattack": "Dos ataques de Desgarrar.",
        "Rend": "Cuerpo a cuerpo +7, alcance 5 pies. 14 (2d8+5) cortante."}},
    "tough": {
        "rasgos": {"Pack Tactics": TACTICAS},
        "acciones": {
            "Mace": "Cuerpo a cuerpo +4, alcance 5 pies. 5 (1d6+2) contundente.",
            "Heavy Crossbow": "A distancia +3, rango 100/400. 6 (1d10+1) perforante."}},
    "warrior_veteran": {
        "acciones": {
            "Multiattack": "Dos ataques de Mandoble o Ballesta pesada.",
            "Greatsword": "Cuerpo a cuerpo +5, alcance 5 pies. 10 (2d6+3) cortante.",
            "Heavy Crossbow": "A distancia +3, rango 100/400. 12 (2d10+1) perforante."},
        "reacciones": {"Parry": PARADA}},
    "scout": {"acciones": {
        "Multiattack": "Dos ataques, con Espada corta o Arco largo en cualquier combinación.",
        "Shortsword": "Cuerpo a cuerpo +4, alcance 5 pies. 5 (1d6+2) perforante.",
        "Longbow": "A distancia +4, rango 150/600. 6 (1d8+2) perforante."}},
}
