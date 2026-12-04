# Generates datos/srd/equipo.json (weapons, armor, packs, tools, gear) from the SRD 5.2.1 tables, in Spanish.
import json

# id, nombre, en, categoria, daño, tipo, propiedades, maestria, peso(lb), costo
W = [
 ("garrote","Garrote","Club","sencilla_cc","1d4","contundente",["ligera"],"lentitud",2,"1 PP"),
 ("daga","Daga","Dagger","sencilla_cc","1d4","perforante",["sutil","ligera","arrojadiza 20/60"],"mella",1,"2 PO"),
 ("gran_garrote","Gran garrote","Greatclub","sencilla_cc","1d8","contundente",["a dos manos"],"empujar",10,"2 PP"),
 ("hacha_de_mano","Hacha de mano","Handaxe","sencilla_cc","1d6","cortante",["ligera","arrojadiza 20/60"],"hostigar",2,"5 PO"),
 ("jabalina","Jabalina","Javelin","sencilla_cc","1d6","perforante",["arrojadiza 30/120"],"lentitud",2,"5 PP"),
 ("martillo_ligero","Martillo ligero","Light Hammer","sencilla_cc","1d4","contundente",["ligera","arrojadiza 20/60"],"mella",2,"2 PO"),
 ("maza","Maza","Mace","sencilla_cc","1d6","contundente",[],"debilitar",4,"5 PO"),
 ("baston","Bastón","Quarterstaff","sencilla_cc","1d6","contundente",["versátil (1d8)"],"derribar",4,"2 PP"),
 ("hoz","Hoz","Sickle","sencilla_cc","1d4","cortante",["ligera"],"mella",2,"1 PO"),
 ("lanza","Lanza","Spear","sencilla_cc","1d6","perforante",["arrojadiza 20/60","versátil (1d8)"],"debilitar",3,"1 PO"),
 ("dardo","Dardo","Dart","sencilla_d","1d4","perforante",["sutil","arrojadiza 20/60"],"hostigar",0.25,"5 PC"),
 ("ballesta_ligera","Ballesta ligera","Light Crossbow","sencilla_d","1d8","perforante",["munición 80/320 (virote)","carga","a dos manos"],"lentitud",5,"25 PO"),
 ("arco_corto","Arco corto","Shortbow","sencilla_d","1d6","perforante",["munición 80/320 (flecha)","a dos manos"],"hostigar",2,"25 PO"),
 ("honda","Honda","Sling","sencilla_d","1d4","contundente",["munición 30/120 (bala)"],"lentitud",0,"1 PP"),
 ("hacha_de_batalla","Hacha de batalla","Battleaxe","marcial_cc","1d8","cortante",["versátil (1d10)"],"derribar",4,"10 PO"),
 ("mangual","Mangual","Flail","marcial_cc","1d8","contundente",[],"debilitar",2,"10 PO"),
 ("guja","Guja","Glaive","marcial_cc","1d10","cortante",["pesada","alcance","a dos manos"],"rozar",6,"20 PO"),
 ("gran_hacha","Gran hacha","Greataxe","marcial_cc","1d12","cortante",["pesada","a dos manos"],"hender",7,"30 PO"),
 ("mandoble","Mandoble","Greatsword","marcial_cc","2d6","cortante",["pesada","a dos manos"],"rozar",6,"50 PO"),
 ("alabarda","Alabarda","Halberd","marcial_cc","1d10","cortante",["pesada","alcance","a dos manos"],"hender",6,"20 PO"),
 ("lanza_de_caballeria","Lanza de caballería","Lance","marcial_cc","1d10","perforante",["pesada","alcance","a dos manos (salvo montado)"],"derribar",6,"10 PO"),
 ("espada_larga","Espada larga","Longsword","marcial_cc","1d8","cortante",["versátil (1d10)"],"debilitar",3,"15 PO"),
 ("mazo","Mazo","Maul","marcial_cc","2d6","contundente",["pesada","a dos manos"],"derribar",10,"10 PO"),
 ("lucero_del_alba","Lucero del alba","Morningstar","marcial_cc","1d8","perforante",[],"debilitar",4,"15 PO"),
 ("pica","Pica","Pike","marcial_cc","1d10","perforante",["pesada","alcance","a dos manos"],"empujar",18,"5 PO"),
 ("estoque","Estoque","Rapier","marcial_cc","1d8","perforante",["sutil"],"hostigar",2,"25 PO"),
 ("cimitarra","Cimitarra","Scimitar","marcial_cc","1d6","cortante",["sutil","ligera"],"mella",3,"25 PO"),
 ("espada_corta","Espada corta","Shortsword","marcial_cc","1d6","perforante",["sutil","ligera"],"hostigar",2,"10 PO"),
 ("tridente","Tridente","Trident","marcial_cc","1d8","perforante",["arrojadiza 20/60","versátil (1d10)"],"derribar",4,"5 PO"),
 ("martillo_de_guerra","Martillo de guerra","Warhammer","marcial_cc","1d8","contundente",["versátil (1d10)"],"empujar",5,"15 PO"),
 ("pico_de_guerra","Pico de guerra","War Pick","marcial_cc","1d8","perforante",["versátil (1d10)"],"debilitar",2,"5 PO"),
 ("latigo","Látigo","Whip","marcial_cc","1d4","cortante",["sutil","alcance"],"lentitud",3,"2 PO"),
 ("cerbatana","Cerbatana","Blowgun","marcial_d","1","perforante",["munición 25/100 (aguja)","carga"],"hostigar",1,"10 PO"),
 ("ballesta_de_mano","Ballesta de mano","Hand Crossbow","marcial_d","1d6","perforante",["munición 30/120 (virote)","ligera","carga"],"hostigar",3,"75 PO"),
 ("ballesta_pesada","Ballesta pesada","Heavy Crossbow","marcial_d","1d10","perforante",["munición 100/400 (virote)","pesada","carga","a dos manos"],"empujar",18,"50 PO"),
 ("arco_largo","Arco largo","Longbow","marcial_d","1d8","perforante",["munición 150/600 (flecha)","pesada","a dos manos"],"lentitud",2,"50 PO"),
 ("mosquete","Mosquete","Musket","marcial_d","1d12","perforante",["munición 40/120 (bala)","carga","a dos manos"],"lentitud",10,"500 PO"),
 ("pistola","Pistola","Pistol","marcial_d","1d10","perforante",["munición 30/90 (bala)","carga"],"hostigar",3,"250 PO"),
]
CATS = {"sencilla_cc": ("sencilla", "cuerpo a cuerpo"), "sencilla_d": ("sencilla", "a distancia"),
        "marcial_cc": ("marcial", "cuerpo a cuerpo"), "marcial_d": ("marcial", "a distancia")}
