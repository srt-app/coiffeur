// Guarda apenas o app (mesma origem). Dados do Supabase nunca são armazenados.
const CACHE = 'atelier-v4'
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.add('/')).then(() => self.skipWaiting())))
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())))
self.addEventListener('fetch', e => {
  const { request } = e
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
  const key = request.mode === 'navigate' ? '/' : request
  e.respondWith(fetch(request).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(key, copy)) }
    return res
  }).catch(() => caches.match(key)))
})
