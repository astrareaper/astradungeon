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

# Spellcasting focuses (price varies with the form)
otros = [
 ("simbolo_sagrado","Símbolo sagrado","Holy Symbol","foco","5 PO"), ("foco_druidico","Foco druídico","Druidic Focus","foco","1 PO"),
 ("foco_arcano","Foco arcano","Arcane Focus","foco","10 PO"), ("libro_de_conjuros","Libro de conjuros","Spellbook","foco","50 PO"),
]
objetos = [{"id": i, "nombre": n, "en": e, "tipo": t, "costo": c} for i, n, e, t, c in otros]

# Adventuring gear (SRD 5.2.1 "Adventuring Gear" and "Ammunition"), Spanish names and our own short summaries.
# id, nombre, en, costo, peso (lb), consumible, resumen. Ammunition is counted one by one: `lote` = how many the price buys.
G = [
 ("acido","Ácido (vial)","Acid","25 PO",1,True,"Sustituye un ataque: lánzalo a 20 pies; salvación de Destreza o 2d6 de daño de ácido."),
 ("fuego_de_alquimista","Fuego de alquimista (frasco)","Alchemist’s Fire","50 PO",1,True,"Sustituye un ataque: lánzalo a 20 pies; salvación de Destreza o 1d4 de fuego y empieza a arder."),
 ("antitoxina","Antitoxina (vial)","Antitoxin","50 PO",0,True,"Acción adicional: ventaja en salvaciones contra el estado Envenenado durante 1 hora."),
 ("mochila","Mochila","Backpack","2 PO",5,False,"Lleva hasta 30 libras. También sirve de alforja."),
 ("cojinetes_de_bolas","Cojinetes de bolas","Ball Bearings","1 PO",2,False,"Cubren un cuadrado de 10 pies; quien entra hace salvación de Destreza CD 10 o cae Derribado."),
 ("barril","Barril","Barrel","2 PO",70,False,"Contiene hasta 40 galones de líquido o 4 pies cúbicos de mercancía."),
 ("cesta","Cesta","Basket","4 PP",2,False,"Lleva hasta 40 libras."),
 ("saco_de_dormir","Saco de dormir","Bedroll","1 PO",7,False,"Dentro de él superas automáticamente las salvaciones contra frío extremo."),
 ("campana","Campana","Bell","1 PO",0,False,"Se oye hasta a 60 pies."),
 ("manta","Manta","Blanket","5 PP",3,False,"Envuelto en ella tienes ventaja en salvaciones contra frío extremo."),
 ("polipasto","Polipasto","Block and Tackle","1 PO",5,False,"Te deja alzar hasta cuatro veces el peso que levantas normalmente."),
 ("libro","Libro","Book","25 PO",5,False,"Si es de no ficción y exacto, +5 a pruebas de Inteligencia sobre su tema."),
 ("botella_de_cristal","Botella de cristal","Bottle, Glass","2 PO",2,False,"Contiene hasta pinta y media."),
 ("cubo","Cubo","Bucket","5 PC",2,False,"Contiene medio pie cúbico."),
 ("abrojos","Abrojos","Caltrops","1 PO",2,False,"Cubren un cuadrado de 5 pies; salvación de Destreza CD 15 o 1 de daño perforante y velocidad 0."),
 ("vela","Vela","Candle","1 PC",0,True,"Luz brillante en 5 pies y tenue 5 pies más durante 1 hora."),
 ("estuche_de_virotes","Estuche de virotes","Case, Crossbow Bolt","1 PO",1,False,"Guarda hasta 20 virotes."),
 ("estuche_para_mapas","Estuche para mapas o pergaminos","Case, Map or Scroll","1 PO",1,False,"Guarda hasta 10 hojas de papel o 5 de pergamino."),
 ("cadena","Cadena","Chain","5 PO",10,False,"Puede atar a una criatura agarrada o incapacitada (Atletismo CD 13); romperla pide Fuerza CD 20."),
 ("cofre","Cofre","Chest","5 PO",25,False,"Contiene hasta 12 pies cúbicos."),
 ("equipo_de_escalada","Equipo de escalada","Climber’s Kit","25 PO",12,False,"Te anclas: no caes más de 25 pies desde el punto de anclaje."),
 ("ropa_fina","Ropa fina","Clothes, Fine","15 PO",6,False,"Telas caras; algunos lugares solo admiten a quien la lleva."),
 ("ropa_de_viaje","Ropa de viaje","Clothes, Traveler’s","2 PO",4,False,"Ropa resistente para viajar."),
 ("bolsa_de_componentes","Bolsa de componentes","Component Pouch","25 PO",2,False,"Guarda los componentes materiales gratuitos de tus conjuros."),
 ("disfraz","Disfraz","Costume","5 PO",4,False,"Ventaja en pruebas para hacerte pasar por quien representa."),
 ("palanca","Palanca","Crowbar","2 PO",5,False,"Ventaja en pruebas de Fuerza donde sirva hacer palanca."),
 ("frasco","Frasco","Flask","2 PC",1,False,"Contiene hasta 1 pinta."),
 ("garfio","Garfio","Grappling Hook","2 PO",4,False,"Lánzalo hasta 50 pies (Acrobacias CD 13); con una cuerda puedes trepar."),
 ("botiquin","Botiquín de sanador","Healer’s Kit","5 PO",3,False,"Diez usos: estabiliza a una criatura a 0 PG sin tirar Medicina."),
 ("agua_bendita","Agua bendita (frasco)","Holy Water","25 PO",1,True,"Sustituye un ataque: a 20 pies; salvación de Destreza o 2d8 radiante a infernales y muertos vivientes."),
 ("trampa_de_caza","Trampa de caza","Hunting Trap","5 PO",25,False,"Salvación de Destreza CD 13 o 1d4 perforante y queda atrapado; liberarse pide Atletismo CD 13."),
 ("tinta","Tinta (frasco)","Ink","10 PO",0,False,"Alcanza para unas 500 páginas."),
 ("pluma","Pluma","Ink Pen","2 PC",0,False,"Para escribir o dibujar con tinta."),
 ("jarra","Jarra","Jug","2 PC",4,False,"Contiene hasta 1 galón."),
 ("escalera","Escalera de mano","Ladder","1 PP",25,False,"Mide 10 pies."),
 ("lampara","Lámpara","Lamp","5 PP",1,False,"Quema aceite: luz brillante en 15 pies y tenue 30 pies más."),
 ("linterna_ojo_de_buey","Linterna de ojo de buey","Lantern, Bullseye","10 PO",2,False,"Quema aceite: luz brillante en un cono de 60 pies y tenue 60 pies más."),
 ("linterna_sorda","Linterna sorda","Lantern, Hooded","5 PO",2,False,"Quema aceite: luz brillante en 30 pies y tenue 30 más; se puede tapar."),
 ("candado","Candado","Lock","10 PO",1,False,"Con llave; sin ella, herramientas de ladrón y CD 15."),
 ("lupa","Lupa","Magnifying Glass","100 PO",0,False,"Ventaja para tasar o examinar objetos con mucho detalle."),
 ("grilletes","Grilletes","Manacles","2 PO",6,False,"Atan a una criatura agarrada o incapacitada; desventaja en ataques mientras los lleva."),
 ("mapa","Mapa","Map","1 PO",0,False,"Si es exacto, +5 a Supervivencia para orientarte en ese lugar."),
 ("espejo","Espejo","Mirror","5 PO",0.5,False,"Para mirar tras las esquinas o hacer señales con la luz."),
 ("red","Red","Net","1 PO",3,False,"Sustituye un ataque: a 15 pies; salvación de Destreza o queda Apresado."),
 ("aceite","Aceite (frasco)","Oil","1 PP",1,True,"Combustible para 6 horas de lámpara, o se lanza o derrama para que arda (5 de fuego)."),
 ("papel","Papel (hoja)","Paper","2 PP",0,True,"Unas 250 palabras escritas a mano."),
 ("pergamino","Pergamino (hoja)","Parchment","1 PP",0,True,"Unas 250 palabras escritas a mano."),
 ("perfume","Perfume (vial)","Perfume","5 PO",0,True,"1 hora de ventaja en Persuasión con humanoides indiferentes a 5 pies."),
 ("veneno_basico","Veneno básico (vial)","Poison, Basic","100 PO",0,True,"Acción adicional: impregna un arma o 3 municiones; +1d4 de veneno durante 1 minuto."),
 ("pertiga","Pértiga","Pole","5 PC",7,False,"Mide 10 pies; ventaja en Atletismo para saltar con ella."),
 ("olla_de_hierro","Olla de hierro","Pot, Iron","2 PO",10,False,"Contiene hasta 1 galón."),
 ("pocion_de_curacion","Poción de curación","Potion of Healing","50 PO",0.5,True,"Objeto mágico. Acción adicional para beberla o darla: recupera 2d4 + 2 PG."),
 ("bolsa","Bolsa","Pouch","5 PP",1,False,"Lleva hasta 6 libras."),
 ("carcaj","Carcaj","Quiver","1 PO",1,False,"Guarda hasta 20 flechas."),
 ("ariete_portatil","Ariete portátil","Ram, Portable","4 PO",35,False,"+4 a la prueba de Fuerza para derribar puertas; con ayuda, ventaja."),
 ("raciones","Raciones (1 día)","Rations","5 PP",2,True,"Comida de viaje para un día."),
 ("tunica","Túnica","Robe","1 PO",4,False,"Prenda ceremonial u oficial; algunos lugares la exigen."),
 ("cuerda","Cuerda","Rope","1 PO",5,False,"Atar nudos (Juego de manos CD 10) o a una criatura agarrada; romperla pide Fuerza CD 20."),
 ("saco","Saco","Sack","1 PC",0.5,False,"Lleva hasta 30 libras."),
 ("pala","Pala","Shovel","2 PO",5,False,"Cava un hoyo de 5 pies por lado en 1 hora."),
 ("silbato","Silbato","Signal Whistle","5 PC",0,False,"Se oye hasta a 600 pies."),
 ("pergamino_conjuro_truco","Pergamino de conjuro (truco)","Spell Scroll (Cantrip)","30 PO",0,True,"Objeto mágico: lanza el truco escrito si está en tu lista (CD 13, +5). Se deshace al usarlo."),
 ("pergamino_conjuro_1","Pergamino de conjuro (nivel 1)","Spell Scroll (Level 1)","50 PO",0,True,"Objeto mágico: lanza el conjuro de nivel 1 escrito si está en tu lista (CD 13, +5). Se deshace al usarlo."),
 ("clavos_de_hierro","Clavos de hierro (10)","Spikes, Iron","1 PO",5,False,"Para atrancar puertas o atar cuerdas y cadenas."),
 ("catalejo","Catalejo","Spyglass","1000 PO",1,False,"Amplía al doble lo que miras."),
 ("cordel","Cordel","String","1 PP",0,False,"10 pies de cordel."),
 ("tienda_de_campana","Tienda de campaña","Tent","2 PO",20,False,"Para dos criaturas Pequeñas o Medianas."),
 ("yesquero","Yesquero","Tinderbox","5 PP",1,False,"Enciende velas, lámparas o antorchas con una acción adicional."),
 ("antorcha","Antorcha","Torch","1 PC",1,True,"1 hora de luz brillante en 20 pies y tenue 20 más; como arma, 1 de fuego."),
 ("vial","Vial","Vial","1 PO",0,False,"Contiene hasta 4 onzas."),
 ("odre","Odre","Waterskin","2 PP",5,False,"Lleva agua para el viaje."),
 # ammunition: one per unit, price for the bundle
 ("flechas","Flechas","Arrows","1 PO (20)",0.05,True,"Munición de arco. Se guardan en carcaj.",20),
 ("virotes","Virotes","Bolts","1 PO (20)",0.075,True,"Munición de ballesta. Se guardan en estuche.",20),
 ("balas_de_honda","Balas de honda","Bullets, Sling","4 PC (20)",0.075,True,"Munición de honda. Se guardan en bolsa.",20),
 ("balas_de_fuego","Balas de arma de fuego","Bullets, Firearm","3 PO (10)",0.2,True,"Munición de pistola o mosquete. Se guardan en bolsa.",10),
 ("agujas","Agujas de cerbatana","Needles","1 PO (50)",0.02,True,"Munición de cerbatana. Se guardan en bolsa.",50),
]
# Gear with a number of uses (counted like a magic item's charges); agota = spent when the last one is used.
CARGAS = {"botiquin": {"max": 10, "recarga": None, "agota": True}}
aventura = []
for x in G:
    i, n, e, c, w, cons, res = x[:7]
    o = {"id": i, "nombre": n, "en": e, "tipo": "municion" if len(x) > 7 else "equipo", "costo": c, "peso": w, "resumen": res}
    if cons: o["consumible"] = True
    if len(x) > 7: o["lote"] = x[7]
    if i in CARGAS: o["cargas"] = CARGAS[i]
    aventura.append(o)

