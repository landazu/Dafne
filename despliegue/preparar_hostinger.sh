#!/bin/bash
# ════════════════════════════════════════════════════════════════════════════
# Arma los DOS SITIOS REALES de Dafne para Hostinger, en despliegue/hostinger/
#
#   dafne/            → https://dafne.ejehumano.com            (pacientes)
#   dafneterapeuta/   → https://dafneterapeuta.ejehumano.com   (terapeutas)
#   dafne.zip, dafneterapeuta.zip   (lo mismo, para subir y descomprimir)
#
# Desde el 8 dic 2026 hay UNA sola base: el proyecto "Dafne producción"
# (bljubzuciobpxcduyrip, el que antes se llamaba dafne-pruebas). El proyecto
# vacío "Dafne" (dsjosfhznqrjgbcfidtd) no se usa.
#
# Los archivos fuente no se tocan: la configuración de producción se escribe
# solo en las carpetas armadas. Este script no se conecta a nada.
#
# Uso, desde la carpeta del proyecto:   bash despliegue/preparar_hostinger.sh
# ════════════════════════════════════════════════════════════════════════════
set -euo pipefail
cd "$(dirname "$0")/.."

URL_PACIENTE="https://dafne.ejehumano.com"
URL_TERAPEUTA="https://dafneterapeuta.ejehumano.com"
REF="bljubzuciobpxcduyrip"
SIN_USO="dsjosfhznqrjgbcfidtd"

falla() { echo "✗ $1" >&2; exit 1; }

SUPA_URL="https://$REF.supabase.co"
CLAVE="$(sed -n "s/.*supabaseKey: '\(sb_publishable_[A-Za-z0-9_-]*\)'.*/\1/p" dafne-config.js)"
[ -n "$CLAVE" ] || falla "No encontré la clave publicable en dafne-config.js."
grep -q "$REF" dafne-config.js || falla "dafne-config.js no apunta a la base real."
grep -q "$REF" paciente/config.js || falla "paciente/config.js no apunta a la base real."

D=despliegue/hostinger
T="$D/dafneterapeuta"
P="$D/dafne"
rm -rf "$D"
mkdir -p "$T/vendor" "$T/icons" "$P/paciente" "$P/icons"

# ── Dafne-terapeuta ─────────────────────────────────────────────────────────
cp index.html sw.js manifest.json robots.txt dafne-config.js dafne-nube.js dafne-enviar.js dafne-documentos.js dafne-nube.css "$T/"
cp vendor/supabase-js-2.116.0.umd.js "$T/vendor/"
cp icons/*.png "$T/icons/"
# Rediseño (dic 2026): capa de diseño, tipografías propias y la mascota
cp dafne-diseno.css "$T/"
mkdir -p "$T/fuentes" "$T/dafne-img"
cp fuentes/*.woff2 fuentes/OFL-*.txt "$T/fuentes/"
cp dafne-img/*.avif dafne-img/*.png "$T/dafne-img/"

cat > "$T/dafne-config.js" <<EOF
// Configuración de PRODUCCIÓN (armada por despliegue/preparar_hostinger.sh).
// La clave publishable va en el navegador por diseño; lo que protege los datos es
// el inicio de sesión con código de 6 dígitos y las políticas de la base.
window.DAFNE_CONFIG = {
  entorno: 'produccion',
  supabaseUrl: '$SUPA_URL',
  supabaseKey: '$CLAVE',
  urlPaciente: '$URL_PACIENTE/paciente/',
  inactividadMin: 120,
  autoguardadoSeg: 5,
};
EOF

# ── App del paciente (vive en /paciente/; la raíz redirige ahí) ─────────────
rsync -a --exclude DISENO.md --exclude '.DS_Store' --exclude prueba.html --exclude falso-supabase.js paciente/ "$P/paciente/"
cp icons/*.png "$P/icons/"
cp robots.txt "$P/"

cat > "$P/paciente/config.js" <<EOF
// Configuración de PRODUCCIÓN (armada por despliegue/preparar_hostinger.sh).
// La clave publishable va en el navegador por diseño; lo que protege los datos
// son las políticas de la base.
export const SUPABASE_URL = '$SUPA_URL';
export const SUPABASE_KEY = '$CLAVE';
export const ENTORNO = 'produccion';
EOF

# ── Reglas del servidor (Hostinger usa .htaccess) ───────────────────────────
# $1 = archivo, $2 = línea extra de redirección (o vacío)
htaccess() {
  {
    cat <<'EOF'
Options -Indexes
RewriteEngine On
# Siempre con candado.
RewriteCond %{HTTPS} off
RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]
EOF
    [ -n "$2" ] && printf '%s\n' "$2"
    cat <<'EOF'

<IfModule mod_headers.c>
  # Ningún buscador indexa estas apps.
  Header set X-Robots-Tag "noindex, nofollow"
  Header set Referrer-Policy "no-referrer"
  Header set X-Content-Type-Options "nosniff"
  # Siempre por conexión segura, también la próxima vez (un año).
  Header always set Strict-Transport-Security "max-age=31536000"
  # Ninguna otra página puede meter la app dentro de la suya.
  Header always set X-Frame-Options "DENY"
  Header always set Content-Security-Policy "frame-ancestors 'none'; upgrade-insecure-requests"
  # El navegador pregunta siempre si hay versión nueva del código.
  <FilesMatch "\.(html|js|css|json)$">
    Header set Cache-Control "no-cache"
  </FilesMatch>
</IfModule>
EOF
  } > "$1"
}
htaccess "$T/.htaccess" ""
htaccess "$P/.htaccess" 'RewriteRule ^$ /paciente/ [L,R=302]'

# ── Comprobaciones ──────────────────────────────────────────────────────────
for s in "$T" "$P"; do
  find "$s" \( -name '*.json' ! -name manifest.json \) -o -name '*.sql' -o -name '*.md' -o -name '*.skill' -o -name '.git' \
    -o -name prueba.html -o -name falso-supabase.js | grep -q . && falla "En $s hay archivos que no deben publicarse."
  grep -rIl "$SIN_USO" "$s" | grep -q . && falla "En $s hay una referencia al proyecto vacío."
  grep -rIlE "sb_secret_[A-Za-z0-9_-]{20,}|sk-ant-[A-Za-z0-9_-]{20,}|re_[A-Za-z0-9]{8,}_[A-Za-z0-9]{8,}" "$s" | grep -q . \
    && falla "En $s aparece una clave secreta."
done
grep -rIl "netlify.app" "$T/dafne-config.js" "$P/paciente/config.js" | grep -q . && falla "La configuración apunta a Netlify."

# Permisos normales para el servidor web (15 dic: algunos archivos de Google
# Drive salían con 600 y Hostinger respondía 403 a manifest.json e íconos).
find "$T" "$P" -type d -exec chmod 755 {} +
find "$T" "$P" -type f -exec chmod 644 {} +
(cd "$T" && zip -qr ../dafneterapeuta.zip . -x '.DS_Store')
(cd "$P" && zip -qr ../dafne.zip . -x '.DS_Store')

echo "✓ Listo:"
echo "    $P.zip   ($(find "$P" -type f | wc -l | tr -d ' ') archivos) → $URL_PACIENTE"
echo "    $T.zip   ($(find "$T" -type f | wc -l | tr -d ' ') archivos) → $URL_TERAPEUTA"
