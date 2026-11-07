#!/usr/bin/env python3
"""Primera tanda de tareas del catálogo (13), con textos propios de EJE.

De este archivo salen DOS cosas, para que no se separen:
  python3 db/tareas_primera_tanda.py revision > diseno/TAREAS_PRIMERA_TANDA.md
  python3 db/tareas_primera_tanda.py sql      > db/43_tareas_primera_tanda.sql

Nada llega a la base hasta que David aprueba el texto. La migración se genera
con `activo = true` solo cuando se pide con el argumento `sql`.

Los pasos usan los tipos de paciente/formulario.js: texto, escala, filas,
eleccion, marcas y pausa. Las técnicas son de uso común; las palabras son
nuestras (no se copia ninguna hoja de otro autor).
"""
import json, sys


def texto(clave, pregunta, ayuda=None, filas=4):
    d = {"tipo": "texto", "clave": clave, "pregunta": pregunta, "filas": filas}
    if ayuda: d["ayuda"] = ayuda
    return d

def escala(clave, pregunta, mx=10, ayuda=None):
    d = {"tipo": "escala", "clave": clave, "pregunta": pregunta, "max": mx}
    if ayuda: d["ayuda"] = ayuda
    return d

def eleccion(clave, pregunta, opciones):
    return {"tipo": "eleccion", "clave": clave, "pregunta": pregunta, "opciones": opciones}

def marcas(clave, pregunta, opciones, ayuda=None, otro=True):
    d = {"tipo": "marcas", "clave": clave, "pregunta": pregunta, "opciones": opciones, "otro": otro}
    if ayuda: d["ayuda"] = ayuda
    return d

def pausa(clave, pregunta, texto_, segundos):
    return {"tipo": "pausa", "clave": clave, "pregunta": pregunta, "texto": texto_, "segundos": segundos}

def filas(clave, pregunta, columnas, ayuda=None, agregar="Agregar otra fila"):
    d = {"tipo": "filas", "clave": clave, "pregunta": pregunta, "agregar": agregar, "columnas": columnas}
    if ayuda: d["ayuda"] = ayuda
    return d

def col(clave, etiqueta, tipo="texto", mx=None):
    d = {"clave": clave, "etiqueta": etiqueta, "tipo": tipo}
    if mx: d["max"] = mx
    return d


