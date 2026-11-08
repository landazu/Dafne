#!/bin/bash
# ════════════════════════════════════════════════════════════════════════════
# Arma el PAQUETE DE PRODUCCIÓN de Dafne en despliegue/produccion/
#
#   supabase/            lo que la CLI de Supabase sube al proyecto "Dafne":
#     config.toml          qué funciones piden sesión y cuáles no
#     migrations/          db/00 … db/35 en orden (las que agregan un valor a un
#                          tipo van partidas en dos, como se aplicaron en pruebas)
#     functions/           las cuatro Edge Functions
#   sitio-terapeuta/     Dafne-terapeuta, conectada a producción
#   sitio-paciente/      la app del paciente, conectada a producción
#   secretos.env         plantilla de secretos (la llenas tú; no se sube a git)
#
# Uso, desde la carpeta del proyecto:
#   bash despliegue/preparar_produccion.sh ensayo   → para el ensayo con un paciente
#        ficticio: admite el texto de confidencialidad de prueba y deja a la vista
#        la marca "ensayo".
#   bash despliegue/preparar_produccion.sh final    → para pacientes reales: exige
#        despliegue/textos/confidencialidad-terapeutas.txt (el contrato de EJE).
#
# Lee los datos de despliegue/produccion.conf. Se niega a armar si falta algo o
# si cualquier archivo apunta al proyecto de pruebas.
# Este script NO se conecta a nada: solo arma carpetas.
# ════════════════════════════════════════════════════════════════════════════
set -euo pipefail
cd "$(dirname "$0")/.."

MODO="${1:-}"
falla() { echo "✗ $1" >&2; exit 1; }
[ "$MODO" = "ensayo" ] || [ "$MODO" = "final" ] || falla "Uso: bash despliegue/preparar_produccion.sh ensayo|final"

PRUEBAS="bljubzuciobpxcduyrip"
# shellcheck disable=SC1090
source "${PRODUCCION_CONF:-despliegue/produccion.conf}"

# ── Controles de la configuración ───────────────────────────────────────────
[ "$SUPABASE_REF" = "dsjosfhznqrjgbcfidtd" ] || falla "SUPABASE_REF no es el proyecto Dafne de producción."
case "$SUPABASE_KEY" in
  sb_publishable_*) ;;
  sb_secret_*|eyJ*) falla "Esa clave es SECRETA. Usa la 'Publishable key' (sb_publishable_…)." ;;
  *) falla "Falta SUPABASE_KEY en despliegue/produccion.conf (la Publishable key de Dafne)." ;;
