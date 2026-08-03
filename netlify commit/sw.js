// DAFNE — service worker: habilita instalación como app y uso sin conexión.
// Sube CACHE_VERSION cada vez que publiques cambios importantes en dafne_app_1.0.html
// para forzar a los clientes a bajar la versión nueva.
const CACHE_VERSION = 'dafne-v1.1.7'; // v1.1.7: asesoria clinica IA (recomendaciones sin modificar la red)
const APP_SHELL = [
  './dafne_app_1.0.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(cache => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_VERSION).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  const isIcon = url.pathname.includes('/icons/');

  if (isIcon) {
    // Íconos: caché primero (no cambian), red de respaldo.
    event.respondWith(
      caches.match(req).then(cached => cached || fetch(req).then(res => {
        const copy = res.clone();
        caches.open(CACHE_VERSION).then(cache => cache.put(req, copy));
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
      const copy = res.clone();
      caches.open(CACHE_VERSION).then(cache => cache.put(req, copy));
      return res;
    }).catch(() => caches.match(req).then(cached => cached ||
      (req.mode === 'navigate' ? caches.match('./dafne_app_1.0.html') : Response.error())))
  );
});
