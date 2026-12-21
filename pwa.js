'use strict';
/* 꼬마 킥보드 탐험대 — PWA: GitHub Pages(https)에서 Service Worker 등록 + manifest 링크 연결
   · Pickle 미니앱/오프라인 file:// 에서는 아무 것도 하지 않습니다(안전). */
(function () {
  try {
    var isHttp = location.protocol === 'https:' || location.protocol === 'http:';
    var isGh = /\.github\.io$/i.test(location.hostname);
    if (isGh) {
      if (!document.querySelector('link[rel="manifest"]')) {
        var link = document.createElement('link');
        link.rel = 'manifest';
        link.href = 'manifest.webmanifest';
        document.head.appendChild(link);
      }
    }
    if (isHttp && 'serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('sw.js', { scope: './' }).catch(function () { /* 등록 실패해도 게임은 정상 동작 */ });
      });
    }
  } catch (e) { /* 무시 */ }
})();
