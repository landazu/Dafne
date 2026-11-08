#!/usr/bin/env python3
"""Tests de libre acceso como materiales de tipo 'cuestionario' (7 nov 2026).

  python3 db/tests_libres.py > db/43_tests_libres.sql

Textos OFICIALES en español, sin reescribir (un instrumento validado no se
reescribe): solo se corrigieron tildes evidentes (p. ej. «tenia» → «tenía») y se
adaptó el formato de papel («marque con un círculo») al de pantalla. Las fuentes y
licencias están en diseno/TESTS_LIBRES_VERIFICACION.md y, resumidas, dentro de
cada material (`fuente` y `aviso`, que ve el terapeuta y no el paciente).

Opciones con etiqueta ({v, t}) donde la escala las trae completas; `rango` con
extremos donde solo trae los extremos (SCS). Un cuestionario cuyo puntaje no es una
simple suma (subescalas, ítems invertidos, ×2) lleva puntaje = "ninguno" y se calcula
en Dafne-terapeuta (dafne-enviar.js).
"""
import json


def op(*etiquetas, desde=0):
    return [{"v": desde + i, "t": t} for i, t in enumerate(etiquetas)]


def items(prefijo, textos):
    return [{"clave": "%s%d" % (prefijo, i + 1), "texto": t} for i, t in enumerate(textos)]


