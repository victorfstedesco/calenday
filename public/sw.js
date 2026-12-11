/* Web app: guarda o app e os últimos dados para abrir sem internet.
   Sempre tenta a rede primeiro (nada fica velho depois de uma atualização);
   o que está guardado só aparece quando não há conexão. */
const SHELL = 'calenday-app-v2', DATA = 'calenday-dados-v1';
const SHELL_FILES = ['/', '/style.css', '/core.js', '/recurrence.js', '/views.js', '/editor.js', '/app.js', '/newtask.js', '/calendar.js', '/mobile.js', '/boot.js',
  '/manifest.json', '/favicon.svg', '/logo.svg', '/icons/icon-192.png', '/icons/icon-maskable-512.png', '/fonts/geist-latin.woff2'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then(c => c.addAll(SHELL_FILES)).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== SHELL && k !== DATA).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/auth/logout')) { caches.delete(DATA); return; }
  if (req.method !== 'GET' || url.pathname.startsWith('/uploads/')) return;
  const isApi = url.pathname.startsWith('/api/');
  const bucket = isApi ? DATA : SHELL;
  event.respondWith(
    fetch(req).then(res => {
      if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(bucket).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req).then(hit => hit || (req.mode === 'navigate' ? caches.match('/') : Response.error())))
  );
});

const ACTIONS = {
  done: { action: 'done', title: 'Feito' },
  tomorrow: { action: 'tomorrow', title: 'Para amanhã' },
  stop: { action: 'stop', title: 'Parar de insistir' },
};

self.addEventListener('push', (event) => {
  let data = { title: 'Calenday', body: '' };
  try { data = event.data.json(); } catch (e) { /* ignora */ }

  event.waitUntil(
    self.registration.showNotification(data.title || 'Calenday', {
      body: data.body || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: data.tag || undefined,
      renotify: !!data.renotify,
      requireInteraction: !!data.requireInteraction,
      vibrate: [100, 50, 100],
      data: { itemId: data.itemId, date: data.date },
      actions: (data.actions || []).map(a => ACTIONS[a]).filter(Boolean),
    })
  );
});

const pad = n => String(n).padStart(2, '0');
function tomorrow() { const d = new Date(); d.setDate(d.getDate() + 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
const call = (path, method, body) => fetch('/api/items/' + path, { method, credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const { itemId, date } = event.notification.data || {};
  if (itemId && event.action === 'done') return event.waitUntil(call(`${itemId}/done`, 'PUT', { date, done: true }));
  if (itemId && event.action === 'tomorrow') return event.waitUntil(call(String(itemId), 'PATCH', { start_date: tomorrow() }));
  if (itemId && event.action === 'stop') return event.waitUntil(call(String(itemId), 'PATCH', { nag: false }));
  event.waitUntil(
    clients.matchAll({ type: 'window' }).then((clientList) => {
      if (clientList.length > 0) return clientList[0].focus();
      return clients.openWindow('/');
    })
  );
});
