// Parrot : marche hors ligne. Réseau d'abord (3 s max), sinon la copie gardée.
const CACHE = 'parrot-1';
const IMG = ['accueil', 'ecoute', 'encouragement', 'endormi', 'palier', 'parle', 'reflexion', 'succes'];
const FICHIERS = ['./', 'index.html', 'style.css', 'app.js', 'contenu.json', 'manifest.webmanifest',
  'img/icone-192.png', 'img/icone-512.png', ...IMG.map(n => `img/${n}.webp`)];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const r = await Promise.race([
        fetch(e.request),
        new Promise((_, non) => setTimeout(() => non(new Error('lent')), 3000))
      ]);
      if (r.ok) c.put(e.request, r.clone());
      return r;
    } catch (err) {
      const m = await c.match(e.request, { ignoreSearch: true });
      return m || fetch(e.request);
    }
  })());
});