TESTS = [
  dict(clave="aaq2", titulo="Cuestionario de aceptación y acción (AAQ-II)", enfoque="Evaluación · inflexibilidad psicológica (AAQ-II)",
       intro="Son 7 frases sobre cómo te relacionas con lo que piensas y sientes. No hay respuestas correctas ni incorrectas.",
       fuente="AAQ-II (Bond y cols., 2011, Behavior Therapy 42, 676-688). Versión española: Ruiz, Langer, Luciano, Cangas y Beltrán (2013), Psicothema 25(1), 123-129. Permiso de uso con clientes: contextualscience.org. Si Dafne se ofreciera como producto de pago a terceros, pedir permiso a los autores. Adaptación lingüística de EJE para Ecuador (7 nov 2026): etiquetas de respuesta más claras para el español de Ecuador (2, 3 y 5) y mayúsculas de la instrucción.",
       aviso=None, puntaje="suma",
       instruccion="Debajo encontrará una lista de afirmaciones. Por favor, puntúe en qué grado cada afirmación es verdad para usted.",
       opciones=op("Nunca es verdad", "Casi nunca es verdad", "Pocas veces es verdad", "A veces es verdad",
                   "Con frecuencia es verdad", "Casi siempre es verdad", "Siempre es verdad", desde=1),
       items=items("aaq", [
         "Mis experiencias y recuerdos dolorosos hacen que me sea difícil vivir la vida que querría",
         "Tengo miedo de mis sentimientos",
         "Me preocupa no ser capaz de controlar mis preocupaciones y sentimientos",
         "Mis recuerdos dolorosos me impiden llevar una vida plena",
         "Mis emociones interfieren en cómo me gustaría que fuera mi vida",
         "Parece que la mayoría de la gente lleva su vida mejor que yo",
         "Mis preocupaciones interfieren en el camino de lo que quiero conseguir"])),

  dict(clave="swls", titulo="Satisfacción con la vida (SWLS)", enfoque="Evaluación · satisfacción con la vida (SWLS)",
       intro="Son 5 frases sobre cómo ves tu vida en general. No hay respuestas correctas ni incorrectas.",
       fuente="SWLS (Diener, Emmons, Larsen y Griffin, 1985, Journal of Personality Assessment). Versión en español de labs.psychology.illinois.edu/~ediener/SWLS.html. Uso libre por profesionales, con crédito a los autores. Adaptación lingüística de EJE para Ecuador (7 nov 2026): erratas y género inclusivo (ítems 2, 3 y 5).",
       aviso=None, puntaje="suma",
       instruccion="Más abajo hay cinco afirmaciones con las que usted puede estar de acuerdo o en desacuerdo. Indique su acuerdo con cada una. Por favor, responda abierta y sinceramente.",
       opciones=op("Completamente en desacuerdo", "En desacuerdo", "Más bien en desacuerdo", "Ni de acuerdo ni en desacuerdo",
                   "Más bien de acuerdo", "De acuerdo", "Completamente de acuerdo", desde=1),
       items=items("swls", [
         "En la mayoría de las cosas, mi vida está cerca de mi ideal.",
         "Las condiciones de mi vida son excelentes.",
         "Estoy satisfecho/a con mi vida.",
         "Hasta ahora, he conseguido las cosas que para mí son importantes en la vida.",
         "Si volviera a nacer, no cambiaría casi nada de mi vida."])),

  dict(clave="dass21", titulo="Ansiedad, depresión y estrés (DASS-21)", enfoque="Evaluación · depresión, ansiedad y estrés (DASS-21)",
       intro="Son 21 frases sobre cómo te has sentido durante la semana pasada. No hay respuestas correctas ni incorrectas.",
       fuente="DASS-21 (Lovibond y Lovibond, 1995). Versión en español de Daza, Novy, Stanley y Averill (2002), publicada en www2.psy.unsw.edu.au/dass. Dominio público: no se modifica ni se vende. NO mostrar los puntajes al paciente. Sin puntos de corte de gravedad (solo están en el manual de pago). Adaptación lingüística de EJE para Ecuador (7 nov 2026), por decisión de David: erratas y género inclusivo en los ítems 2, 9, 10, 13 y 15, sin cambiar su sentido. Ojo: el sitio oficial indica que la escala no debe modificarse.",
       aviso=None, puntaje="ninguno",
       instruccion="Por favor lea las siguientes afirmaciones y elija cuánto esta afirmación le aplicó a usted durante la semana pasada. No hay respuestas correctas o incorrectas. No tome demasiado tiempo para contestar.",
       opciones=op("No me aplicó", "Me aplicó un poco, o durante parte del tiempo",
                   "Me aplicó bastante, o durante una buena parte del tiempo", "Me aplicó mucho, o la mayor parte del tiempo"),
       items=items("dass", [
         "Me costó mucho relajarme",
         "Me di cuenta de que tenía la boca seca",
         "No podía sentir ningún sentimiento positivo",
         "Se me hizo difícil respirar",
         "Se me hizo difícil tomar la iniciativa para hacer cosas",
         "Reaccioné exageradamente en ciertas situaciones",
         "Sentí que mis manos temblaban",
         "Sentí que tenía muchos nervios",
         "Estaba preocupado/a por situaciones en las cuales podía tener pánico o en las que podría hacer el ridículo",
         "Sentí que no tenía nada por lo que vivir",
         "Noté que me agitaba",
         "Se me hizo difícil relajarme",
         "Me sentí triste y deprimido/a",
         "No toleré nada que no me permitiera continuar con lo que estaba haciendo",
         "Sentí que estaba a punto de entrar en pánico",
         "No me pude entusiasmar por nada",
         "Sentí que valía muy poco como persona",
         "Sentí que estaba muy irritable",
         "Sentí los latidos de mi corazón a pesar de no haber hecho ningún esfuerzo físico",
         "Tuve miedo sin razón",
         "Sentí que la vida no tenía ningún sentido"])),

  dict(clave="pcl5", titulo="Lista de chequeo de TEPT para el DSM-5 (PCL-5)", enfoque="Evaluación · estrés postraumático (PCL-5)",
       intro="Es una lista de problemas que a veces tienen las personas después de una experiencia muy estresante. Tu terapeuta te la envía porque lo acordaron antes. Puedes parar cuando quieras.",
       fuente="PCL-5 (Weathers, Litz, Keane, Palmieri, Marx y Schnurr, 2013), National Center for PTSD, www.ptsd.va.gov. Dominio público. Traducción al español editada y confirmada por el NCPTSD (versión del 29 ago 2023). Adaptación lingüística de EJE para Ecuador (7 nov 2026): ortografía (ítem 10).",
       aviso="Esta traducción no ha sido validada en investigación publicada; el propio National Center for PTSD exige reconocer esa limitación al usarla.",
       puntaje="suma",
       instruccion="A continuación, hay una lista de problemas que a veces tienen las personas en respuesta a una experiencia muy estresante. Teniendo en mente su peor evento, por favor lea cada problema cuidadosamente y luego seleccione una de las opciones para indicar cuánto le ha molestado ese problema durante el último mes. Durante el último mes, ¿cuánta molestia ha sentido por:",
       opciones=op("Nada en absoluto", "Un poco", "Moderadamente", "Bastante", "Extremadamente"),
       items=items("pcl", [
         "Recuerdos repetidos, perturbadores e indeseados sobre la experiencia estresante?",
         "Sueños repetidos y perturbadores sobre la experiencia estresante?",
         "Sentir o actuar repentinamente como si la experiencia estresante estuviera sucediendo nuevamente (como si realmente estuviera allí reviviéndola)?",
         "Sentirse muy angustiado(a) cuando algo le hizo recordar la experiencia estresante?",
         "Tener reacciones físicas intensas cuando algo le hizo recordar la experiencia estresante (por ejemplo, palpitaciones, dificultad para respirar, sudoración)?",
         "Evitar recuerdos, pensamientos o sentimientos relacionados con la experiencia estresante?",
         "Evitar recordatorios externos de la experiencia estresante (por ejemplo, personas, lugares, conversaciones, actividades, objetos o situaciones)?",
         "Dificultad para recordar partes importantes de la experiencia estresante?",
         "Tener creencias negativas muy fuertes acerca de sí mismo(a), otras personas o el mundo (por ejemplo, pensamientos como: soy malo(a), hay algo seriamente mal en mí, no se puede confiar en nadie, el mundo es completamente peligroso)?",
         "Culparse a sí mismo(a) o a otros por la experiencia estresante, o por lo que sucedió después de esta?",
         "Tener sentimientos negativos intensos, como miedo, terror, ira, culpa o vergüenza?",
         "Pérdida de interés en actividades que antes disfrutaba?",
         "Sentirse distante o desconectado(a) de otras personas?",
         "Dificultad para sentir emociones positivas (por ejemplo, no poder sentir felicidad o sentimientos de amor por las personas cercanas a usted)?",
         "Comportamiento irritable, explosiones de rabia o actuar agresivamente?",
         "Tomar demasiados riesgos o hacer cosas que podrían causarle daño?",
         "Estar \"súper alerta\", o vigilante, o en guardia?",
         "Sentirse muy nervioso(a) o sobresaltarse fácilmente?",
         "Tener dificultad para concentrarse?",
         "Tener dificultad para dormirse o mantenerse dormido(a)?"])),

  dict(clave="rosenberg", titulo="Autoestima (escala de Rosenberg)", enfoque="Evaluación · autoestima (Rosenberg)",
       intro="Son 10 frases sobre cómo te ves a ti mismo/a. No hay respuestas correctas ni incorrectas.",
       fuente="Escala de Autoestima de Rosenberg (Rosenberg, 1965). Versión castellana: Atienza, Moreno y Balaguer (2000), Revista de Psicología, Universitas Tarraconensis 22(1-2), 29-42; ficha de acceso libre de la Universitat de València. Condiciones de uso no verificadas en la fuente: según la Universidad de Maryland (fuente indirecta) está en el dominio público. Adaptación lingüística de EJE para Ecuador (7 nov 2026): género inclusivo y redacción (ítems 5 a 8).",
       aviso=None, puntaje="ninguno",
       instruccion="Por favor, lee las frases que figuran a continuación y señala el nivel de acuerdo o desacuerdo que tienes con cada una de ellas.",
       opciones=op("Muy en desacuerdo", "En desacuerdo", "De acuerdo", "Muy de acuerdo", desde=1),
       items=items("ros", [
         "Me siento una persona tan valiosa como las otras",
         "Generalmente me inclino a pensar que soy un fracaso",
         "Creo que tengo algunas cualidades buenas",
         "Soy capaz de hacer las cosas tan bien como los demás",
         "Creo que no tengo mucho de qué sentirme orgulloso/a",
         "Tengo una actitud positiva hacia mí mismo/a",
         "En general me siento satisfecho/a conmigo mismo/a",
         "Me gustaría tener más respeto por mí mismo/a",
         "Realmente me siento inútil en algunas ocasiones",
         "A veces pienso que no sirvo para nada"])),

  dict(clave="scs", titulo="Autocompasión (SCS)", enfoque="Evaluación · autocompasión (SCS, 26 ítems)",
       intro="Son 26 frases sobre cómo te tratas a ti mismo/a en los momentos difíciles. No hay respuestas correctas ni incorrectas.",
       fuente="Escala de Autocompasión (Neff, 2003). Versión española: García-Campayo, Navarro-Gil, Andrés, Montero-Marin, López-Artal y Demarzo (2014), Health Qual Life Outcomes 12:4; archivo en self-compassion.org. No pude verificar sus condiciones de uso. Adaptación lingüística de EJE para Ecuador (7 nov 2026): género inclusivo y expresiones del español de Ecuador (instrucción e ítems 3, 7, 24, 25 y 26).",
       aviso=None, puntaje="ninguno",
       instruccion="¿Cómo actúo habitualmente hacia mí mismo/a en momentos difíciles? Lea cada frase cuidadosamente antes de contestar. Indique la frecuencia con que se comporta de la manera indicada.",
       rango=dict(min=1, max=5, extremos=["Casi nunca", "Casi siempre"]),
       items=items("scs", [
         "Desapruebo mis propios defectos e incapacidades y soy crítico/a respecto a ellos.",
         "Cuando me siento bajo/a de ánimo, tiendo a obsesionarme y a fijarme en todo lo que va mal.",
         "Cuando las cosas me van mal, veo las dificultades como parte de lo que a todo el mundo le toca vivir.",
         "Cuando pienso en mis deficiencias, tiendo a sentirme más separado/a y aislado/a del resto del mundo.",
         "Trato de ser cariñoso/a conmigo mismo/a cuando siento malestar emocional.",
         "Cuando fallo en algo importante para mí, me consumen los sentimientos de ineficacia.",
         "Cuando estoy desanimado/a y triste, me acuerdo de que hay muchas personas en el mundo que se sienten como yo.",
         "Cuando vienen épocas muy difíciles, tiendo a ser duro/a conmigo mismo/a.",
         "Cuando algo me disgusta trato de mantener mis emociones en equilibrio.",
         "Cuando me siento incapaz de alguna manera, trato de recordarme que casi todas las personas comparten sentimientos de incapacidad.",
         "Soy intolerante e impaciente con aquellos aspectos de mi personalidad que no me gustan.",
         "Cuando lo estoy pasando verdaderamente mal, me doy el cuidado y el cariño que necesito.",
         "Cuando estoy bajo/a de ánimo, tiendo a pensar que, probablemente, la mayoría de la gente es más feliz que yo.",
         "Cuando me sucede algo doloroso trato de mantener una visión equilibrada de la situación.",
         "Trato de ver mis defectos como parte de la condición humana.",
         "Cuando veo aspectos de mí mismo/a que no me gustan, me critico continuamente.",
         "Cuando fallo en algo importante para mí, trato de ver las cosas con perspectiva.",
         "Cuando realmente estoy en apuros, tiendo a pensar que otras personas lo tienen más fácil.",
         "Soy amable conmigo mismo/a cuando estoy experimentando sufrimiento.",
         "Cuando algo me molesta me dejo llevar por mis sentimientos.",
         "Puedo ser un poco insensible hacia mí mismo/a cuando estoy experimentando sufrimiento.",
         "Cuando me siento deprimido/a trato de observar mis sentimientos con curiosidad y apertura de mente.",
         "Soy tolerante con mis propios defectos e imperfecciones o debilidades.",
         "Cuando sucede algo doloroso tiendo a ahogarme en un vaso de agua.",
         "Cuando fallo en algo que es importante para mí, tiendo a sentirme solo/a en mi fracaso.",
         "Trato de ser comprensivo/a y paciente con aquellos aspectos de mi personalidad que no me gustan."])),
]