esac
for v in URL_TERAPEUTA URL_PACIENTE; do
  u="${!v}"
  [[ "$u" =~ ^https://[a-z0-9.-]+$ ]] || falla "$v debe ser https://dominio, sin barra ni ruta al final (hoy: $u)."
  [[ "$u" == *pruebas* ]] && falla "$v parece el sitio de pruebas."
done
[ "$URL_TERAPEUTA" != "$URL_PACIENTE" ] || falla "Los dos sitios no pueden tener la misma dirección."

CONTRATO=despliegue/textos/confidencialidad-terapeutas.txt
if [ "$MODO" = "final" ]; then
  [ -s "$CONTRATO" ] || falla "Para 'final' falta $CONTRATO (el contrato de confidencialidad de EJE, un párrafo por bloque)."
  ENTORNO=produccion
else
  ENTORNO=ensayo
fi

SUPA_URL="https://$SUPABASE_REF.supabase.co"
D=despliegue/produccion
# Conserva secretos.env si ya lo llenaste.
GUARDA=""
[ -f "$D/secretos.env" ] && GUARDA="$(mktemp)" && cp "$D/secretos.env" "$GUARDA"
rm -rf "$D"
mkdir -p "$D/supabase/migrations" "$D/supabase/functions" \
         "$D/sitio-terapeuta/netlify/functions" "$D/sitio-terapeuta/vendor" "$D/sitio-terapeuta/icons" \
         "$D/sitio-paciente/paciente" "$D/sitio-paciente/icons"

# ── 1 · Migraciones ─────────────────────────────────────────────────────────
# versión (la misma que en pruebas cuando existe) | archivo | parte (todo, 1 o 2)
MIGRACIONES='
20260918152836|00_base|todo
20260918152921|01_esquema_caso|todo
20260918152940|02_politicas_rls|todo
20260922015907|05_fundamentos_caso|todo
20260922020603|06_guardar_cargar_caso|todo
20260924023509|08_parte_sesion|todo
20260924025517|10_proxima_sesion|todo
20260924030759|11_diario|todo
20260925174953|13_tareas|todo
20260929022620|15_perfil_y_permisos|todo
20261021172903|19_avisos_por_correo|todo
20261021202719|21_consentimiento_terapia_grabacion|todo
20261021214524|23_cuestionarios|1
20261021214551|23_cuestionarios|2
20261022145945|25_mapa_compartido|todo
20261022153942|27_aviso_mapa|1
20261022153947|27_aviso_mapa|2
20261022220245|29_ia_chat|todo
20261023190857|31_aviso_alerta_terapeuta|todo
20261105145006|33_alta_terapeutas|todo
20261106185543|35_segundo_factor_en_la_base|todo
20261107213912|37_estado_paciente_y_reasignacion|todo
20261107221206|39_tareas_de_recurso|1
20261107221302|39_tareas_de_recurso|2
20261107223140|41_instrumentos_rumbo_mapa_gps|todo
20261107234124|43_tests_libres|todo
20261108024055|45_correccion_espanol_cuestionarios|todo
20261108034739|46_correccion_dass21|todo
'
MARCA='^-- ── Parte 2'
while IFS='|' read -r ver arch parte; do
  [ -n "$ver" ] || continue
  src="db/$arch.sql"; [ -f "$src" ] || falla "Falta $src"
  case "$parte" in
    todo) dst="$D/supabase/migrations/${ver}_${arch}.sql"; cp "$src" "$dst" ;;
    1)    dst="$D/supabase/migrations/${ver}_${arch}_parte1.sql"
          grep -q "$MARCA" "$src" || falla "$src no tiene la marca de Parte 2"
          awk -v m="$MARCA" '$0 ~ m {exit} {print}' "$src" > "$dst" ;;
    2)    dst="$D/supabase/migrations/${ver}_${arch}_parte2.sql"
          printf -- '-- %s · parte 2 (la parte 1 agrega el valor del tipo)\n' "$arch" > "$dst"
          awk -v m="$MARCA" 'f {print} $0 ~ m {f=1; print}' "$src" >> "$dst" ;;
  esac
done <<< "$MIGRACIONES"
# Todas las migraciones de db/ deben estar en la lista (salvo pruebas y 03).
for f in db/[0-9][0-9]_*.sql; do
  b="$(basename "$f" .sql)"
  case "$b" in *prueba*|03_verificacion) continue ;; esac
  grep -q "|$b|" <<< "$MIGRACIONES" || falla "db/$b.sql no está en la lista de migraciones de este script."
done

# ── 2 · Edge Functions ──────────────────────────────────────────────────────
for fn in avisar-pacientes dafne-entender ia-claude alta-terapeuta; do
  mkdir -p "$D/supabase/functions/$fn"
  cp "supabase/functions/$fn/index.ts" "$D/supabase/functions/$fn/"
done
cat > "$D/supabase/config.toml" <<EOF
# Lo usa la CLI de Supabase para subir a "Dafne" ($SUPABASE_REF). Armado por
# despliegue/preparar_produccion.sh: no editar a mano.
project_id = "dafne-produccion"

[db]
major_version = 17

# Cada función revisa la sesión por su cuenta (o es de servidor a servidor),
# salvo dafne-entender, que exige el token del paciente desde la puerta.
[functions.avisar-pacientes]
verify_jwt = false
[functions.ia-claude]
verify_jwt = false
[functions.alta-terapeuta]
verify_jwt = false
[functions.dafne-entender]
verify_jwt = true
EOF

# ── 3 · Plantilla de secretos (solo nombres; los valores los pones tú) ──────
if [ -n "$GUARDA" ]; then
  mv "$GUARDA" "$D/secretos.env"
else
  cat > "$D/secretos.env" <<EOF
# Secretos de las Edge Functions de PRODUCCIÓN. Llena los valores y súbelos con:
#   supabase secrets set --env-file secretos.env
# Este archivo NO se sube a git. Bórralo cuando termines si quieres.
ANTHROPIC_API_KEY=
RESEND_API_KEY=
AVISOS_FROM=Dafne <avisos@ejehumano.com>
APP_URL_PACIENTE=$URL_PACIENTE/paciente/
APP_URL_TERAPEUTA=$URL_TERAPEUTA/
ORIGENES_PERMITIDOS=$URL_TERAPEUTA
DAFNE_MODELO=claude-sonnet-5-5
EOF
fi

