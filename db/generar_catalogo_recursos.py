#!/usr/bin/env python3
"""Genera el INSERT del catálogo de tareas de tipo 'recurso' a partir de
paciente/recursos.js, paciente/meditaciones.js y paciente/recursos-sociales.js
(las claves de RECURSOS; 29 al 18 dic 2026).

Uso, desde la carpeta del proyecto:
    python3 db/generar_catalogo_recursos.py > db/NN_catalogo_recursos.sql
Cuando la sesión del paciente agrega recursos nuevos, se vuelve a correr y la
migración resultante (idempotente: on conflict do update) los suma al catálogo.
Con claves como argumentos, solo genera esas (para sumar las nuevas sin
reescribir las demás):
    python3 db/generar_catalogo_recursos.py romper_hielo escalera > db/NN_….sql
El 'enfoque' es una etiqueta para el terapeuta: se edita en ENFOQUE de abajo.
"""
import re, sys

ENFOQUE = {
    'tip': 'DBT', 'accion_opuesta': 'DBT', 'dear_man': 'DBT', 'anclaje': 'Mindfulness · DBT',
    'valores': 'ACT', 'brujula': 'ACT', 'hojas': 'ACT', 'autobus': 'ACT', 'arenas': 'ACT', 'cielo': 'ACT', 'cuerda': 'ACT',
    'lugar': 'CFT', 'yo_compasivo': 'CFT', 'pausa': 'CFT',
    'rueda': 'EFT', 'cuerpo': 'EFT',
    'respiracion': 'Regulación', 'cuadrada': 'Regulación', 'relajacion': 'Regulación',
    'autocuidado': 'Cuidado', 'nutre': 'Cuidado', 'sueno': 'CBT · Sueño',
    'espacio_respiracion': 'Mindfulness (MBCT)', 'echar_ancla': 'Mindfulness (ACT)',
    'romper_hielo': 'Habilidades sociales', 'sostener_conversacion': 'Habilidades sociales',
    'acercarte': 'Habilidades sociales', 'preguntas_pareja': 'Pareja',
    'escalera': 'Exposición (CBT)',
}

def bloques(ruta):
    s = open(ruta, encoding='utf-8').read()
    out = []
    for m in re.finditer(r"clave:\s*'([a-z_0-9]+)',\s*grupo:\s*'([a-z]+)'", s):
        sig = re.search(r"clave:\s*'[a-z_0-9]+',\s*grupo:", s[m.end():])
        b = s[m.start(): m.end() + (sig.start() if sig else len(s))]
        def campo(n):
            r = re.search(n + r":\s*'((?:[^'\\]|\\.)*)'", b)
            return r.group(1).replace("\\'", "'") if r else None
        out.append((m.group(1), campo('titulo'), campo('intro') or campo('para')))
    return out

recursos = bloques('paciente/recursos.js') + bloques('paciente/meditaciones.js') + bloques('paciente/recursos-sociales.js')
solo = set(sys.argv[1:])
if solo:
    faltan = solo - {r[0] for r in recursos}
    if faltan:
        sys.exit('Claves que no existen en la app: ' + ', '.join(sorted(faltan)))
    recursos = [r for r in recursos if r[0] in solo]
if not recursos:
    sys.exit('No se encontró ningún recurso')
campos = ('[{"tipo":"texto","clave":"reflexion","pregunta":"¿Qué notaste al practicarlo?",'
          '"ayuda":"Escribe lo que quieras compartir con tu terapeuta.","filas":4}]')
print("-- Catálogo de tareas de tipo 'recurso' (generado por db/generar_catalogo_recursos.py)")
print("insert into materiales (clave, tipo, titulo, enfoque, intro, campos, recurso) values")
filas = []
for clave, titulo, intro in recursos:
    filas.append("  ('recurso_%s', 'recurso', $t$%s$t$, $t$%s$t$, $t$%s$t$, $j$%s$j$::jsonb, '%s')"
                 % (clave, titulo, ENFOQUE.get(clave, 'Recurso'), intro or '', campos, clave))
print(",\n".join(filas))
print("on conflict (clave) do update set titulo = excluded.titulo, enfoque = excluded.enfoque,\n"
      "  intro = excluded.intro, recurso = excluded.recurso, actualizado_en = now();")
