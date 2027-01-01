/* 스쿠버홀릭 다이빙 로그북 — 서비스 워커 (v2.13)
   - 앱 셸(index.html)과 같은 출처 HTML/JS는 네트워크 우선(network-first):
     온라인이면 HTTP 캐시를 건너뛰고(no-cache) 항상 최신판을 받아 캐시를 갱신한 뒤 반환한다.
     오프라인이거나 네트워크가 실패하면 사전 캐시된 index.html로 폴백한다.
   - 아이콘·manifest 등 정적 자산은 캐시 우선, 없으면 네트워크에서 받아 캐시에 저장한다.
   - activate에서는 같은 도메인(myounguk.github.io)의 다른 앱(flight-tracker-*, dhctop-* 등) 캐시를
     절대 건드리지 않고, 'logbook-' 접두사 캐시 중 지금 버전이 아닌 것만 지운다.
   - skipWaiting + clients.claim 으로 새 버전이 즉시 적용된다. */
const CACHE = 'logbook-v2.13';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon.png'
];

// HTTP 캐시(GitHub Pages)를 건너뛰고 실제 배포된 파일을 사전 캐시한다.
const REQUESTS = ASSETS.map((url) => new Request(url, { cache: 'reload' }));

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(REQUESTS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      // 같은 도메인의 다른 앱 캐시는 지우지 않고 logbook- 접두사 구버전 캐시만 정리한다.
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith('logbook-') && key !== CACHE)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

// 온라인에서는 no-cache로 최신 응답을 받아 캐시에 갱신 저장하고, 실패 시 캐시로 폴백한다.
function networkFirst(req, cacheKey, fallback) {
  return fetch(req, { cache: 'no-cache' })
    .then((res) => {
      if (res && res.ok) {
        const copy = res.clone();
        caches.open(CACHE)
          .then((cache) => cache.put(cacheKey || req, copy))
          .catch(() => {});
      }
      return res;
    })
    .catch(() => fallback());
}

function cachedIndex() {
  return caches.match('./index.html', { ignoreSearch: true })
    .then((hit) => hit || caches.match('./', { ignoreSearch: true }));
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // 페이지 이동(navigate)은 네트워크 우선 → 최신 index.html 반영, 오프라인은 캐시 폴백
  if (req.mode === 'navigate') {
    event.respondWith(
      networkFirst(req, './index.html', () => cachedIndex().then((hit) => hit || Response.error()))
    );
    return;
  }

  // 같은 출처 HTML/JS도 네트워크 우선 (새 index.html과 옛 파일이 섞이지 않게)
  if (url.pathname.endsWith('.html') || url.pathname.endsWith('.js')) {
    event.respondWith(
      networkFirst(req, null, () => caches.match(req, { ignoreSearch: true }).then((hit) => hit || cachedIndex()))
    );
    return;
  }

  // 그 외 정적 자산(아이콘·manifest 등)은 캐시 우선, 없으면 네트워크(no-cache) → 캐시 저장
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req, { cache: 'no-cache' }).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => cachedIndex());
    })
  );
});
