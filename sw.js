// Opens from the cache right away, then fetches the newest version for next time.
const CACHE = 'uw-dining'

async function refresh() {
  const page = await fetch('./', { cache: 'no-cache' })
  if (!page.ok) return page
  const html = await page.clone().text()
  const files = [...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map((m) => new URL(m[1], registration.scope).href)
  const cache = await caches.open(CACHE)
  const old = (await cache.keys()).map((r) => r.url)
  // Files first, page last: a dropped connection must never leave a page without its script.
  await cache.addAll(files.filter((f) => !old.includes(f)))
  await cache.put('./', page.clone())
  await Promise.all(old.filter((u) => u !== registration.scope && !files.includes(u)).map((u) => cache.delete(u)))
  return page
}

// Hosts often send Vary: Origin, which would make the page's own script miss the cache when offline.
const cached = (request) => caches.match(request, { ignoreVary: true })

self.addEventListener('install', (e) => e.waitUntil(refresh().then(() => self.skipWaiting())))
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(registration.scope)) return
  if (e.request.mode === 'navigate') {
    const fresh = refresh()
    e.waitUntil(fresh.catch(() => {}))
    e.respondWith(cached(registration.scope).then((hit) => hit ?? fresh))
  } else {
    e.respondWith(cached(e.request).then((hit) => hit ?? fetch(e.request)))
  }
})
