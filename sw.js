/* FUT 5V5 : service worker (installation, ouverture hors connexion, mises à jour) */
const VERSION = 'fut5v5-2026-12-14-72.01-blessures-highlights';
const SHELL = ['./', './index.html', './teaser.html', './highlights.html', './config.js', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png', './icons/favicon-32.png', './icons/badge-96.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== 'fut5v5-polices' && k !== 'fut5v5-photos').map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  /* polices Google : gardées après le premier chargement */
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open('fut5v5-polices').then(c => c.match(req).then(hit => hit ||
      fetch(req).then(r => { c.put(req, r.clone()); return r; }))));
    return;
  }
  if (url.origin !== location.origin) return; /* le script Google n'est jamais mis en cache */
  /* page et réglages : réseau d'abord (pour recevoir les mises à jour), sinon la copie gardée */
  if (req.mode === 'navigate' || url.pathname.endsWith('/index.html') || url.pathname.endsWith('/config.js')) {
    /* no-store : on contourne le cache du navigateur pour voir tout de suite une mise à jour */
    e.respondWith(fetch(req.url, { cache: 'no-store', credentials: 'same-origin' }).then(r => { const copy = r.clone(); caches.open(VERSION).then(c => c.put(req, copy)); return r; })
      .catch(() => caches.match(req).then(hit => hit || caches.match('./index.html'))));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req)));
});

/* ---------- notifications : affichage et ouverture au bon écran ---------- */
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { data: { title: 'FUT 5V5', body: e.data ? e.data.text() : '' } }; }
  const m = d.data || d.notification || d;
  const title = m.title || 'FUT 5V5';
  /* thème de saison (envoyé par le serveur) : icône et rythme de vibration du thème (Android) */
  const S = { halloween: [90, 60, 90, 60, 90, 60, 320], noel: [60, 40, 60, 40, 60, 40, 60, 160, 220], nouvelan: [120, 60, 120, 60, 420], poisson: [40, 40, 40, 40, 40] };
  const se = S[m.season] ? m.season : '';
  e.waitUntil(self.registration.showNotification(title, {
    body: m.body || '', icon: se ? 'icons/saison-' + se + '.png' : 'icons/icon-192.png', badge: 'icons/badge-96.png',
    vibrate: se ? S[se] : undefined,
    tag: m.tag || undefined, renotify: !!m.tag, data: { url: m.tag === 'live' ? '#direct' : (m.url || '#') }
  }).then(() => self.clients.matchAll({ type: 'window', includeUncontrolled: true }))
    .then(list => { list.forEach(c => { try { c.postMessage({ type: 'fut5v5-push', tag: m.tag || '' }); } catch (err) {} }); }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const hash = (e.notification.data && e.notification.data.url) || '#';
  const target = new URL('./' + (hash.startsWith('#') ? hash : '#' + hash), self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    /* v65 : l'appli est déjà ouverte → on la ramène devant et on lui dit où aller (sans la recharger : plus rapide) */
    for (const c of list) { if (c.url.startsWith(self.registration.scope)) { try { c.postMessage({ type: 'fut5v5-open', hash: hash.startsWith('#') ? hash : '#' + hash }); } catch (err) { c.navigate(target).catch(() => {}); } return c.focus(); } }
    return self.clients.openWindow(target);
  }));
});
