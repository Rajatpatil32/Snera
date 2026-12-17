import React, { useEffect, useState } from 'react';
import API, { ADMIN_TOKEN_KEY } from '../../utils/api';
import './AlertHistory.css';

const DEVICE_KEY = 'snera_background_alert_device';
const topics = {
  order: 'New order', paid: 'Payment received', refunded: 'Refund', cancelled: 'Order cancelled',
  enquiry: 'New enquiry', test: 'Test alert',
};
const statuses = {
  queued: 'Queued', retry: 'Retrying', accepted: 'Push accepted · awaiting confirmation',
  confirmed: 'Push confirmed by browser', fallback: 'Shown while admin was open',
  failed: 'Push failed', expired: 'Push expired', unregistered: 'Reconnect alerts',
  no_devices: 'No devices enabled', inactive: 'Device inactive',
};
const formatTime = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
});
const foreground = () => document.visibilityState === 'visible' && navigator.onLine !== false;

export default function AlertHistory() {
  const [events, setEvents] = useState(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem(ADMIN_TOKEN_KEY);
    if (!token) return;
    const controller = new AbortController();
    const current = () => !controller.signal.aborted && localStorage.getItem(ADMIN_TOKEN_KEY) === token;
    const requested = new Map();
    let pending = false;
    let waitingForWorker = false;

    async function catchUp(rows, device) {
      const enabled = () => current() && foreground() && device &&
        localStorage.getItem(DEVICE_KEY) === device && window.Notification?.permission === 'granted';
      if (waitingForWorker || !enabled() || !navigator.serviceWorker) return;
      const missing = rows.filter(({ id, receipt, topic, status }) =>
        topic !== 'test' && ['queued', 'retry', 'accepted', 'failed'].includes(status) &&
        typeof receipt === 'string' && receipt && requested.get(id) !== device);
      if (!missing.length) return;
      waitingForWorker = true;
      try {
        const registration = await navigator.serviceWorker.ready;
        if (!registration?.active || !enabled()) return;
        for (const { id, at, topic, receipt } of missing) {
          const age = Date.now() - new Date(at).getTime();
          if (age < 15000 || age > 15 * 60000 || requested.get(id) === device) continue;
          registration.active.postMessage({ type: 'snera-catchup', topic, receipt });
          requested.set(id, device);
        }
      } catch {
        // The next refresh can retry if the worker was updating.
      } finally {
        waitingForWorker = false;
      }
    }

    async function refresh() {
      if (pending || !current() || !foreground()) return;
      pending = true;
      try {
        const device = localStorage.getItem(DEVICE_KEY);
        const { data } = await API.get('/admin/alerts/history', {
          signal: controller.signal, timeout: 12000,
          ...(device ? { headers: { 'X-Snera-Device': device } } : {}),
        });
        if (!current() || localStorage.getItem(DEVICE_KEY) !== device) return;
        if (!Array.isArray(data?.events)) throw new Error();
        const rows = data.events.filter(event => event?.id && Object.hasOwn(topics, event.topic) &&
          Object.hasOwn(statuses, event.status) && Number.isFinite(new Date(event.at).getTime()));
        // Keep receipts out of the rendered view and React state.
        setEvents(rows.map(({ id, topic, at, status }) => ({ id, topic, at, status })));
        setUnavailable(false);
        catchUp(rows, device);
      } catch {
        if (current()) setUnavailable(true);
      } finally {
        pending = false;
      }
    }
    refresh();
    const timer = setInterval(refresh, 20000);
    window.addEventListener('online', refresh);
    window.addEventListener('snera-alert-refresh', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller.abort();
      clearInterval(timer);
      window.removeEventListener('online', refresh);
      window.removeEventListener('snera-alert-refresh', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  const latest = events?.[0];
  return (
    <details className="alert-history">
      <summary>
        <strong>Alerts</strong>
        <span aria-live="polite">
          {unavailable ? 'Couldn’t refresh alerts' : latest
            ? topics[latest.topic] + ' · ' + formatTime.format(new Date(latest.at))
            : events ? 'None in the last 7 days' : 'Checking…'}
        </span>
        {latest && !unavailable && <span data-state={latest.status}>{statuses[latest.status]}</span>}
      </summary>
      <div className="alert-history-body">
        <p>Latest 30 alerts · Last 7 days · India time</p>
        {unavailable && <p>Check your connection. Alerts will refresh automatically.</p>}
        {events?.length > 0 && <>
          <p>“Accepted” means the push service has the alert. “Confirmed” means Chrome requested a notification on this device.</p>
          <ol aria-label="Recent alerts">
            {events.map(({ id, topic, at, status }) => (
              <li key={id}>
                <strong>{topics[topic]}</strong>
                <time dateTime={new Date(at).toISOString()}>{formatTime.format(new Date(at))}</time>
                <span data-state={status}>{statuses[status]}</span>
              </li>
            ))}
          </ol>
        </>}
      </div>
    </details>
  );
}