herramientas = [
 {"id": "herramientas_de_ladron", "costo": "25 PO", "nombre": "Herramientas de ladrón", "en": "Thieves’ Tools", "grupo": "otras"},
 {"id": "utiles_de_herbolario", "costo": "5 PO", "nombre": "Útiles de herbolario", "en": "Herbalism Kit", "grupo": "otras"},
 {"id": "utiles_de_caligrafo", "costo": "10 PO", "nombre": "Útiles de calígrafo", "en": "Calligrapher’s Supplies", "grupo": "artesano"},
 {"id": "herramientas_de_herrero", "costo": "20 PO", "nombre": "Herramientas de herrero", "en": "Smith’s Tools", "grupo": "artesano"},
 {"id": "herramientas_de_carpintero", "costo": "8 PO", "nombre": "Herramientas de carpintero", "en": "Carpenter’s Tools", "grupo": "artesano"},
 {"id": "utiles_de_alquimista", "costo": "50 PO", "nombre": "Útiles de alquimista", "en": "Alchemist’s Supplies", "grupo": "artesano"},
 {"id": "utensilios_de_cocinero", "costo": "1 PO", "nombre": "Utensilios de cocinero", "en": "Cook’s Utensils", "grupo": "artesano"},
 {"id": "utiles_de_pintor", "costo": "10 PO", "nombre": "Útiles de pintor", "en": "Painter’s Supplies", "grupo": "artesano"},
 {"id": "juego_de_dados", "costo": "1 PP", "nombre": "Juego de dados", "en": "Dice", "grupo": "juego"},
 {"id": "juego_de_cartas", "costo": "5 PP", "nombre": "Baraja de cartas", "en": "Playing Cards", "grupo": "juego"},
 {"id": "laud", "costo": "35 PO", "nombre": "Laúd", "en": "Lute", "grupo": "instrumento"},
 {"id": "flauta", "costo": "2 PO", "nombre": "Flauta", "en": "Flute", "grupo": "instrumento"},
 {"id": "tambor", "costo": "6 PO", "nombre": "Tambor", "en": "Drum", "grupo": "instrumento"},
 {"id": "lira", "costo": "30 PO", "nombre": "Lira", "en": "Lyre", "grupo": "instrumento"},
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

# Suggested price in PO as a number (PP = 1/10, PC = 1/100; ammunition per unit). Shown as "precio sugerido",
# the DM always decides.
VALOR = {"PO": 1, "PP": 0.1, "PC": 0.01, "PE": 0.5, "PPT": 10}
def precio(o):
    c = o.get("costo")
    if not c: return None
    n, unidad = c.split()[0], c.split()[1]
    return round(float(n.replace(",", "")) * VALOR[unidad] / o.get("lote", 1), 4)
# Weights the tables above leave out (SRD 5.2.1: packs, tools, focuses), in pounds.
PESOS = {"paquete_ladron": 42, "paquete_diplomatico": 39, "paquete_explorador_mazmorras": 55, "paquete_artista": 58.5,
         "paquete_explorador": 55, "paquete_sacerdote": 29, "paquete_erudito": 22,
         "utiles_de_alquimista": 8, "utiles_de_caligrafo": 5, "herramientas_de_carpintero": 6, "utensilios_de_cocinero": 8,
         "utiles_de_herbolario": 3, "utiles_de_pintor": 5, "herramientas_de_herrero": 8, "herramientas_de_ladron": 1,
         "juego_de_dados": 0, "juego_de_cartas": 0, "laud": 2, "flauta": 1, "tambor": 3, "lira": 2,
         "simbolo_sagrado": 1, "foco_druidico": 0, "foco_arcano": 1, "libro_de_conjuros": 3}
for grupo in (armas, armaduras, paquetes, objetos, herramientas, aventura):
    for o in grupo:
        if o["id"] in PESOS and o.get("peso") is None: o["peso"] = PESOS[o["id"]]
for grupo in (armas, armaduras, paquetes, objetos, herramientas, aventura):
    for o in grupo:
        p = precio(o)
        if p is not None: o["precio"] = p

json.dump({"fuente": "SRD 5.2.1 (CC-BY-4.0)", "armas": armas, "armaduras": armaduras, "paquetes": paquetes, "aventura": aventura,
           "objetos": objetos, "herramientas": herramientas, "maestrias": maestrias},
          open("datos/srd/equipo.json", "w"), ensure_ascii=False, indent=1)
print(len(armas), "armas,", len(armaduras), "armaduras,", len(paquetes), "paquetes")
