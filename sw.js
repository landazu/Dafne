// DAFNE — service worker: habilita instalación como app y uso sin conexión.
// Sube CACHE_VERSION cada vez que publiques cambios importantes en index.html
// para forzar a los clientes a bajar la versión nueva.
const CACHE_VERSION = 'dafne-v1.11.4'; // v1.11.4: la pantalla se achica sobre el teclado del teléfono. v1.11.3: Enviar al paciente, Ayuda y Configuración ya no quedan tapadas por la cabecera en el teléfono. v1.11.2: candado de contenido (CSP), cabeceras de seguridad y «olvidé mi contraseña» que ya no se cierra solo. v1.11.1: el mapa compartido es solo el bucle principal y lo que lo frena, sin hipótesis. v1.11.0: rediseño (Sesiones, Mapa, Formulación, Evaluar), transcripciones, «Actualizar el mapa» y borrador de formulación con Dafne. v1.10.2: pista de «primera vez» en el ingreso. v1.10.1: español de los cuestionarios corregido (adaptación Ecuador). v1.10.0: seis tests de libre acceso con sus puntajes. v1.9.0: catálogo con filtros, RUMBO y MAPA al caso, certificado. v1.8.0: estado del paciente, reasignación por el admin. v1.7.0: alta de terapeutas (firma de confidencialidad, panel Equipo). v1.6.0: abrir archivo = combinar con el paciente; IA por Supabase (ia-claude). v1.5.1: alertas con estado del correo. v1.5.0: compartir el mapa (ARF), cuestionarios con puntaje, consentimientos por modulo

// Solo archivos que existen realmente en el sitio publicado.
// OJO: './dafne_app_1.0.html' estaba aquí pero NO se despliega (el sitio sirve
// index.html), y como cache.addAll() falla entero si un recurso da 404, el
// service worker nunca llegaba a instalarse: sin modo sin conexión y sin
// posibilidad de instalar la PWA.
const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './dafne-config.js',
  './dafne-nube.js',
  './dafne-enviar.js',
  './dafne-documentos.js',
  './dafne-nube.css',
  './dafne-diseno.css',
  './fuentes/figtree.woff2',
  './fuentes/fraunces.woff2',
  './dafne-img/contenta.avif',
  './dafne-img/feliz.avif',
  './dafne-img/pensativa.avif',
  './dafne-img/serena.avif',
  './dafne-img/neutral.avif',
  './dafne-img/tranquila.avif',
  './vendor/supabase-js-2.116.0.umd.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

// Precarga tolerante a fallos: si un recurso no está disponible, se omite en
// vez de abortar toda la instalación.
async function precache() {
  const cache = await caches.open(CACHE_VERSION);
  await Promise.all(APP_SHELL.map(url =>
    cache.add(new Request(url, { cache: 'reload' }))
      .catch(err => console.warn('[DAFNE sw] no se pudo precargar', url, err))
  ));
}

self.addEventListener('install', event => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_VERSION).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Solo guardamos en caché respuestas correctas y propias del sitio. Antes se
// cacheaba cualquier cosa, incluido un 404, que luego se servía sin conexión.
function isCacheable(res) {
  return res && res.ok && res.type === 'basic';
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // no tocamos peticiones externas

  // Nunca cachear la función de IA: debe ir siempre a la red.
  if (url.pathname.startsWith('/.netlify/')) return;

  // Las llamadas a la base (Supabase) son de otro origen y ya quedan fuera de
  // arriba: nunca pasan por el caché, así que ningún dato clínico se guarda aquí.

  const isIcon = url.pathname.includes('/icons/');

  if (isIcon) {
    // Íconos: caché primero (no cambian), red de respaldo.
    event.respondWith(
      caches.match(req).then(cached => cached || fetch(req).then(res => {
        if (isCacheable(res)) {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then(cache => cache.put(req, copy));
        }
        return res;
      }))
    );
    return;
  }

  // Todo lo demás (HTML, manifest, JSON de datos): RED PRIMERO para que las
  // actualizaciones lleguen siempre; el caché es solo respaldo sin conexión.
  // Cache-first aquí causaba que archivos de datos actualizados (p.ej. un caso
  // de ejemplo regenerado) siguieran sirviéndose en versión vieja.
  event.respondWith(
    fetch(req).then(res => {
      if (isCacheable(res)) {
        const copy = res.clone();
        caches.open(CACHE_VERSION).then(cache => cache.put(req, copy));
      }
      return res;
    }).catch(() => caches.match(req).then(cached => cached ||
      (req.mode === 'navigate'
        ? caches.match('./index.html').then(c => c || caches.match('./'))
        : Response.error())))
  );
});
