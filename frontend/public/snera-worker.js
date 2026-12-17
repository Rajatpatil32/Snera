// No customer data, tokens, storefront pages or API responses are cached.
const alerts = {
  order: ['New order', '/admin/orders'],
  paid: ['Payment marked paid', '/admin/orders'],
  cancelled: ['Order cancelled', '/admin/orders'],
  refunded: ['Payment marked refunded', '/admin/orders'],
  enquiry: ['New website enquiry', '/admin/mail'],
  test: ['Test alert received', '/admin/dashboard'],
};
self.addEventListener('push', event => {
  let topic;
  try { topic = event.data.json().topic; } catch { return; }
  if (!Object.prototype.hasOwnProperty.call(alerts, topic)) return;
  event.waitUntil(Promise.resolve(self.registration.showNotification('SNERA', {
    body: alerts[topic][0], data: topic, icon: '/logo192.png',
  })).then(async () => {
    if (topic !== 'test') return;
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).pathname.startsWith('/admin/')) client.postMessage({ type: 'snera-test-shown' });
    }
  }));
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
