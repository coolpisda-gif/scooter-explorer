'use strict';

/* ============================================================
   PWA — 오프라인 캐시 등록 + 상단 [업데이트] 버튼
   · GitHub Pages/로컬 http(s): Service Worker 등록 (HTTP 캐시 우회)
   · file:// 또는 SW 미지원: 안전하게 안내 토스트만 표시
   · 업데이트: 11MB 프리캐시가 내려받는 동안 최대 45초까지 기다리고,
     그래도 새 워커가 없으면 서버 sw.js를 직접 확인해 강제 갱신합니다.
   ============================================================ */
(function () {
  /* sw.js 의 APP_VERSION, index.html 의 <meta name="app-version"> 과 같은 값 */
  const PAGE_VERSION = '2026-12-21-v2-guide-controls';
  window.__APP_VERSION = window.__APP_VERSION || PAGE_VERSION;

  /* GitHub Pages(*.github.io) 에서만 manifest 링크를 붙입니다.
     Pickle 미니앱 폴더에는 webmanifest 형식이 업로드되지 않으므로,
     미니앱 안에서는 불필요한 manifest 요청이 생기지 않게 합니다. */
  try {
    if (window.location.protocol === 'https:' && /\.github\.io$/i.test(window.location.hostname)) {
      const link = document.createElement('link');
      link.rel = 'manifest';
      link.href = 'manifest.webmanifest';
      document.head.appendChild(link);
    }
  } catch (e) {}

  const INSTALL_WAIT_MS = 45000;      /* 프리캐시 다운로드 대기 한도 */
  const UPDATE_CHECK_WAIT_MS = 8000;  /* reg.update() 확인 대기 한도 */

  let swReg = null;
  let toastTimer = 0;
  let pendingReload = false;
  let reloaded = false;

  function delay(ms) {
    return new Promise((res) => setTimeout(res, ms));
  }

  function runningVersion() {
    try {
      const meta = document.querySelector('meta[name="app-version"]');
      if (meta && meta.content) return meta.content.trim();
    } catch (e) {}
    return window.__APP_VERSION || PAGE_VERSION;
  }

  function shortVersion(v) {
    const m = /(?:^|[-_.])v(\d+)(?:$|[-_.])/i.exec(String(v || ''));
    return m ? 'v' + m[1] : '';
  }

  /* 상단 [업데이트] 버튼 옆 버전 배지(v2)와 버튼 설명을 현재 버전으로 맞춥니다. */
  function paintVersion() {
    try {
      const ver = runningVersion();
      const short = shortVersion(ver) || ver;
      const chip = document.getElementById('appVersion');
      if (chip) chip.textContent = short;
      const btn = document.getElementById('updateBtn');
      if (btn) {
        const label = '앱 업데이트 확인 (현재 ' + short + ')';
        btn.setAttribute('aria-label', label);
        btn.title = label;
      }
    } catch (e) {}
  }

  function toast(message, ms, sticky) {
    const el = document.getElementById('pwaToast');
    if (!el) return;
    el.textContent = message;
    el.hidden = false;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = 0;
    if (!sticky) {
      toastTimer = setTimeout(() => {
        el.classList.remove('show');
        setTimeout(() => { if (!el.classList.contains('show')) el.hidden = true; }, 220);
      }, ms || 2400);
    }
  }

  function isHttp() {
    return window.location.protocol === 'http:' || window.location.protocol === 'https:';
  }

  function reloadOnce() {
    if (reloaded) return;
    reloaded = true;
    try { window.location.reload(); } catch (e) {}
  }

  function activateWaiting(reg, worker) {
    const w = worker || (reg && reg.waiting) || (reg && reg.installing);
    if (!w) return false;
    toast('새 버전으로 업데이트하고 있어요...', 0, true);
    pendingReload = true;
    try {
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (pendingReload) { pendingReload = false; reloadOnce(); }
      }, { once: true });
    } catch (e) {}
    try { w.postMessage({ type: 'SKIP_WAITING' }); } catch (e) {}
    /* controllerchange가 오지 않는 환경(첫 설치 등)에서도 새 버전으로 다시 불러옵니다. */
    setTimeout(reloadOnce, 4000);
    return true;
  }

  /* 설치 중인 워커가 installed / activated / redundant 가 될 때까지 기다립니다. */
  function waitWorkerReady(worker, reg, timeoutMs) {
    return new Promise((resolve) => {
      let done = false;
      let poll = 0;
      let deadline = 0;
      const finish = (state) => {
        if (done) return;
        done = true;
        clearInterval(poll);
        clearTimeout(deadline);
        try { worker.removeEventListener('statechange', onState); } catch (e) {}
        resolve(state);
      };
      const onState = () => {
        const st = worker && worker.state;
        if (st === 'installed' || st === 'activated' || st === 'redundant') finish(st);
      };
      try { worker.addEventListener('statechange', onState); } catch (e) {}
      poll = setInterval(() => {
        if (!worker) { finish((reg && reg.waiting) ? 'installed' : 'redundant'); return; }
        const st = worker.state;
        if (st === 'installed' || st === 'activated' || st === 'redundant') finish(st);
        else if (reg && reg.waiting === worker) finish('installed');
      }, 200);
      deadline = setTimeout(() => {
        if (reg && reg.waiting) finish('installed');
        else finish('timeout');
      }, timeoutMs);
      onState();
    });
  }

  async function fetchRemoteVersion() {
    try {
      const res = await fetch('./sw.js?t=' + Date.now(), { cache: 'no-store' });
      if (!res || !res.ok) return null;
      const text = await res.text();
      const m = /APP_VERSION\s*=\s*['"]([^'"]+)['"]/.exec(text);
      return m ? m[1] : null;
    } catch (e) {
      return null;
    }
  }

  async function hasCurrentCache(version) {
    try {
      const keys = await caches.keys();
      return keys.indexOf('scooter-explorer-' + version) !== -1;
    } catch (e) {
      return true;
    }
  }

  /* 폴백: 기존 캐시 삭제 + SW 등록 해제 후 새로고침 → 서버에서 최신 파일을 받습니다. */
  async function forceRefresh(reg) {
    toast('새 버전을 적용하고 있어요...', 0, true);
    try {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.indexOf('scooter-explorer-') === 0).map((k) => caches.delete(k)));
    } catch (e) {}
    try { if (reg && typeof reg.unregister === 'function') await reg.unregister(); } catch (e) {}
    swReg = null;
    pendingReload = false;
    reloadOnce();
  }

  async function onUpdateClick() {
    try { if (window.ScooterGame && ScooterGame.sound && ScooterGame.sound.sfx) ScooterGame.sound.sfx('click'); } catch (e) {}

    if (!isHttp()) {
      toast('지금은 오프라인 파일로 열려 있어요. 항상 이 파일 그대로 최신이에요!', 3000);
      return;
    }
    if (!('serviceWorker' in navigator)) {
      toast('이 환경에서는 업데이트 확인을 지원하지 않아요. 최신 버전으로 열려 있어요!', 3000);
      return;
    }
    try {
      let reg = swReg;
      if (!reg) {
        try { reg = await navigator.serviceWorker.getRegistration('./'); } catch (e) {}
      }
      if (!reg) {
        toast('업데이트를 준비하고 있어요. 잠시 뒤 다시 눌러 주세요!', 2800);
        try { await registerServiceWorker(); } catch (e) {}
        return;
      }
      swReg = reg;
      if (reg.waiting) { activateWaiting(reg); return; }

      toast('새 버전이 있는지 확인하고 있어요...', 0, true);
      try {
        const p = reg.update();
        if (p && typeof p.then === 'function') await Promise.race([p, delay(UPDATE_CHECK_WAIT_MS)]);
      } catch (e) {}

      if (reg.waiting) { activateWaiting(reg); return; }

      let installing = reg.installing;
      if (!installing) {
        /* updatefound/statechange 반영을 잠깐 기다립니다. */
        for (let i = 0; i < 8 && !reg.waiting && !reg.installing; i++) await delay(100);
        if (reg.waiting) { activateWaiting(reg); return; }
        installing = reg.installing;
      }

      if (installing) {
        toast('새 버전을 내려받고 있어요...', 0, true);
        const state = await waitWorkerReady(installing, reg, INSTALL_WAIT_MS);
        if (state === 'installed') {
          if (reg.waiting || installing.state === 'installed') {
            activateWaiting(reg, reg.waiting || installing);
            return;
          }
        }
        if (state === 'activated') {
          pendingReload = true;
          toast('새 버전으로 업데이트하고 있어요...', 0, true);
          reloadOnce();
          return;
        }
        if (reg.waiting) { activateWaiting(reg); return; }
        if (state === 'timeout') {
          toast('새 버전을 내려받는 중이에요. 인터넷이 느리면 잠시 뒤 다시 눌러 주세요!', 3200);
          return;
        }
        /* redundant: 설치 실패 → 아래 서버 버전 직접 확인으로 넘어갑니다. */
      }

      /* waiting/installing이 없거나 설치에 실패한 경우: 서버 sw.js의 APP_VERSION을 직접 확인 */
      const remote = await fetchRemoteVersion();
      if (remote && remote !== runningVersion()) {
        await forceRefresh(reg);
        return;
      }
      if (!remote) {
        toast('인터넷에 연결되면 업데이트를 확인할 수 있어요!', 3000);
        return;
      }
      if (!(await hasCurrentCache(remote))) {
        await forceRefresh(reg);
        return;
      }
      toast('이미 최신 버전이에요!', 2400);
    } catch (e) {
      toast('인터넷에 연결되면 업데이트를 확인할 수 있어요!', 3000);
    }
  }

  async function registerServiceWorker() {
    if (!isHttp() || !('serviceWorker' in navigator)) return null;
    try {
      const reg = await navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' });
      swReg = reg;
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (nw) nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) {
            // 새 버전이 준비됨 — 자동 새로고침하지 않고 업데이트 버튼으로 선택하게 둡니다.
          }
        });
      });
      return reg;
    } catch (e) {
      return null;
    }
  }

  function initPwa() {
    paintVersion();
    const btn = document.getElementById('updateBtn');
    if (btn) {
      if (typeof onFastTap === 'function') onFastTap(btn, onUpdateClick);
      else btn.addEventListener('click', onUpdateClick);
    }
    registerServiceWorker();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initPwa);
  else initPwa();

  // 테스트/디버깅에서 확인할 수 있는 최소 핸들
  window.__pwa = {
    get reg() { return swReg; },
    version: runningVersion,
    shortVersion: shortVersion,
    checkUpdate: onUpdateClick,
    forceRefresh: forceRefresh,
    toast: toast
  };
})();
