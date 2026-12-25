// Network first; cached copies are used only when offline. Documents are never cached here.
const CACHE = 'doitgo-web-v2'

// 이전 이름과 이전 버전의 화면 캐시만 지웁니다. 문서(IndexedDB)는 건드리지 않습니다.
self.addEventListener('activate', (event) =>
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => /^(paperly|doitgo)-web-/.test(key) && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  ),
)

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone()
          event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)))
        }
        return response
      })
      .catch(async () => (await caches.match(request)) ?? Response.error()),
  )
})
