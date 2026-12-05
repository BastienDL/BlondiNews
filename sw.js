const SW_VERSION = 'blondinews-v0.02';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== SW_VERSION).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Stratégie Network-First pour toujours charger la dernière version déployée
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request, { cache: 'no-cache' }).catch(() => caches.match(event.request))
  );
});

// Prêt pour les futures notifications push matinales (8h)
self.addEventListener('push', (event) => {
  const data = event.data ? event.data.json() : { title: 'BlondiNews', body: 'Votre brief matinal est prêt.' };
  event.waitUntil(
    self.registration.showNotification(data.title || 'BlondiNews', {
      body: data.body,
      icon: 'icons/icon-192.png'
    })
  );
});
