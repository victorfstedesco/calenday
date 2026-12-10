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