armas = [{"id": i, "nombre": n, "en": e, "tipo": "arma", "categoria": CATS[c][0], "alcance": CATS[c][1],
          "dano": d, "tipoDano": t, "propiedades": p, "maestria": m, "peso": w, "costo": cost}
         for i, n, e, c, d, t, p, m, w, cost in W]

# id, nombre, en, tipo, ca base, máx Des (None = sin límite, 0 = no suma), fuerza, sigilo desventaja, peso, costo
A = [
 ("acolchada","Armadura acolchada","Padded Armor","ligera",11,None,0,True,8,"5 PO"),
 ("cuero","Armadura de cuero","Leather Armor","ligera",11,None,0,False,10,"10 PO"),
 ("cuero_tachonado","Armadura de cuero tachonado","Studded Leather Armor","ligera",12,None,0,False,13,"45 PO"),
 ("pieles","Armadura de pieles","Hide Armor","media",12,2,0,False,12,"10 PO"),
 ("camisote_de_mallas","Camisote de mallas","Chain Shirt","media",13,2,0,False,20,"50 PO"),
 ("escamas","Cota de escamas","Scale Mail","media",14,2,0,True,45,"50 PO"),
 ("coraza","Coraza","Breastplate","media",14,2,0,False,20,"400 PO"),
 ("media_armadura","Media armadura","Half Plate Armor","media",15,2,0,True,40,"750 PO"),
 ("cota_de_anillas","Cota de anillas","Ring Mail","pesada",14,0,0,True,40,"30 PO"),
 ("cota_de_mallas","Cota de mallas","Chain Mail","pesada",16,0,13,True,55,"75 PO"),
 ("bandas","Armadura de bandas","Splint Armor","pesada",17,0,15,True,60,"200 PO"),
 ("placas","Armadura de placas","Plate Armor","pesada",18,0,15,True,65,"1500 PO"),
]
armaduras = [{"id": i, "nombre": n, "en": e, "tipo": "armadura", "categoria": t, "caBase": ca, "maxDes": md,
              "fuerzaMinima": f or None, "desventajaSigilo": s, "peso": w, "costo": c} for i, n, e, t, ca, md, f, s, w, c in A]
