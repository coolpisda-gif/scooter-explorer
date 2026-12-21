/* 꼬마 킥보드 탐험대 — 오프라인 Service Worker (GitHub Pages PWA용)
   APP_VERSION 을 바꾸면 새 캐시가 설치됩니다. */
const APP_VERSION = '2026-12-21-v1';
const CACHE_NAME = 'scooter-explorer-' + APP_VERSION;

const PRECACHE = [
  './index.html',
  './style.css',
  './assets-bg.js',
  './assets-char.js',
  './assets-obj.js',
  './audio/clips.js',
  './audio/bank-01.js',
  './audio/bank-02.js',
  './audio/bgm.js',
  './stages.js',
  './app.js',
  './pwa.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './fonts/Jua-Regular.subset.woff'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('scooter-explorer-') && k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => {
        if (req.mode === 'navigate') return caches.match('./index.html');
        return Response.error();
      });
    })
  );
});
