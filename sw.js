// 让游戏断网也能打开，并且自动更新。
// 每次发布都要改 V：浏览器发现 sw.js 变了，就把整套新文件下载齐，再一次性换上，不会新旧混用
const V = 'fgm-11', CORE = ['./', 'index.html', 'data.js', 'core.js', 'art.js', 'mall2.js', 'mall3.js', 'mall4.js', 'decor.js', 'art3d.js', 'sound.js', 'ui.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' }))))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('fgm-') && x !== V && x !== 'fgm-font').map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url), mine = u.origin === location.origin, font = /fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (!mine && !font) return;
  e.respondWith(caches.open(mine ? V : 'fgm-font').then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: mine }); if (hit) return hit;
    const r = await fetch(e.request); if (font && (r.ok || r.type === 'opaque')) c.put(e.request, r.clone());
    return r;
  }));
});