TAREAS = [
  # ── ACT ───────────────────────────────────────────────────────────────────
  dict(clave="act_registro_evitacion", tipo="registro", titulo="Registro de evitación", enfoque="ACT · Evitación",
       nota="Útil para ver el costo de la evitación antes de proponer disposición. No pide diagnóstico ni detalles de trauma.",
       intro="Cada vez que notes que te alejas de algo que te importa para no sentir malestar, anótalo. No es para juzgarte: es para ver con claridad qué evitas y cuánto te cuesta. Puedes volver durante la semana y agregar filas.",
       campos=[
         filas("registro", "¿Qué evité y qué me costó?",
               [col("dia", "Día", "fecha"), col("situacion", "Situación"), col("senti", "Lo que sentí o pensé"),
                col("hice", "Lo que hice para alejarlo"), col("costo", "Lo que me costó o a lo que renuncié")],
               "Una fila por situación. Con pocas palabras alcanza.", "Agregar otra situación"),
         texto("mirada", "Al mirar todo junto, ¿qué noto?", "Opcional.", 3)]),

  dict(clave="act_paso_comprometido", tipo="hoja", titulo="Un paso comprometido con mis valores", enfoque="ACT · Acción comprometida",
       nota="Funciona mejor después de trabajar valores en sesión. La escala de disposición ayuda a calibrar el tamaño del paso.",
       intro="Los valores marcan la dirección; los pasos son lo que haces hoy. Elige un paso pequeño, concreto y posible para esta semana, aunque venga con incomodidad.",
       campos=[
         texto("valor", "¿Hacia qué valor quiero moverme?", "Por ejemplo: cuidar a mi familia, aprender, ser honesto/a, cuidar mi cuerpo.", 3),
         texto("paso", "¿Qué voy a hacer, exactamente?", "Tan concreto que una cámara lo pudiera grabar. Pequeño y posible.", 3),
         texto("cuando", "¿Cuándo y dónde?", None, 2),
         texto("obstaculos", "¿Qué pensamientos o emociones podrían aparecer y hacerme dudar?", None, 4),
         escala("disposicion", "¿Qué tan dispuesto/a estoy a sentir eso mientras lo hago?", 10, "0 es nada dispuesto/a y 10 es totalmente dispuesto/a."),
         texto("si_aparece", "Si aparecen, ¿qué voy a hacer?", "Una frase corta que me recuerde por qué lo hago.", 3),
         texto("despues", "Después de intentarlo: ¿qué pasó?", "Puedes volver a esta hoja cuando ya lo hayas intentado.", 4)]),

  # ── DBT ───────────────────────────────────────────────────────────────────
  dict(clave="dbt_tarjeta_diaria", tipo="registro", titulo="Tarjeta diaria", enfoque="DBT · Tarjeta diaria",
       nota="Una fila por día, un minuto al final de la jornada. Si el terapeuta usa una tarjeta propia, esta es la versión corta.",
       intro="Una fila por día. Dedícale un minuto al final de la jornada: qué emoción fue la más fuerte, qué impulso trajo y qué hiciste con él.",
       campos=[
         filas("tarjeta", "Mi día",
               [col("dia", "Día", "fecha"), col("emocion", "Emoción más fuerte"), col("intensidad", "Intensidad (0 a 10)", "numero", 10),
                col("impulso", "Impulso que apareció"), col("habilidad", "Habilidad que usé"), col("resultado", "Cómo me fue (0 a 10)", "numero", 10)],
               "Puedes completar la fila del día cuando puedas.", "Agregar otro día"),
         texto("aprendi", "Algo que aprendí esta semana", "Opcional.", 3)]),

  dict(clave="dbt_cadena", tipo="hoja", titulo="Análisis en cadena de una conducta", enfoque="DBT · Análisis en cadena",
       nota="Si la conducta fue autolesión o riesgo, hacerla acompañado en sesión: esta hoja no sustituye la evaluación de riesgo.",
       intro="Sirve para entender, paso a paso, cómo llegaste a algo que quieres que no se repita. No hay culpa aquí: hay información. Mientras más pequeño sea cada eslabón, más claro verás dónde puedes hacer algo distinto.",
       campos=[
         texto("conducta", "¿Qué fue lo que hice? Cuéntalo en una frase.", None, 2),
         texto("antes", "¿Cómo estaba ese día?", "Sueño, comida, cansancio, estrés, otras cosas que me dejaron más sensible.", 3),
         texto("detonante", "¿Qué pasó justo antes?", None, 3),
         texto("eslabones", "Paso a paso: ¿qué pensé, qué sentí en el cuerpo y qué hice?", "Un eslabón por línea, en orden, hasta llegar a la conducta.", 8),
         texto("consecuencias", "¿Qué pasó después, en mí y en los demás?", None, 4),
         texto("alternativa", "Mirando la cadena: ¿en qué eslabón pude hacer algo distinto y qué?", None, 4),
         texto("plan", "La próxima vez que aparezca el primer eslabón, haré…", None, 3)]),

  dict(clave="dbt_revisar_hechos", tipo="hoja", titulo="Revisar los hechos", enfoque="DBT · Regulación emocional",
       nota="Separa hechos de interpretaciones. Si la emoción sí encaja con los hechos, el paso siguiente es resolver el problema, no cambiar la emoción.",
       intro="Las emociones intensas a veces cuentan la historia más dura. Esta hoja te ayuda a separar lo que pasó de lo que te dijiste sobre lo que pasó, y a ver si tu emoción encaja con los hechos.",
       campos=[
         texto("emocion", "¿Qué emoción estoy sintiendo?", None, 2),
         texto("hechos", "¿Qué pasó exactamente?", "Solo lo que habría grabado una cámara, sin opiniones.", 4),
         texto("interpretacion", "¿Qué me estoy diciendo sobre lo que pasó?", None, 3),
         texto("otras", "¿Qué otras explicaciones podría haber?", "Piensa en dos o tres.", 4),
         texto("temor", "¿Qué es lo peor que temo que pase y qué tan probable es?", None, 3),
         eleccion("encaja", "Mi emoción y su intensidad, ¿encajan con los hechos?", ["Sí, encajan", "En parte", "No encajan"]),
         texto("accion", "Con todo esto, ¿qué hago?", "Si encaja: ¿qué puedo hacer para resolver lo que pasó? Si no: ¿qué me ayudaría a bajar la intensidad?", 4)]),

  # ── CFT ───────────────────────────────────────────────────────────────────
  dict(clave="cft_carta_compasiva", tipo="hoja", titulo="Carta compasiva", enfoque="CFT · Compasión",
       nota="Puede removerse emoción: sugerir hacerla en un momento tranquilo. Si aparece mucha autocrítica, trabajar primero la función de la autocrítica en sesión.",
       intro="Vas a escribirte una carta, como la escribiría alguien que te quiere, que es sabio y que entiende lo que cuesta. Puede sentirse raro al principio: es una habilidad, y se entrena. Hazlo en un momento tranquilo y sin prisa.",
       campos=[
         texto("situacion", "Elige algo que te duele o por lo que te juzgas. Descríbelo en pocas líneas.", None, 4),
         texto("voz", "Imagina a alguien que te quiere de verdad: sabio, fuerte y amable. ¿Cómo es? ¿Qué nombre o imagen le das?", None, 3),
         texto("reconoce", "Desde esa voz, escribe reconociendo lo que sientes, sin quitarle importancia.", None, 6),
         texto("entiende", "Ahora escribe por qué tiene sentido que te sientas así, dado lo que has vivido.", None, 6),
         texto("desea", "Termina con lo que esa voz te desea y lo que te ayudaría a hacer.", None, 6),
         texto("cierre", "Al releer la carta, ¿qué noto en el cuerpo y en el ánimo?", None, 3)]),

  dict(clave="cft_tres_sistemas", tipo="registro", titulo="Mis tres sistemas hoy", enfoque="CFT · Tres sistemas",
       nota="Enseñar antes el modelo de los tres círculos en sesión. Sirve para ver el desequilibrio entre amenaza, impulso y calma.",
       intro="En la mente conviven tres sistemas: la amenaza (alerta, miedo, enojo), el impulso (buscar, lograr, alcanzar) y la calma (seguridad, conexión, descanso). Cada día marca de 0 a 10 qué tan activo estuvo cada uno.",
       campos=[
         filas("sistemas", "¿Cómo estuvieron mis sistemas?",
               [col("dia", "Día", "fecha"), col("amenaza", "Amenaza (0 a 10)", "numero", 10), col("impulso", "Impulso (0 a 10)", "numero", 10),
                col("calma", "Calma (0 a 10)", "numero", 10), col("movio", "Qué lo movió")],
               "Una fila por día.", "Agregar otro día"),
         texto("noto", "Al ver mi semana, ¿qué noto?", "Opcional.", 3)]),

  # ── EFT ───────────────────────────────────────────────────────────────────
  dict(clave="eft_emocion_de_abajo", tipo="hoja", titulo="La emoción de abajo", enfoque="EFT · Emoción primaria y secundaria",
       nota="Acompañarla en sesión si el tema es duelo o trauma reciente. Si nombrar la emoción de abajo es muy fuerte, parar y avisar.",
       intro="A veces la emoción que más se nota (enojo, fastidio, culpa) tapa otra más frágil que está debajo (tristeza, miedo, vergüenza, soledad). Aquí vas a mirar las dos y la necesidad que hay detrás. Si en algún momento se vuelve demasiado, puedes parar.",
       campos=[
         texto("situacion", "¿Qué pasó? Descríbelo en pocas líneas.", None, 4),
         texto("visible", "¿Qué emoción se notó más?", "La que apareció primero o la que otros hubieran visto.", 2),
         marcas("debajo", "Si bajo un poco más, ¿qué hay debajo?",
                ["Tristeza", "Miedo", "Vergüenza", "Soledad", "Dolor", "Desamparo", "Culpa", "Impotencia", "Cansancio"],
                "Marca las que se parezcan."),
         texto("cuerpo", "¿Dónde la siento en el cuerpo?", None, 2),
         texto("necesidad", "Si esa emoción pudiera pedir algo, ¿qué necesitaría?", "Por ejemplo: consuelo, un límite, que me escuchen, reconocimiento, descanso.", 4),
         texto("paso", "¿Qué puedo hacer para darme o pedir un poco de eso?", None, 3)]),

  # ── EMDR (solo estabilización) ───────────────────────────────────────────
  dict(clave="emdr_contenedor", tipo="hoja", titulo="Contenedor", enfoque="EMDR · Estabilización",
       nota="SOLO si el terapeuta ya lo practicó con la persona en sesión. Es para guardar, no para recordar. Si el malestar sube, parar y usar el anclaje al presente. No se mandan tareas de procesamiento.",
       intro="Un ejercicio para guardar, entre sesiones, lo que te perturbe, sin tener que revisarlo. No necesitas recordar ni revivir nada: es para poner algo adentro y cerrar. Si en algún momento te sientes peor, deja el ejercicio, mira a tu alrededor y nombra cinco cosas que ves; después cuéntaselo a tu terapeuta.",
       campos=[
         pausa("preparate", "Prepárate", "Busca un lugar tranquilo y siéntate cómodo/a. Respira lento, con la exhalación un poco más larga. Esto es para guardar, no para recordar.", 20),
         texto("contenedor", "Imagina un contenedor muy fuerte, con una tapa que cierra bien: una caja fuerte, un baúl, un frasco, lo que tú quieras. ¿Cómo es?", "Tamaño, material, color y cómo se cierra.", 4),
         texto("como_guardo", "Cuando aparezca algo que te perturbe, ¿cómo lo pondrías adentro sin mirarlo?", "Por ejemplo: doblarlo como una hoja, meterlo en un sobre, convertirlo en un objeto pequeño.", 4),
         pausa("practica", "Practícalo", "Ahora imagina que pones adentro una molestia pequeña de hoy. Cierra el contenedor y fíjate en que quedó bien cerrado. Respira.", 30),
         texto("lugar", "¿Dónde lo vas a guardar y quién tiene la llave?", None, 3),
         escala("alivio", "Al cerrarlo, ¿cuánto alivio sentí?", 10, "0 es nada y 10 es mucho."),
         texto("ajuste", "¿Hay algo que quieras cambiar del contenedor?", "Cuéntaselo a tu terapeuta en la próxima sesión.", 3)]),

  # ── CBT ───────────────────────────────────────────────────────────────────
  dict(clave="cbt_experimento", tipo="hoja", titulo="Experimento conductual", enfoque="CBT · Experimento conductual",
       nota="Elegir con la persona una predicción comprobable y segura. Revisar el resultado en sesión, no solo la hoja.",
       intro="Una forma de saber si un pensamiento se cumple es probarlo. Vas a elegir una predicción, diseñar una prueba pequeña y segura, y mirar qué pasa de verdad.",
       campos=[
         texto("prediccion", "¿Qué creo que va a pasar?", "Escríbelo como una predicción que se pueda comprobar.", 3),
         escala("seguro", "¿Qué tan seguro/a estoy de que va a pasar?", 100, "0 es nada seguro/a y 100 es totalmente seguro/a."),
         texto("prueba", "¿Qué puedo hacer para comprobarlo?", "Algo pequeño, concreto y seguro.", 4),
         texto("obstaculos", "¿Qué podría hacer que no lo intente o que lo deje a medias?", None, 3),
         texto("resultado", "Después de hacerlo: ¿qué pasó realmente?", "Puedes volver a esta hoja cuando ya lo hayas hecho.", 4),
         texto("aprendi", "¿Qué aprendí? ¿En qué se parecía y en qué no a lo que predije?", None, 4),
         escala("seguro2", "Ahora, ¿qué tan seguro/a estoy de la predicción original?", 100, "0 es nada seguro/a y 100 es totalmente seguro/a.")]),

  dict(clave="cbt_escalera_exposicion", tipo="hoja", titulo="Escalera de exposición", enfoque="CBT · Exposición gradual",
       nota="Construirla en sesión. No usar con trauma complejo ni pánico sin acompañamiento. Empezar por el escalón más bajo.",
       intro="Para acercarte, poco a poco y a tu ritmo, a algo que evitas por miedo. Se empieza por lo que da menos malestar y se sube un escalón cuando el anterior ya se siente manejable. Hazlo con tu terapeuta y cuéntale cómo te va.",
       campos=[
         texto("meta", "¿Qué quiero poder hacer?", None, 3),
         filas("escalones", "Mis escalones, del más fácil al más difícil",
               [col("paso", "Escalón (algo concreto)"), col("malestar", "Malestar esperado (0 a 100)", "numero", 100)],
               "Entre 5 y 8 escalones, con pasos pequeños.", "Agregar otro escalón"),
         texto("primero", "¿Cuál es el primer escalón que voy a probar esta semana y cuándo?", None, 3),
         texto("cuidado", "¿Qué voy a hacer para cuidarme antes y después?", None, 3),
         texto("resultado", "Cuando lo intente: ¿cuánto malestar tuvo en realidad y qué noté?", "Puedes volver cuando ya lo hayas intentado.", 4)]),

  # ── BA ────────────────────────────────────────────────────────────────────
  dict(clave="ba_programacion_semanal", tipo="hoja", titulo="Mi semana: actividades que importan", enfoque="BA · Programación de actividades",
       nota="Primero registro de actividad y ánimo; después esta programación. Pocas actividades, pequeñas y concretas.",
       intro="Cuando el ánimo baja, hacemos menos, y eso lo baja más. Esta hoja programa pocas actividades pequeñas y concretas que te den logro, placer o te acerquen a lo que valoras, para que el ánimo tenga de dónde subir.",
       campos=[
         filas("semana", "Lo que voy a hacer esta semana",
               [col("dia", "Día", "fecha"), col("actividad", "Actividad"), col("aporta", "Me da: logro, placer o importancia"),
                col("hice", "¿La hice? (sí, en parte, no)"), col("animo", "Ánimo después (0 a 10)", "numero", 10)],
               "Empieza con tres o cuatro. Mejor pocas y que sí las hagas.", "Agregar otra actividad"),
         texto("noto", "¿Qué noté al hacerlas?", "Qué cambió en mi ánimo, qué me costó, qué repetiría.", 4)]),

  dict(clave="ba_patron_y_alternativa", tipo="registro", titulo="Mi patrón y mi alternativa", enfoque="BA · TRAP/TRAC",
       nota="TRAP (disparador, respuesta, patrón de evitación) y TRAC (alternativa). Verificar la formulación exacta de la fuente antes de citar.",
       intro="Cuando algo te desencadena y respondes alejándote, quedas atrapado/a en un patrón. Aquí lo registras y buscas una salida alternativa que te acerque a lo que valoras. Anótalo en cuanto puedas, mientras lo recuerdas.",
       campos=[
         filas("patron", "Mi patrón y mi salida alternativa",
               [col("dia", "Día", "fecha"), col("disparador", "Qué lo disparó"), col("respuesta", "Cómo me sentí o reaccioné"),
                col("evitacion", "Cómo me alejé o evité"), col("alternativa", "Qué podría hacer distinto")],
               "Una fila por situación.", "Agregar otra situación"),
         texto("repite", "¿Qué patrón se repite?", "Opcional.", 3)]),
]


