const SW_VERSION = 'blondinews-v1.5.0';
const MEDIA_CACHE_NAME = 'blondinews-media-v150';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      const stale = keys.filter((k) => k !== SW_VERSION && k !== MEDIA_CACHE_NAME);
      return Promise.all(stale.map((k) => caches.delete(k)));
    }).then(() => self.clients.claim())
  );
});

async function getValidCachedDailyPhotoResponse() {
  try {
    const cache = await caches.open(MEDIA_CACHE_NAME);
    const cached = await cache.match('./daily-postcard.jpg');
    if (!cached) return null;
    const expiresAt = Number(cached.headers.get('X-Expires-At') || '0');
    if (expiresAt > 0 && Date.now() >= expiresAt) {
      await cache.delete('./daily-postcard.jpg');
      return null;
    }
    return cached;
  } catch {
    return null;
  }
}

// Stratégie Network-First + diffusion de la photo du jour (./daily-postcard.jpg) depuis le cache privé
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  if (url.pathname.endsWith('/daily-postcard.jpg')) {
    event.respondWith(
      getValidCachedDailyPhotoResponse().then((res) => res || new Response('', { status: 404 }))
    );
    return;
  }

  if (
    event.request.url.includes('googleapis.com') ||
    event.request.url.includes('accounts.google.com') ||
    event.request.url.includes('api.github.com')
  ) {
    return;
  }
  event.respondWith(
    fetch(event.request, { cache: 'no-cache' }).catch(() => caches.match(event.request))
  );
});

// Réception des notifications push matinales (intègre la photo du jour si active < 24h)
self.addEventListener('push', (event) => {
  let payload = {
    title: 'BlondiNews • Brief matinal',
    body: 'Votre résumé du jour est prêt.'
  };
  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      payload.body = event.data.text();
    }
  }

  event.waitUntil((async () => {
    const notifOptions = {
      body: payload.body,
      icon: 'icons/icon-192.png',
      badge: 'icons/icon-192.png',
      tag: 'blondinews-morning',
      renotify: true,
      vibrate: [120, 60, 120],
      data: { url: './' }
    };

    if (payload.image) {
      notifOptions.image = payload.image;
    } else {
      const cachedPhoto = await getValidCachedDailyPhotoResponse();
      if (cachedPhoto) {
        notifOptions.image = `./daily-postcard.jpg?t=${Date.now()}`;
      }
    }

    await self.registration.showNotification(payload.title, notifOptions);
  })());
});

// Clic sur la notification : ouvre ou ramène BlondiNews au premier plan
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || './';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow(targetUrl);
    })
  );
});
