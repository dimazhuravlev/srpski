// Озвучка из кэша, остальное сначала из сети: новые уроки видны сразу, без сети работает последняя версия.
const C = 'srpski-1';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(['./', 'style.css', 'engine.js', 'boot.js', 'app.js', 'lessons.bin', 'icon.png'].map(u => new Request(u, { cache: 'no-cache' }))))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  const key = u.origin + u.pathname;
  const net = () => fetch(u.pathname, { cache: 'no-cache' }).then(async x => { if (x.ok) (await caches.open(C)).put(key, x.clone()); return x; });
  e.respondWith(caches.open(C).then(async c => { const hit = await c.match(key); return /\/a\/[0-9a-f]+\.bin$/.test(u.pathname) ? hit || net() : net().catch(() => hit || Response.error()); }));
});
