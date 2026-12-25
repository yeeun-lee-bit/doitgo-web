// Network first for public static assets only. Never cache user documents.
const CACHE = 'doitgo-web-v2'
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key !== CACHE && (key.startsWith('paperly-web-') || key.startsWith('doitgo-web-'))) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', event => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.search || request.headers.has('range')) return
  if (!url.pathname.startsWith('/_next/static/')) return
  event.respondWith((async () => {
    const cache = await caches.open(CACHE)
    try {
      const response = await fetch(request)
      if (response.ok && response.status === 200 && !/no-store|private/i.test(response.headers.get('cache-control') || '')) {
        try { await cache.put(request, response.clone()) } catch {}
      }
      return response
    } catch {
      return (await cache.match(request)) || Response.error()
    }
  })())
})
