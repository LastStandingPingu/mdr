// Hors connexion : tout est mis en cache a l'installation, puis servi depuis le telephone.
// A CHAQUE publication, changer VERSION : c'est ce qui declenche la mise a jour chez l'utilisateur.
const VERSION = 'mdr-20261230-7';
const FILES = ['./', 'app.js', 'link.js', 'packs.js', 'quiz.js', 'quiz.json', 'fiches.js', 'fiches.json', 'style.css', 'data-fr.json', 'data-en.json', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable.png'];

self.addEventListener('install', e => e.waitUntil(
  caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('mdr-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('message', e => { if (e.data === 'update') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(VERSION).then(async c =>
    (await c.match(e.request.mode === 'navigate' && new URL(e.request.url).pathname === new URL(self.registration.scope).pathname ? './' : e.request, { ignoreSearch: true })) || fetch(e.request)
  ));
});
