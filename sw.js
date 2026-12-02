const SHELL = 'chiban-shell-v3', TILES = 'chiban-basemap-v1';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest', 'lib/maplibre-gl.js', 'lib/maplibre-gl.css', 'lib/pmtiles.js', 'fonts/bold/0-255.pbf', 'icons/icon-180.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('chiban-shell') && k !== SHELL).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || e.request.headers.has('range') || u.pathname.endsWith('.pmtiles')) return; // 地図データ本体はアプリ側で管理
  if (u.hostname === 'cyberjapandata.gsi.go.jp') { // 背景地図：見た範囲を端末に貯める
    e.respondWith(caches.open(TILES).then(async c => { const hit = await c.match(e.request); if (hit) return hit; try { const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; } catch { return new Response('', { status: 504 }); } }));
    return;
  }
  if (u.origin === location.origin) { // アプリ本体：ネット優先、だめなら保存分
    e.respondWith(fetch(e.request).then(r => { if (r.ok && !u.pathname.includes('/data/')) caches.open(SHELL).then(c => c.put(e.request, r.clone())); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
  }
});
