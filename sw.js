/* 历史长卷 Service Worker
 * 策略：应用外壳（HTML/控制器 JS/CSS）网络优先、离线回退缓存；大数据脚本/图片/字体缓存优先。
 * 更新 CACHE 版本号即可触发旧缓存清理、客户端下次打开即换新。 */
const CACHE = 'atlas-v3';
const PRECACHE = [
  './',
  './index.html',
  './scroll.css',
  './view-switch.css',
  './scroll-app.js',
  './emperor-data.js',
  './atlas.css',
  './atlas-timeline-ui.css',
  './atlas-app.js',
  './atlas-ui.js',
  './atlas-bridge.js',
  './jiangshan-atlas.html',
  './atlas-dynasty.js',
  './atlas-lore.js',
  './atlas-terrain.webp',
  './js/atlas_snapshots.js',
  './manifest.json',
  './apple-touch-icon.png',
  './icon-512.png',
  './favicon-32.png'
];
const STATIC_DATA_RE = /\/(atlas-dynasty|atlas-lore|emperor-data|atlas_snapshots)\.js$/;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.allSettled(PRECACHE.map((u) => c.add(u))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  const isSameOrigin = url.origin === location.origin;
  const isAppShell = isSameOrigin && !STATIC_DATA_RE.test(url.pathname) && (
    req.mode === 'navigate' ||
    /\.(html|js|css)$/.test(url.pathname) ||
    url.pathname.endsWith('/')
  );

  if (isAppShell) {
    e.respondWith(
      fetch(req).then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE).then((c) => c.put(req, clone));
        }
        return res;
      }).catch(() =>
        caches.match(req, { ignoreSearch: true }).then((hit) =>
          hit || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())
        )
      )
    );
    return;
  }

  e.respondWith(
    caches.match(req, { ignoreSearch: !isSameOrigin }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && (res.status === 200 || res.type === 'opaque')) {
          const clone = res.clone();
          caches.open(CACHE).then((c) => c.put(req, clone));
        }
        return res;
      }).catch(() => {
        if (req.mode === 'navigate') return caches.match('./index.html');
        return Response.error();
      });
    })
  );
});
