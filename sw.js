// Keeps the app working with poor signal. Newest files are used when online, saved copies when not.
const CACHE = 'stock-count-1', CDN = 'https://cdn.jsdelivr.net/npm/zxing-wasm@3.1.9/dist/';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'engine.js', 'scanner.js', 'files.js', 'items.json', 'history.json', 'manifest.webmanifest', 'icon-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(async c => {
  await c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })));
  await c.addAll([CDN + 'iife/reader/index.js', CDN + 'reader/zxing_reader.wasm'].map(u => new Request(u, { mode: 'cors' }))).catch(() => { });
  return self.skipWaiting();
})));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('stock-count-') && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET') return;
  const save = res => { if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(r, copy))); } return res; };
  if (u.origin === location.origin) e.respondWith((async () => {
    const old = await caches.match(r, { ignoreSearch: true }), net = fetch(r, { cache: 'no-cache' }).then(save);
    if (!old) return net;
    net.catch(() => { });
    return Promise.race([net.catch(() => old), new Promise(ok => setTimeout(() => ok(old), 3500))]);
  })());
  else if (/jsdelivr|fonts\.g/.test(u.host)) e.respondWith(caches.match(r).then(old => old || fetch(r).then(save)));
});