armaduras.append({"id": "escudo", "nombre": "Escudo", "en": "Shield", "tipo": "armadura", "categoria": "escudo",
                  "bonoCa": 2, "peso": 6, "costo": "10 PO"})

# Packs (contents from the SRD)
paquetes = [
 {"id": "paquete_ladron", "nombre": "Paquete de ladrón", "en": "Burglar’s Pack", "costo": "16 PO",
  "contenido": "Mochila, cojinetes de bolas, campana, 10 velas, palanca, linterna sorda, 7 frascos de aceite, raciones para 5 días, cuerda, yesquero y odre"},
 {"id": "paquete_diplomatico", "nombre": "Paquete de diplomático", "en": "Diplomat’s Pack", "costo": "39 PO",
  "contenido": "Cofre, ropa fina, tinta, 5 plumas, lámpara, 2 estuches para mapas o pergaminos, 4 frascos de aceite, 5 hojas de papel, 5 hojas de pergamino, perfume y yesquero"},
 {"id": "paquete_explorador_mazmorras", "nombre": "Paquete de explorador de mazmorras", "en": "Dungeoneer’s Pack", "costo": "12 PO",
  "contenido": "Mochila, abrojos, palanca, 2 frascos de aceite, raciones para 10 días, cuerda, yesquero, 10 antorchas y odre"},
 {"id": "paquete_artista", "nombre": "Paquete de artista", "en": "Entertainer’s Pack", "costo": "40 PO",
  "contenido": "Mochila, saco de dormir, campana, linterna de ojo de buey, 3 disfraces, espejo, 8 frascos de aceite, raciones para 9 días, yesquero y odre"},
 {"id": "paquete_explorador", "nombre": "Paquete de explorador", "en": "Explorer’s Pack", "costo": "10 PO",
  "contenido": "Mochila, saco de dormir, 2 frascos de aceite, raciones para 10 días, cuerda, yesquero, 10 antorchas y odre"},
 {"id": "paquete_sacerdote", "nombre": "Paquete de sacerdote", "en": "Priest’s Pack", "costo": "33 PO",
  "contenido": "Mochila, manta, agua bendita, lámpara, raciones para 7 días, túnica y yesquero"},
 {"id": "paquete_erudito", "nombre": "Paquete de erudito", "en": "Scholar’s Pack", "costo": "40 PO",
  "contenido": "Mochila, libro, tinta, pluma, lámpara, 10 frascos de aceite, 10 hojas de pergamino y yesquero"},
]
for p in paquetes: p["tipo"] = "paquete"

# Other items that appear in starting equipment
otros = [
 ("simbolo_sagrado","Símbolo sagrado","Holy Symbol","foco"), ("foco_druidico","Foco druídico","Druidic Focus","foco"),
 ("foco_arcano","Foco arcano","Arcane Focus","foco"), ("libro_de_conjuros","Libro de conjuros","Spellbook","foco"),
 ("flechas","Flechas","Arrows","municion"), ("carcaj","Carcaj","Quiver","equipo"), ("tunica","Túnica","Robe","ropa"),
 ("libro","Libro","Book","equipo"), ("pergamino","Pergamino (hoja)","Parchment","equipo"), ("palanca","Palanca","Crowbar","equipo"),
 ("bolsa","Bolsa","Pouch","equipo"), ("ropa_de_viaje","Ropa de viaje","Traveler’s Clothes","ropa"),
 ("botiquin","Botiquín de sanador","Healer’s Kit","equipo"),
]
objetos = [{"id": i, "nombre": n, "en": e, "tipo": t} for i, n, e, t in otros]

