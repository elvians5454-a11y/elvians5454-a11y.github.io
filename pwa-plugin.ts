import { createHash } from 'node:crypto'
import type { Connect, Plugin } from 'vite'

const PUBLIC_ASSETS = [
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/pwa-192.png',
  '/pwa-512.png',
  '/pwa-maskable-512.png',
  '/apple-touch-icon.png',
]

function serviceWorker(cacheName: string, assets: string[]): string {
  return `const CACHE = ${JSON.stringify(cacheName)}
const ASSETS = ${JSON.stringify(assets)}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)))
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))),
    ).then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('/index.html')))
    return
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached
      return fetch(request).then((response) => {
        if (response && response.ok && response.type === 'basic') {
          const copy = response.clone()
          caches.open(CACHE).then((cache) => cache.put(request, copy))
        }
        return response
      })
    }),
  )
})
`
}

function manifestHeader(middlewares: Connect.Server) {
  middlewares.use((req, res, next) => {
    const path = req.url?.split('?')[0]
    if (path === '/manifest.webmanifest') {
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8')
    }
    next()
  })
}

export function nimboPwa(): Plugin {
  return {
    name: 'nimbo-pwa',
    configureServer(server) {
      manifestHeader(server.middlewares)
    },
    configurePreviewServer(server) {
      manifestHeader(server.middlewares)
    },
    generateBundle(_options, bundle) {
      const assets = [...PUBLIC_ASSETS]
      for (const fileName of Object.keys(bundle)) {
        if (/\.(?:js|css|woff2?|svg|png|webmanifest)$/.test(fileName)) {
          assets.push(`/${fileName}`)
        }
      }
      const unique = [...new Set(assets)]
      const hash = createHash('sha256').update(unique.join('|')).digest('hex').slice(0, 10)
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: serviceWorker(`nimbo-${hash}`, unique),
      })
    },
  }
}
