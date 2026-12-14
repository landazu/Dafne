#!/bin/bash
# ════════════════════════════════════════════════════════════════════════════
# Arma las carpetas de los dos SITIOS DE PRUEBA, listas para arrastrar a Netlify.
#
#   despliegue/pruebas-terapeuta/   Dafne-terapeuta 1.2 (inicio de sesión y
#                                   casos en la base), conectada a dafne-pruebas
#   despliegue/pruebas-paciente/    la app del paciente, también en dafne-pruebas
#
# Son sitios NUEVOS, separados del Dafne que usa el equipo. Nunca se arrastran
# al sitio de producción: ese se sigue publicando desde "netlify commit/".
#
# Solo copia lo que cada sitio necesita: nada de db/, PLAN, ejemplos de casos,
# skills ni .git. Se niega a armar si algo apunta al proyecto de producción.
#
# Uso, desde la carpeta del proyecto:   bash despliegue/preparar_pruebas.sh
# ════════════════════════════════════════════════════════════════════════════
set -euo pipefail
cd "$(dirname "$0")/.."

PRODUCCION="dsjosfhznqrjgbcfidtd"   # proyecto Supabase "Dafne": aquí no
PRUEBAS="bljubzuciobpxcduyrip"      # proyecto Supabase "dafne-pruebas"

falla() { echo "✗ $1" >&2; exit 1; }

# ── Controles antes de copiar nada ──────────────────────────────────────────
for f in dafne-config.js paciente/config.js; do
  grep -q "$PRODUCCION" "$f" && falla "$f apunta a PRODUCCIÓN. Estos sitios son de prueba."
  grep -q "$PRUEBAS" "$f" || falla "$f no apunta a dafne-pruebas."
done
grep -q "entorno: 'pruebas'" dafne-config.js || falla "dafne-config.js no dice entorno: 'pruebas'."
grep -q "ENTORNO = 'pruebas'" paciente/config.js || falla "paciente/config.js no dice ENTORNO = 'pruebas'."

T=despliegue/pruebas-terapeuta
P=despliegue/pruebas-paciente
rm -rf "$T" "$P"
mkdir -p "$T/netlify/functions" "$T/vendor" "$T/icons" "$P/paciente" "$P/icons"

# Cabeceras comunes: nadie indexa estos sitios.
CABECERAS='/*
  X-Robots-Tag: noindex, nofollow
  Referrer-Policy: no-referrer'

# ── Sitio 1: Dafne-terapeuta ────────────────────────────────────────────────
cp index.html sw.js manifest.json robots.txt dafne-config.js dafne-nube.js dafne-enviar.js dafne-documentos.js dafne-nube.css "$T/"
cp vendor/supabase-js-2.116.0.umd.js "$T/vendor/"
cp icons/*.png "$T/icons/"
# Rediseño (dic 2026): capa de diseño, tipografías propias y la mascota
cp dafne-diseno.css "$T/"
mkdir -p "$T/fuentes" "$T/dafne-img"
cp fuentes/*.woff2 fuentes/OFL-*.txt "$T/fuentes/"
cp dafne-img/*.avif dafne-img/*.png "$T/dafne-img/"
cp netlify/functions/claude-proxy.js "$T/netlify/functions/"
cp netlify.toml "$T/"
printf '%s\n' "$CABECERAS" > "$T/_headers"

# ── Sitio 2: app del paciente ───────────────────────────────────────────────
# Vive en /paciente/ (así su ícono ../icons/ funciona igual que en local); la
# raíz redirige ahí.
# prueba.html y falso-supabase.js son solo para probar en local: no se publican.
rsync -a --exclude DISENO.md --exclude '.DS_Store' --exclude prueba.html --exclude falso-supabase.js paciente/ "$P/paciente/"
cp icons/*.png "$P/icons/"
cp robots.txt "$P/"
printf '%s\n' "$CABECERAS" > "$P/_headers"
printf '/  /paciente/  302\n' > "$P/_redirects"

# ── Comprobación final: nada clínico ni interno se coló ─────────────────────
for d in "$T" "$P"; do
  if find "$d" \( -name '*.json' ! -name manifest.json \) -o -name '*.sql' -o -name '*.md' -o -name '*.skill' -o -name '.git' | grep -q .; then
    falla "En $d hay archivos que no deben publicarse."
  fi
  grep -rq "$PRODUCCION" "$d" && falla "En $d hay una referencia al proyecto de producción."
  find "$d" \( -name prueba.html -o -name falso-supabase.js \) | grep -q . && falla "En $d se coló el Supabase simulado."
done

echo "✓ Listo. Para arrastrar a Netlify (cada una en un sitio NUEVO):"
echo "    $T   ($(find "$T" -type f | wc -l | tr -d ' ') archivos)"
echo "    $P   ($(find "$P" -type f | wc -l | tr -d ' ') archivos)"