def campos(t):
    c = {"tipo": "cuestionario", "instruccion": t["instruccion"]}
    if "opciones" in t: c["opciones"] = t["opciones"]
    if "rango" in t: c["rango"] = t["rango"]
    c["puntaje"] = t["puntaje"]
    c["items"] = t["items"]
    c["fuente"] = t["fuente"]
    if t.get("aviso"): c["aviso"] = t["aviso"]
    return [c]


def sql():
    out = ["-- Tests de libre acceso (generado por db/tests_libres.py); fuentes en diseno/TESTS_LIBRES_VERIFICACION.md",
           "insert into materiales (clave, tipo, titulo, enfoque, intro, campos) values"]
    f = []
    for t in TESTS:
        f.append("  ('%s', 'cuestionario', $t$%s$t$, $t$%s$t$, $t$%s$t$, $j$%s$j$::jsonb)" % (
            t["clave"], t["titulo"], t["enfoque"], t["intro"], json.dumps(campos(t), ensure_ascii=False)))
    out.append(",\n".join(f))
    out.append("on conflict (clave) do update set titulo = excluded.titulo, enfoque = excluded.enfoque,\n  intro = excluded.intro, campos = excluded.campos, actualizado_en = now();")
    return "\n".join(out) + "\n"


if __name__ == "__main__":
    print(sql(), end="")
