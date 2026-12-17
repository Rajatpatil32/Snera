// No customer data, tokens, storefront pages or API responses are cached.
const alerts = {
  order: ['New order', '/admin/orders'],
  paid: ['Payment marked paid', '/admin/orders'],
  cancelled: ['Order cancelled', '/admin/orders'],
  refunded: ['Payment marked refunded', '/admin/orders'],
  enquiry: ['New website enquiry', '/admin/mail'],
  test: ['Test alert received', '/admin/dashboard'],
};
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

const valid = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const pending = new Map();

async function acknowledge(receipt, via) {
  const origin = self.location.origin;
  const api = ['https://snera.in', 'https://www.snera.in'].includes(origin) ? 'https://api.snera.in' : origin;
  try {
    await fetch(api + '/api/admin/alerts/receipt', {
      method: 'POST', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
      body: new URLSearchParams({ receipt, via }),
    });
  } catch { /* A network failure must never prevent display. */ }
}

async function display(topic, receipt, via) {
  const tag = receipt ? 'snera-' + receipt.slice(0, 24) : null;
  // A delayed push may arrive after the foreground catch-up. Keep one drawer entry.
  await self.registration.showNotification('SNERA', {
    body: alerts[topic][0], data: topic, icon: '/logo192.webp',
    ...(tag ? { tag, renotify: false } : {}),
  });
  if (receipt) await acknowledge(receipt, via);
  if (topic === 'test') {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).pathname.startsWith('/admin/')) client.postMessage({ type: 'snera-test-shown' });
    }
  }
}

function handle(event, data, via) {
  const { topic, receipt } = data || {};
  if (typeof topic !== 'string' || !Object.hasOwn(alerts, topic)) return;
  if (via === 'fallback' && (!valid(receipt) || topic === 'test')) return;
  if (!valid(receipt)) return event.waitUntil(display(topic, null, via)); // legacy push
  if (!pending.has(receipt)) {
    pending.set(receipt, display(topic, receipt, via).finally(() => pending.delete(receipt)));
  }
  event.waitUntil(pending.get(receipt));
}

self.addEventListener('push', event => {
  let data;
  try { data = event.data.json(); } catch { return; }
  handle(event, data, 'push');
});
self.addEventListener('message', event => {
  if (event.data?.type !== 'snera-catchup' || !event.source?.url) return;
  const sender = new URL(event.source.url);
  if (sender.origin !== self.location.origin || !sender.pathname.startsWith('/admin/')) return;
  handle(event, event.data, 'fallback');
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const path = alerts[event.notification.data]?.[1] || '/admin/dashboard';
  event.waitUntil((async () => {
    const url = new URL(path, self.location.origin).href;
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const current = clients.find(client => client.url === url);
    if (current) return current.focus();
    return self.clients.openWindow(url);
  })());
});
