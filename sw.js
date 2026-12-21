/* 꼬마 킥보드 탐험대 — 오프라인 Service Worker (GitHub Pages PWA용)
   APP_VERSION 을 바꾸면 새 캐시가 설치되고, 앱 안 [업데이트] 버튼이
   새 버전이 준비됐을 때 SKIP_WAITING → 새로고침을 실행합니다. */
const APP_VERSION = '2026-12-21-v2-guide-controls';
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

const SCOPE_URL = new URL('./', self.location.href).href;
function cacheUrl(path) { return new URL(path, SCOPE_URL).href; }
const PRECACHE_URLS = PRECACHE.map(cacheUrl);

/* 캐시에 저장할 때는 URL 문자열을 키로 씁니다(질의문자열 없는 원래 경로). */
async function fetchAndCache(cache, url) {
  const res = await fetch(new Request(url, { cache: 'reload' }));
  if (!res || !res.ok) throw new Error('precache failed: ' + url + ' (' + (res && res.status) + ')');
  await cache.put(url, res.clone());
  return res;
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      /* 전체 파일을 한 번에 받습니다. 대용량이라도 reload로 서버 최신본을 받습니다. */
      await cache.addAll(PRECACHE_URLS.map((u) => new Request(u, { cache: 'reload' })));
    } catch (e) {
      /* 하나라도 실패하면 addAll은 전체를 실패 처리하므로, 빠진 파일만 개별 요청으로 다시 받아 봅니다. */
      for (let i = 0; i < PRECACHE_URLS.length; i++) {
        const u = PRECACHE_URLS[i];
        if (await cache.match(u)) continue;
        await fetchAndCache(cache, u);
      }
    }
    /* start_url './' 루트 내비게이션도 ./index.html과 같은 캐시를 쓰도록 별칭을 저장합니다. */
    try {
      const index = await cache.match(cacheUrl('./index.html'));
      if (index) await cache.put(cacheUrl('./'), index.clone());
    } catch (e) {}
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => {
      if (k.startsWith('scooter-explorer-') && k !== CACHE_NAME) return caches.delete(k);
      return Promise.resolve();
    }));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;

  /* sw.js 자체(업데이트 확인 요청)는 SW를 거치지 않고 네트워크로 보냅니다. */
  if (/\/sw\.js$/.test(url.pathname)) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    if (req.mode === 'navigate') {
      /* 루트('./')·index.html 어느 쪽으로 들어와도 캐시된 index를 돌려줍니다. */
      const index = (await cache.match(cacheUrl('./'), { ignoreSearch: true }))
        || (await cache.match(cacheUrl('./index.html'), { ignoreSearch: true }))
        || (await cache.match(req, { ignoreSearch: true }));
      if (index) return index;
      try { return await fetch(req); } catch (e) { return new Response('오프라인 상태예요.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }); }
    }
    const cached = await cache.match(req, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const res = await fetch(req);
      if (res && res.ok && res.type === 'basic') {
        try { await cache.put(req, res.clone()); } catch (e) {}
      }
      return res;
    } catch (e) {
      return new Response('', { status: 504, statusText: 'Offline' });
    }
  })());
});
