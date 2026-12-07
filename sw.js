// DENGUE PREDICT IA · app web independiente (2026-12-07T07:14+00:00)
const CACHE = 'dpi-pwa-2026-12-07T0714b';  // solo borra cachés propios (dpi-pwa-*): el origen se comparte con El Niño Piura
const APP = ["./", "estilos.css", "iconos/apple-touch-icon.png", "iconos/favicon-32.png", "iconos/icono-192.png", "iconos/icono-512.png", "iconos/icono-maskable-512.png", "iconos/icono.ico", "iconos/icono.svg", "iconos/qr.svg", "index.html", "instalador/instalar-dengue-predict-ia.cmd", "js/app-pwa.js", "js/estatico.js", "js/filtros.js", "js/instalar.js", "js/local.js", "js/main.js", "js/nucleo.js", "js/series.js", "js/vistas/admin.js", "js/vistas/alertas.js", "js/vistas/clima.js", "js/vistas/comparacion.js", "js/vistas/datos.js", "js/vistas/evolucion.js", "js/vistas/investigacion.js", "js/vistas/mapa.js", "js/vistas/proy2027.js", "js/vistas/real2026.js", "js/vistas/resumen.js", "manifest.webmanifest", "vendor/maplibre-gl.css", "vendor/maplibre-gl.js", "vendor/plotly-es.js", "vendor/plotly.min.js"];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(APP)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('dpi-pwa-') && x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); if (r.ok) caches.open(CACHE).then((x) => x.put(e.request, c)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