# ── 4 · Sitios ──────────────────────────────────────────────────────────────
CABECERAS='/*
  X-Robots-Tag: noindex, nofollow
  Referrer-Policy: no-referrer'

T="$D/sitio-terapeuta"
cp index.html sw.js manifest.json robots.txt dafne-config.js dafne-nube.js dafne-enviar.js dafne-documentos.js dafne-nube.css "$T/"
cp vendor/supabase-js-2.116.0.umd.js "$T/vendor/"
cp icons/*.png "$T/icons/"
cp netlify/functions/claude-proxy.js "$T/netlify/functions/"
cp netlify.toml "$T/"
printf '%s\n' "$CABECERAS" > "$T/_headers"

P="$D/sitio-paciente"
rsync -a --exclude DISENO.md --exclude '.DS_Store' --exclude prueba.html --exclude falso-supabase.js paciente/ "$P/paciente/"
cp icons/*.png "$P/icons/"
cp robots.txt "$P/"
printf '%s\n' "$CABECERAS" > "$P/_headers"
printf '/  /paciente/  302\n' > "$P/_redirects"

# Configuración de Dafne-terapeuta (se reescribe entera, sin rastro de pruebas).
CONTRATO_JS="null"
if [ "$MODO" = "final" ]; then
  CONTRATO_JS="$(python3 -I -c '
import json, sys
t = open(sys.argv[1], encoding="utf-8").read().replace("\r\n", "\n")
ps = [" ".join(p.split()) for p in t.split("\n\n") if p.strip()]
print(json.dumps(ps, ensure_ascii=False, indent=2))' "$CONTRATO")"
fi
cat > "$T/dafne-config.js" <<EOF
// Configuración de PRODUCCIÓN (armada por despliegue/preparar_produccion.sh $MODO).
// La clave publishable va en el navegador por diseño; lo que protege los datos es
// el inicio de sesión con código de 6 dígitos y las políticas de la base.
window.DAFNE_CONFIG = {
  entorno: '$ENTORNO',
  supabaseUrl: '$SUPA_URL',
  supabaseKey: '$SUPABASE_KEY',
  urlPaciente: '$URL_PACIENTE/paciente/',
  inactividadMin: 120,
  autoguardadoSeg: 5,
  textoConfidencialidad: $CONTRATO_JS,
};
EOF

cat > "$P/paciente/config.js" <<EOF
// Configuración de PRODUCCIÓN (armada por despliegue/preparar_produccion.sh $MODO).
// La clave publishable va en el navegador por diseño; lo que protege los datos
// son las políticas de la base.
export const SUPABASE_URL = '$SUPA_URL';
export const SUPABASE_KEY = '$SUPABASE_KEY';
export const ENTORNO = '$ENTORNO';
EOF

# ── 5 · Comprobaciones finales ──────────────────────────────────────────────
grep -rIl "$PRUEBAS" "$D" | grep -v '/secretos.env$' | grep -q . && \
  falla "Hay referencias al proyecto de PRUEBAS en: $(grep -rIl "$PRUEBAS" "$D" | tr '\n' ' ')"
for s in "$T" "$P"; do
  find "$s" \( -name '*.json' ! -name manifest.json \) -o -name '*.sql' -o -name '*.md' -o -name '*.skill' -o -name '.git' \
    -o -name prueba.html -o -name falso-supabase.js | grep -q . && falla "En $s hay archivos que no deben publicarse."
  grep -rIlE "sb_secret_[A-Za-z0-9_-]{20,}|sk-ant-[A-Za-z0-9_-]{20,}|re_[A-Za-z0-9]{8,}_[A-Za-z0-9]{8,}" "$s" | grep -q . \
    && falla "En $s aparece una clave secreta."
done
grep -q "pruebas-terapeuta\|pruebas-paciente" "$T/dafne-config.js" "$P/paciente/config.js" && falla "La configuración apunta a un sitio de pruebas."

N=$(ls "$D/supabase/migrations" | wc -l | tr -d ' ')
echo "✓ Paquete de producción ($MODO) listo en $D"
echo "    supabase/migrations   $N archivos"
echo "    supabase/functions    4 funciones"
echo "    sitio-terapeuta       $(find "$T" -type f | wc -l | tr -d ' ') archivos  → $URL_TERAPEUTA"
echo "    sitio-paciente        $(find "$P" -type f | wc -l | tr -d ' ') archivos  → $URL_PACIENTE/paciente/"
echo "    secretos.env          llénalo antes de subir los secretos"
