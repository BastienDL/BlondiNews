self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// Requis par Chrome Android pour proposer l'installation PWA
self.addEventListener('fetch', (event) => {
  event.respondWith(fetch(event.request));
});

// Prêt pour l'étape suivante : réception des notifications de 8h
self.addEventListener('push', (event) => {
  const data = event.data ? event.data.json() : { title: 'Mon Brief', body: 'Nouvelle mise à jour' };
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: 'icons/icon-192.png'
    })
  );
});
