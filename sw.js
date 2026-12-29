/* Service worker de Estaciona: guarda la app en el celular para que abra rápido.
   Al publicar una versión nueva, cambia VERSION: la app muestra "Actualizar". */
const VERSION = 'est-2.14.57';
// G227: la lista no lleva los íconos de 512 (los pide el teléfono al instalar) ni las letras que casi nadie usa: la elegida se guarda al usarla.
//   'x/' ya es la página 'x/index.html': no se baja dos veces. 'no-cache' = pregunta si cambió; lo que ya bajó la página no se baja de nuevo.
const ARCHIVOS = [
  './', 'manifest.webmanifest', 'css/app.css',
  'js/config.js', 'js/adelanto.js', 'js/tarde.js', 'js/publica.js', 'js/ayuda-mas.js', 'js/errores.js', 'js/cola.js', 'js/empresa.js', 'js/buscar.js', 'js/limpiar.js', 'js/equipos.js', 'js/filtro.js', 'css/vendor/letras/inter.woff2', 'js/ui.js', 'css/vendor/bootstrap-utilities.min.css', 'js/seguro.js', 'js/vitrina.js', 'js/datos.js', 'js/carga.js', 'js/ayuda.js', 'js/fechas.js', 'js/midominio.js', 'js/ia.js', 'js/ficha.js', 'js/arriendos.js', 'js/est-motor.js', 'js/est-importador.js', 'js/est-links.js', 'js/estudio.js', 'js/recurrente.js', 'js/cierre.js', 'js/qr.js', 'js/comprobante.js', 'js/modulos.js', 'js/premium.js', 'js/humano.js', 'js/verificar.js', 'js/pagos.js', 'js/respaldo.js', 'js/voz.js', 'js/fotos.js', 'js/auto.js', 'js/barra.js', 'css/tema.css', 'js/base.js', 'js/iconos.js', 'js/instalar.js', 'js/mapa.js', 'js/app.js', 'js/admin.js',
  'vendor/supabase.js', 'vendor/591.supabase.js', 'vendor/leaflet.js', 'vendor/leaflet.css', 'vendor/maplibre-gl.js', 'vendor/maplibre-gl.css', 'vendor/leaflet-maplibre-gl.js',
  'vendor/leaflet.markercluster.js', 'vendor/MarkerCluster.css', 'vendor/qrcode.js',
  'icons/icon-192.png'
];

// G226: si en este teléfono ya hay una versión guardada, se conserva (solo se baja lo que falte): la nueva llega con "Actualizar", cuando se libera.
//   Antes, cualquier cambio en este archivo bajaba la versión nueva encima de la que la persona tenía abierta.
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then(async (c) => {
    const hay = await Promise.all(ARCHIVOS.map((f) => c.match(f))), i = ARCHIVOS.indexOf('js/config.js');
    await c.addAll((hay[i] ? ARCHIVOS.filter((f, k) => !hay[k]) : ARCHIVOS).map((f) => new Request(f, { cache: 'no-cache' })));
  }));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k !== VERSION && k !== 'est-fotos' && k !== 'est-teselas').map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', (e) => { if (e.data === 'saltar') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Fotos públicas: primero la copia guardada (ahorra datos), máximo 300 fotos.
  if (/\/storage\/v1\/object\/public\/fotos\//.test(url.pathname)) {
    e.respondWith(caches.open('est-fotos').then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) {
        c.put(req, res.clone());
        c.keys().then((ks) => { if (ks.length > 300) ks.slice(0, ks.length - 300).forEach((k) => c.delete(k)); });
      }
      return res;
    }));
    return;
  }
  // G198 🗺️ Teselas, letras e íconos del mapa: primero la copia guardada (abre rápido y ahorra datos), máximo 1500.
  // Las teselas vectoriales vienen con su fecha en la ruta: lo guardado no queda viejo. El estilo/tilejson: red primero.
  if (/(^|\.)openfreemap\.org$|^tile\.openstreetmap\.org$/.test(url.hostname)) {
    const fija = /\.(pbf|png|jpg|webp)$/.test(url.pathname) || /\/fonts\//.test(url.pathname) || /sprite/.test(url.pathname);
    e.respondWith(caches.open('est-teselas').then(async (c) => {
      const hit = await c.match(req);
      if (hit && fija) return hit;
      try {
        const res = await fetch(req);
        if (res.ok) {
          c.put(req, res.clone());
          c.keys().then((ks) => { if (ks.length > 1500) ks.slice(0, ks.length - 1500).forEach((k) => c.delete(k)); });
        }
        return res;
      } catch (err) { if (hit) return hit; throw err; }
    }));
    return;
  }
  if (url.origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async (c) => {
    const hit = await c.match(req, { ignoreSearch: true }) || (/\/index\.html$/.test(url.pathname) && await c.match(url.pathname.replace(/index\.html$/, '')));
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok && (/\/vendor\/letras\//.test(url.pathname) || ARCHIVOS.some((f) => url.pathname.endsWith('/' + f.replace('./', ''))))) c.put(req, res.clone());
      return res;
    } catch (err) {
      return (req.mode === 'navigate' && await c.match('./')) || Response.error();  // solo las pantallas: una foto o un .js no se cambia por la página
    }
  }));
});