def sql():
    out = ["-- Primera tanda de tareas del catálogo (generado por db/tareas_primera_tanda.py)", "-- Textos propios de EJE; aprobados por David antes de cargarse.",
           "insert into materiales (clave, tipo, titulo, enfoque, intro, campos) values"]
    filas_ = []
    for t in TAREAS:
        filas_.append("  ('%s', '%s', $t$%s$t$, $t$%s$t$, $t$%s$t$, $j$%s$j$::jsonb)" % (
            t["clave"], t["tipo"], t["titulo"], t["enfoque"], t["intro"], json.dumps(t["campos"], ensure_ascii=False)))
    out.append(",\n".join(filas_))
    out.append("on conflict (clave) do update set titulo = excluded.titulo, enfoque = excluded.enfoque,\n  intro = excluded.intro, campos = excluded.campos, actualizado_en = now();")
    return "\n".join(out) + "\n"


def revision():
    L = ["# Primera tanda de tareas · para tu revisión (7 nov 2026)", "",
         "Son las 13 tareas marcadas con ★ en `CATALOGO_TAREAS_Y_TESTS.md`. **Todavía no están cargadas.** Léelas, marca lo que cambiarías y, cuando me des el visto bueno, las cargo al catálogo.", "",
         "Cada una dice: lo que verá el paciente (mensaje de entrada y preguntas) y una **nota para ti** que el paciente no ve. Los textos son propios, en tuteo.", ""]
    por_enfoque = {}
    for t in TAREAS:
        por_enfoque.setdefault(t["enfoque"].split(" · ")[0], []).append(t)
    n = 0
    for modelo, ts in por_enfoque.items():
        L += ["---", "", "## " + modelo, ""]
        for t in ts:
            n += 1
            L += ["### %d. %s" % (n, t["titulo"]), "", "*Formato: %s · enfoque «%s»*" % ({"hoja": "hoja", "registro": "registro"}[t["tipo"]], t["enfoque"]), "",
                  "**Nota para ti (no la ve el paciente):** " + t["nota"], "", "**Mensaje de entrada:** " + t["intro"], "", "**Preguntas:**", ""]
            for c in t["campos"]:
                if c["tipo"] == "filas":
                    L.append("- *Registro con filas* — «%s»: %s." % (c["pregunta"], "; ".join(x["etiqueta"] for x in c["columnas"])))
                elif c["tipo"] == "pausa":
                    L.append("- *Pausa guiada de %d s* — %s: %s" % (c["segundos"], c["pregunta"], c["texto"]))
                elif c["tipo"] == "escala":
                    L.append("- *Escala 0 a %d* — %s" % (c["max"], c["pregunta"]))
                elif c["tipo"] == "eleccion":
                    L.append("- *Elige una* — %s (%s)" % (c["pregunta"], " / ".join(c["opciones"])))
                elif c["tipo"] == "marcas":
                    L.append("- *Marca varias* — %s (%s)" % (c["pregunta"], ", ".join(c["opciones"])))
                else:
                    L.append("- %s%s" % (c["pregunta"], (" · _" + c["ayuda"] + "_") if c.get("ayuda") else ""))
            L.append("")
    L += ["---", "", "## Lo que revisar", "",
          "1. ¿El tono (tuteo, cercano, sin jerga) es el tuyo?",
          "2. ¿Alguna tarea te parece riesgosa de mandar sola? Las que marqué con cuidado: **cadena** (si hubo autolesión), **carta compasiva**, **la emoción de abajo**, **contenedor** (solo si ya lo practicaron en sesión) y **escalera de exposición** (no con trauma complejo ni pánico sin acompañamiento).",
          "3. ¿Falta alguna pregunta o sobra alguna?",
          "4. El `enfoque` («ACT · Evitación», etc.) es una etiqueta solo para ti, para el buscador del catálogo."]
    return "\n".join(L) + "\n"


if __name__ == "__main__":
    modo = sys.argv[1] if len(sys.argv) > 1 else "revision"
    sys.stdout.write(sql() if modo == "sql" else revision())
