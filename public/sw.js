const scope = self.registration.scope
const cachePrefix = `stembridge:${scope}:`
const cacheName = `${cachePrefix}v10`
const shellUrl = new URL('./', scope).href
const lensUrl = new URL('lens.html', scope).href

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const entries = await Promise.all([shellUrl, lensUrl].map(async url => {
      const response = await fetch(url, { cache: 'reload' })
      if (!response.ok) throw new Error(`Unable to cache ${url}`)
      const html = await response.clone().text()
      const assets = [...html.matchAll(/(?:src|href)="([^"]*\/assets\/[^"]+)"/g)]
        .map(([, path]) => new URL(path, url).href)
      return { url, response, assets }
    }))
    const cache = await caches.open(cacheName)
    const assets = entries.flatMap(entry => entry.assets)
    await cache.addAll([...new Set(assets)])
    await Promise.all(entries.map(({ url, response }) => cache.put(url, response)))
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
        const entry = new URL(request.url).pathname === new URL(lensUrl).pathname ? lensUrl : shellUrl
        const shell = await cache.match(entry)
        return shell ?? Response.error()
      }
    }
    // Entries in this cache are static files. A host's Vary headers must not
    // prevent module requests from reusing the precached bytes.
    const cached = await cache.match(request, { ignoreVary: true })
    return cached ?? fetch(request)
  })())
})