// Notificación push enviada por el servidor (llega aunque la app esté cerrada).
// G61 a 📲 Confirma al servidor que el aviso llegó (así deja de reenviarlo). Sin red: el servidor reintenta.
function cfxAck(e, d) {
  if (!d || !d.ack || !/^https:\/\//.test(d.ackUrl || '')) return;
  e.waitUntil(fetch(d.ackUrl, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: d.ackKey || '', Authorization: 'Bearer ' + (d.ackKey || '') }, body: JSON.stringify({ p_grupo: d.ack }) }).catch(() => {}));
}
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { title: e.data && e.data.text() }; }
  cfxAck(e, d);
  e.waitUntil(self.registration.showNotification(d.title || 'Estaciona', {
    body: d.body || '', icon: 'icons/icon-192.png', badge: 'icons/badge.png', tag: d.tag, data: { url: d.url || './' }, renotify: !!d.tag, vibrate: [200, 100, 200]
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const destino = new URL(e.notification.data && e.notification.data.url || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ls) => {
    for (const c of ls) { if ('focus' in c) { c.navigate(destino).catch(() => {}); return c.focus(); } }
    return self.clients.openWindow(destino);
  }));
});

// >>> CFX fallas del service worker (no editar aquí: nucleo/sw-errores.js con sincronizar.py)
// G214 parte 4 · 🛟 Fallas del service worker (avisos push, instalar la app en el teléfono, tocar una notificación). Antes nadie las veía: aquí no hay página ni CFX_ERRORES.
//   Se las pasa a una página abierta (errores.js decide: apagado no hace nada). Si no hay ninguna (llegó un push con la app cerrada), van directo a la base con la dirección que trae el push.
//   Sin internet no es falla. Envuelve waitUntil: mira la falla y la deja seguir igual. sincronizar.py lo copia al final del sw.js de cada app.
async function cfxFalla(err, donde, push) {
  try {
    const m = String((err && err.message) || err || '').slice(0, 300), lista = donde === 'install' ? (typeof ARCHIVOS !== 'undefined' ? ARCHIVOS : typeof FILES !== 'undefined' ? FILES : typeof BASE !== 'undefined' ? BASE : []) : [];
    if (!m || navigator.onLine === false || /aún se está publicando|AbortError/.test(m)) return;
    const f = { m, d: 'sw.js · ' + donde, lista: lista.map((x) => new URL(x, self.registration.scope).href) };
    const [c] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (c) { c.postMessage({ cfxFalla: f }); return; }
    if (!push || !/^https:\/\/.+\/cfx_push_recibido$/.test(push.ackUrl || '') || /Failed to fetch|NetworkError|Load failed/i.test(m)) return;
    await fetch(push.ackUrl.replace(/cfx_push_recibido$/, 'cfx_error_lote'), { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: push.ackKey || '', Authorization: 'Bearer ' + (push.ackKey || '') },
      body: JSON.stringify({ p_lote: [{ t: 'js', m, d: f.d, b: 'service worker', n: 1 }] }) });
  } catch (e) { /* anotar nunca rompe el service worker */ }
}
(() => {
  try {
    const w0 = ExtendableEvent.prototype.waitUntil;
    ExtendableEvent.prototype.waitUntil = function (p) {
      let push = null; try { push = this.type === 'push' && this.data ? this.data.json() : null; } catch (e) { /* no era JSON */ }
      w0.call(this, Promise.resolve(p).then(() => {}, (e) => cfxFalla(e, this.type, push)));
      return w0.call(this, p);
    };
    self.addEventListener('error', (e) => { cfxFalla(e.error || e.message, 'error'); });
    self.addEventListener('unhandledrejection', (e) => { cfxFalla(e.reason, 'promesa'); });
  } catch (e) { /* navegador antiguo: igual que antes */ }
})();
// <<< CFX fallas del service worker
