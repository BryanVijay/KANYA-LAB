const scope = self.registration.scope
const cachePrefix = `stembridge:${scope}:`
const cacheName = `${cachePrefix}v3`
const shellUrl = new URL('./', scope).href

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const response = await fetch(shellUrl, { cache: 'reload' })
    if (!response.ok) throw new Error('Unable to load the STEMBridge application shell')
    const html = await response.clone().text()
    const assets = [...html.matchAll(/(?:src|href)="([^"]*\/assets\/[^"]+)"/g)]
      .map(([, path]) => new URL(path, scope).href)
    const cache = await caches.open(cacheName)
    await cache.addAll([...new Set(assets), new URL('asha-lab.jpg', scope).href])
    await cache.put(shellUrl, response)
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter(key => key.startsWith(cachePrefix) && key !== cacheName).map(key => caches.delete(key)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET' || !request.url.startsWith(scope) || request.url.includes('/__stembridge/voice/')) return
  event.respondWith((async () => {
    const cache = await caches.open(cacheName)
    if (request.mode === 'navigate') {
      try { return await fetch(request) }
      catch {
        const shell = await cache.match(shellUrl)
        return shell ?? Response.error()
      }
    }
    return await cache.match(request) ?? await fetch(request)
  })())
})