herramientas = [
 {"id": "herramientas_de_ladron", "nombre": "Herramientas de ladrón", "en": "Thieves’ Tools", "grupo": "otras"},
 {"id": "utiles_de_herbolario", "nombre": "Útiles de herbolario", "en": "Herbalism Kit", "grupo": "otras"},
 {"id": "utiles_de_caligrafo", "nombre": "Útiles de calígrafo", "en": "Calligrapher’s Supplies", "grupo": "artesano"},
 {"id": "herramientas_de_herrero", "nombre": "Herramientas de herrero", "en": "Smith’s Tools", "grupo": "artesano"},
 {"id": "herramientas_de_carpintero", "nombre": "Herramientas de carpintero", "en": "Carpenter’s Tools", "grupo": "artesano"},
 {"id": "utiles_de_alquimista", "nombre": "Útiles de alquimista", "en": "Alchemist’s Supplies", "grupo": "artesano"},
 {"id": "utensilios_de_cocinero", "nombre": "Utensilios de cocinero", "en": "Cook’s Utensils", "grupo": "artesano"},
 {"id": "utiles_de_pintor", "nombre": "Útiles de pintor", "en": "Painter’s Supplies", "grupo": "artesano"},
 {"id": "juego_de_dados", "nombre": "Juego de dados", "en": "Dice", "grupo": "juego"},
 {"id": "juego_de_cartas", "nombre": "Baraja de cartas", "en": "Playing Cards", "grupo": "juego"},
 {"id": "laud", "nombre": "Laúd", "en": "Lute", "grupo": "instrumento"},
 {"id": "flauta", "nombre": "Flauta", "en": "Flute", "grupo": "instrumento"},
 {"id": "tambor", "nombre": "Tambor", "en": "Drum", "grupo": "instrumento"},
 {"id": "lira", "nombre": "Lira", "en": "Lyre", "grupo": "instrumento"},
]
for h in herramientas: h["tipo"] = "herramienta"

maestrias = {
 "hender": "Cleave: si golpeas a una criatura, puedes hacer un segundo ataque contra otra criatura a 5 pies de la primera (sin sumar tu modificador al daño). Una vez por turno.",
 "rozar": "Graze: si fallas, el objetivo recibe daño igual al modificador de característica que usaste.",
 "mella": "Nick: el ataque extra de la propiedad Ligera forma parte de tu acción de Ataque, no de tu acción adicional. Una vez por turno.",
 "empujar": "Push: si golpeas, puedes empujar al objetivo hasta 10 pies en línea recta si es Grande o más pequeño.",
 "debilitar": "Sap: si golpeas, el objetivo tiene desventaja en su siguiente tirada de ataque antes de tu próximo turno.",
 "lentitud": "Slow: si golpeas y causas daño, la velocidad del objetivo baja 10 pies hasta el inicio de tu próximo turno.",
 "derribar": "Topple: si golpeas, el objetivo hace una salvación de Constitución (CD 8 + tu modificador + competencia) o queda Derribado.",
 "hostigar": "Vex: si golpeas y causas daño, tienes ventaja en tu siguiente ataque contra ese objetivo antes del final de tu próximo turno."
}

json.dump({"fuente": "SRD 5.2.1 (CC-BY-4.0)", "armas": armas, "armaduras": armaduras, "paquetes": paquetes,
           "objetos": objetos, "herramientas": herramientas, "maestrias": maestrias},
          open("datos/srd/equipo.json", "w"), ensure_ascii=False, indent=1)
print(len(armas), "armas,", len(armaduras), "armaduras,", len(paquetes), "paquetes")
