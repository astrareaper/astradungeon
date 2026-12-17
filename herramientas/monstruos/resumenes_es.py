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

# Batch 2 (2026-12-16): mid-level classics.
SENSIBLE_SOL = "Bajo la luz del sol tiene desventaja en pruebas de característica y tiradas de ataque."
TREPAR = "Trepa superficies difíciles, incluso por el techo, sin hacer pruebas."
RESUMENES.update({
    "troll": {
        "rasgos": {
            "Loathsome Limbs (4/Day)": "4/día. Si acaba un turno Maltrecho y recibió 15+ de daño cortante en ese turno, pierde un miembro que cae en su espacio y actúa como Miembro de trol tras su turno. Tiene 1 nivel de Cansancio por miembro perdido; le vuelven a crecer al recuperar PG.",
            "Regeneration": "Recupera 15 PG al empezar cada turno, salvo si el turno anterior recibió daño de ácido o fuego. Solo muere si empieza su turno a 0 PG y no se regenera."},
        "acciones": {"Multiattack": "Tres ataques de Desgarrar.", "Rend": "Cuerpo a cuerpo +7, alcance 10 pies. 11 (2d6+4) cortante."}},
    "wight": {
        "rasgos": {"Sunlight Sensitivity": SENSIBLE_SOL},
        "acciones": {
            "Multiattack": "Dos ataques con Espada o Arco necróticos en cualquier combinación; puede cambiar uno por Drenar vida.",
            "Necrotic Sword": "Cuerpo a cuerpo +4, alcance 5 pies. 6 (1d8+2) cortante más 4 (1d8) necrótico.",
            "Necrotic Bow": "A distancia +4, rango 150/600. 6 (1d8+2) perforante más 4 (1d8) necrótico.",
            "Life Drain": "Una criatura a 5 pies: salvación de CON CD 13 o 6 (1d8+2) necrótico y su máximo de PG baja en lo mismo. Un humanoide que muera así se alza como zombi suyo en 24 horas (máximo doce)."}},
    "mummy": {"acciones": {
        "Multiattack": "Dos ataques de Puño putrefacto y usa Mirada aterradora.",
        "Rotting Fist": "Cuerpo a cuerpo +5, alcance 5 pies. 8 (1d10+3) contundente más 10 (3d6) necrótico y el objetivo queda maldito: no recupera PG, su máximo no se restaura con descanso largo y baja 10 (3d6) cada 24 horas. Si llega a 0 PG por este ataque, muere y se vuelve polvo.",
        "Dreadful Glare": "Una criatura que vea a 60 pies: salvación de SAB CD 11 o asustada hasta el final del siguiente turno de la momia. Si la supera, es inmune 24 horas."}},
    "minotaur_of_baphomet": {"acciones": {
        "Abyssal Glaive": "Cuerpo a cuerpo +6, alcance 10 pies. 10 (1d12+4) cortante más 10 (3d6) necrótico.",
        "Gore (Recharge 5–6)": "Recarga 5–6. Cuerpo a cuerpo +6, alcance 5 pies. 18 (4d6+4) perforante; si avanzó 10+ pies en línea recta hacia un objetivo Grande o menor: +10 (3d6) perforante y queda derribado."}},
    "basilisk": {"acciones": {"Bite": "Cuerpo a cuerpo +5, alcance 5 pies. 10 (2d6+3) perforante más 7 (2d6) veneno."}},
    "manticore": {"acciones": {
        "Multiattack": "Tres ataques, con Desgarrar o Púa de la cola en cualquier combinación.",
        "Rend": "Cuerpo a cuerpo +5, alcance 5 pies. 7 (1d8+3) cortante.",
        "Tail Spike": "A distancia +5, rango 100/200. 7 (1d8+3) perforante."}},
    "werewolf": {
        "rasgos": {"Pack Tactics": TACTICAS},
        "acciones": {
            "Multiattack": "Dos ataques, con Arañazo o Arco largo en cualquier combinación; puede cambiar uno por Mordisco.",
            "Bite (Wolf or Hybrid Form Only)": "Solo en forma de lobo o híbrida. Cuerpo a cuerpo +5, alcance 5 pies. 12 (2d8+3) perforante. Un humanoide: salvación de CON CD 12 o queda maldito (si cae a 0 PG se vuelve hombre lobo a las órdenes del DM, con 10 PG); si la supera, inmune 24 horas.",
            "Scratch": "Cuerpo a cuerpo +5, alcance 5 pies. 10 (2d6+3) cortante.",
            "Longbow (Humanoid or Hybrid Form Only)": "Solo en forma humanoide o híbrida. A distancia +4, rango 150/600. 11 (2d8+2) perforante."}},
    "hell_hound": {
        "rasgos": {"Pack Tactics": TACTICAS},
        "acciones": {
            "Multiattack": "Dos ataques de Mordisco.",
            "Bite": "Cuerpo a cuerpo +5, alcance 5 pies. 7 (1d8+3) perforante más 3 (1d6) fuego.",
            "Fire Breath (Recharge 5–6)": "Recarga 5–6. Cono de 15 pies: salvación de DES CD 12, 17 (5d6) fuego; mitad si la supera."}},
    "gargoyle": {
        "rasgos": {"Flyby": "No provoca ataques de oportunidad al salir volando del alcance de un enemigo."},
        "acciones": {"Multiattack": "Dos ataques de Garra.", "Claw": "Cuerpo a cuerpo +4, alcance 5 pies. 7 (2d4+2) cortante."}},
    "shadow": {
        "rasgos": {"Amorphous": "Pasa por huecos de 1 pulgada sin gastar movimiento extra.", "Sunlight Weakness": "Bajo la luz del sol tiene desventaja en las pruebas de d20."},
        "acciones": {"Draining Swipe": "Cuerpo a cuerpo +4, alcance 5 pies. 5 (1d6+2) necrótico y la Fuerza del objetivo baja 1d4; muere si llega a 0. Un humanoide muerto así se alza como sombra en 1d4 horas."}},
    "specter": {
        "rasgos": {"Incorporeal Movement": "Atraviesa criaturas y objetos como terreno difícil; si acaba su turno dentro de un objeto recibe 5 (1d10) de fuerza.", "Sunlight Sensitivity": SENSIBLE_SOL},
        "acciones": {"Life Drain": "Cuerpo a cuerpo +4, alcance 5 pies. 7 (2d6) necrótico y el máximo de PG del objetivo baja en lo mismo."}},
    "ettercap": {
        "rasgos": {"Spider Climb": TREPAR, "Web Walker": "Ignora las restricciones de movimiento de las telarañas y sabe dónde está cualquier criatura que toque su misma telaraña."},
        "acciones": {
            "Multiattack": "Un ataque de Mordisco y uno de Garra.",
            "Bite": "Cuerpo a cuerpo +4, alcance 5 pies. 5 (1d6+2) perforante más 2 (1d4) veneno; envenenado hasta el inicio del siguiente turno del ettercap.",
            "Claw": "Cuerpo a cuerpo +4, alcance 5 pies. 7 (2d4+2) cortante.",
            "Web Strand (Recharge 5–6)": "Recarga 5–6. Una criatura Grande o menor que vea a 30 pies: salvación de DES CD 12 o apresada hasta que se destruya la telaraña (CA 10, 5 PG, vulnerable al fuego, inmune a contundente, veneno y psíquico)."}},
    "harpy": {"acciones": {
        "Claw": "Cuerpo a cuerpo +3, alcance 5 pies. 6 (2d4+1) cortante.",
        "Luring Song": "Concentración. Humanoides y gigantes a 300 pies: salvación de SAB CD 11 o hechizados e incapacitados, caminando hacia la arpía por la ruta más directa (sin evitar ataques de oportunidad). Repiten la salvación al final de cada turno, antes de entrar en terreno dañino y al recibir daño de otra fuente. Si la superan, inmunes 24 horas."}},
    "bugbear_stalker": {
        "rasgos": {"Abduct": "No gasta movimiento extra para mover a una criatura que tenga agarrada."},
        "acciones": {
            "Multiattack": "Dos ataques de Jabalina o Lucero del alba.",
            "Javelin": "Cuerpo a cuerpo o a distancia +5, alcance 10 pies o rango 30/120. 13 (3d6+3) perforante.",
            "Morningstar": "Cuerpo a cuerpo +5 (con ventaja si tiene agarrado al objetivo), alcance 10 pies. 12 (2d8+3) perforante."}},
    "hobgoblin_captain": {
        "rasgos": {"Aura of Authority": "Mientras no esté incapacitado, él y sus aliados a 10 pies tienen ventaja en tiradas de ataque y de salvación."},
        "acciones": {
            "Multiattack": "Dos ataques, con Mandoble o Arco largo en cualquier combinación.",
            "Greatsword": "Cuerpo a cuerpo +4, alcance 5 pies. 9 (2d6+2) cortante más 3 (1d6) veneno.",
            "Longbow": "A distancia +4, rango 150/600. 6 (1d8+2) perforante más 5 (2d4) veneno."}},
    "knight": {
        "acciones": {
            "Multiattack": "Dos ataques, con Mandoble o Ballesta pesada en cualquier combinación.",
            "Greatsword": "Cuerpo a cuerpo +5, alcance 5 pies. 10 (2d6+3) cortante más 4 (1d8) radiante.",
            "Heavy Crossbow": "A distancia +2, rango 100/400. 11 (2d10) perforante más 4 (1d8) radiante."},
        "reacciones": {"Parry": PARADA}},
    "priest": {"acciones": {
        "Multiattack": "Dos ataques, con Maza o Llama radiante en cualquier combinación.",
        "Mace": "Cuerpo a cuerpo +5, alcance 5 pies. 6 (1d6+3) contundente más 5 (2d4) radiante.",
        "Radiant Flame": "A distancia +5, rango 60 pies. 11 (2d10) radiante.",
        "Spellcasting": "Lanza con Sabiduría (CD 13). A voluntad: Luz, Taumaturgia. 1/día: Espíritus guardianes."}},
    "berserker": {
        "rasgos": {"Bloodied Frenzy": "Mientras esté Maltrecho tiene ventaja en tiradas de ataque y de salvación."},
        "acciones": {"Greataxe": "Cuerpo a cuerpo +5, alcance 5 pies. 9 (1d12+3) cortante."}},
    "gelatinous_cube": {
        "rasgos": {
            "Ooze Cube": "Ocupa todo su espacio y es transparente. Quien entre en él sufre Engullir con desventaja en la salvación. Dentro hay cobertura total; caben una criatura Grande o cuatro Medianas o Pequeñas. Con una acción, alguien a 5 pies puede sacar a una criatura u objeto con FUE (Atletismo) CD 12, recibiendo 10 (3d6) de ácido.",
            "Transparent": "Si no lo han visto moverse o actuar, hace falta SAB (Percepción) CD 15 para notarlo, aunque esté a la vista."},
        "acciones": {
            "Pseudopod": "Cuerpo a cuerpo +4, alcance 5 pies. 12 (3d6+2) ácido.",
            "Engulf": "Se mueve hasta su velocidad sin provocar ataques de oportunidad, entrando en espacios de criaturas Grandes o menores si caben. Cada una: salvación de DES CD 12 o 10 (3d6) ácido y queda engullida (asfixiándose, apresada, sin componentes verbales, 10 (3d6) ácido al inicio de cada turno del cubo; escapa con una acción y FUE (Atletismo) CD 12). Si la supera: mitad y sale a un espacio a 5 pies."}},
    "mimic": {
        "rasgos": {"Adhesive (Object Form Only)": "En forma de objeto se pega a lo que lo toca: una criatura Enorme o menor queda agarrada (escapar CD 13, con desventaja)."},
        "acciones": {
            "Bite": "Cuerpo a cuerpo +5 (con ventaja si tiene agarrado al objetivo), alcance 5 pies. 7 (1d8+3) perforante, o 12 (2d8+3) si lo tiene agarrado, más 4 (1d8) ácido.",
            "Pseudopod": "Cuerpo a cuerpo +5, alcance 5 pies. 7 (1d8+3) contundente más 4 (1d8) ácido; un objetivo Grande o menor queda agarrado (escapar CD 13, con desventaja)."}},
})
