/* eslint-disable no-undef */
import { clientsClaim } from 'workbox-core';
import { precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL } from 'workbox-precaching';
import { registerRoute, NavigationRoute } from 'workbox-routing';

clientsClaim();

// Precaching automático do Vite PWA
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// Suporte para navegação SPA offline (evita tela de erro de rede ao recarregar rotas internas offline)
const navigationHandler = createHandlerBoundToURL('/index.html');
const navigationRoute = new NavigationRoute(navigationHandler, {
  denylist: [/^\/api\//]
});
registerRoute(navigationRoute);

// Interceptação nativa ultra-robusta de notificações push (FCM)
self.addEventListener('push', (event) => {
  console.log('[SW] Push received!', event);
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
      console.log('[SW] Payload JSON:', payload);
    } catch (e) {
      console.error('[SW] Error parsing payload:', e);
      payload = { data: { title: 'CAMUBOX', body: event.data.text() } };
    }
  }

  const notification = payload.notification || {};
  const dataPayload = payload.data || {};

  // Se o payload for data-only (FCM v1), as infos virão em dataPayload
  // OU se vier via o bloco 'notification', também extraímos para fallback
  const title = dataPayload.title || notification.title || 'CAMUBOX';
  const body = dataPayload.body || notification.body || 'Você tem uma nova atualização.';
  const icon = dataPayload.icon || notification.icon || '/pwa-icon.png';
  const badge = dataPayload.badge || notification.badge || '/badge-72.png';

  console.log('[SW] Displaying notification:', { title, icon, badge });

  const options = {
    body,
    icon,
    badge,
    vibrate: [100, 50, 100],
    data: {
      ...dataPayload,
      link: dataPayload.url || dataPayload.link || '/'
    },
    tag: 'camubox-push-id'
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const link = event.notification.data?.link || '/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.includes('camubox.com') && 'focus' in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow(link);
    })
  );
});


// Lógica de atualização automática (skipWaiting)
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
