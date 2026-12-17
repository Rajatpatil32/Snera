import React, { useEffect, useState } from 'react';
import API, { ADMIN_TOKEN_KEY } from '../../utils/api';

const key = 'snera_background_alert_device';
const legacy = 'snera_alert_device';
const path = '/admin/alerts/device';
const available = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
let installPrompt;
window.addEventListener('beforeinstallprompt', event => {
  if (!window.location.pathname.startsWith('/admin')) return;
  event.preventDefault();
  installPrompt = event;
  window.dispatchEvent(new Event('snera-install'));
});

function worker() {
  return navigator.serviceWorker.register('/snera-worker.js', { scope: '/' })
    .then(() => navigator.serviceWorker.ready);
}
export async function disableAlerts() {
  const id = localStorage.getItem(key) || localStorage.getItem(legacy);
  if (!id) return;
  localStorage.removeItem(key);
  localStorage.removeItem(legacy);
  const remote = API.delete(path + '/' + id, { headers: { Authorization: 'Bearer ' + localStorage.getItem(ADMIN_TOKEN_KEY) } });
  const local = navigator.serviceWorker.getRegistration('/').then(async registration => {
    const device = await registration?.pushManager.getSubscription();
    if (device) await device.unsubscribe();
  });
  const results = await Promise.allSettled([remote, local]);
  if (results.every(r => r.status === 'rejected')) throw Error();
}
async function save(device) {
  const session = localStorage.getItem(ADMIN_TOKEN_KEY);
  if (!session) throw Error();
  const { data } = await API.post(path, { ...device.toJSON(), persistent: true });
  if (session !== localStorage.getItem(ADMIN_TOKEN_KEY)) {
    await device.unsubscribe();
    throw Error();
  }
  localStorage.removeItem(legacy);
  localStorage.setItem(key, data.id);
}

export default function DeviceTools() {
  const [enabled, setEnabled] = useState(() => Boolean(localStorage.getItem(key)) && available() && Notification.permission === 'granted');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [prompt, setPrompt] = useState(installPrompt);
  useEffect(() => {
    const update = () => setPrompt(installPrompt);
    window.addEventListener('snera-install', update);
    let mounted = true;
    if (available()) {
      worker().then(async reg => {
        if (!mounted || !localStorage.getItem(key) || Notification.permission !== 'granted') return;
        const sub = await reg.pushManager.getSubscription();
        if (!mounted || !localStorage.getItem(key)) return;
        if (!sub) { setEnabled(false); return; }
        await save(sub);
      }).catch(() => {
        if (mounted) setNote('Check your connection and reconnect alerts.');
      });
    }
    return () => {
      mounted = false;
      window.removeEventListener('snera-install', update);
    };
  }, []);
  async function toggle() {
    setBusy(true);
    setNote('');
    try {
      if (enabled) {
        await disableAlerts();
        setEnabled(false);
        return;
      }
      if (await Notification.requestPermission() !== 'granted') {
        setNote('Allow notifications for snera.in in Chrome site settings.');
        return;
      }
      const registration = await worker();
      const { data } = await API.get('/admin/alerts/key');
      const sub = await registration.pushManager.subscribe({
        userVisibleOnly: true, applicationServerKey: data.publicKey,
      });
      await save(sub);
      setEnabled(true);
    } catch {
      setNote('Could not change alerts. Check your connection and Chrome permissions.');
    } finally { setBusy(false); }
  }
  async function install() {
    if (!prompt) return setNote('In Chrome, open the menu and choose Install app or Install page as app.');
    await prompt.prompt();
    installPrompt = null;
    setPrompt(null);
  }
  return <section className="device-tools" aria-label="App and alerts">
    <button type="button" className="install-admin" onClick={install}>Install app</button>
    {available() ? <button type="button" disabled={busy} onClick={toggle}>
      {busy ? 'Connecting…' : enabled ? 'Turn off alerts' : 'Enable alerts'}
    </button> : <span>Use Chrome for push alerts.</span>}
    {enabled && <button type="button" onClick={() => API.post(path+'/'+localStorage.getItem(key)+'/test')
      .then(() => setNote('Test sent. Check your notifications.'))
      .catch(() => setNote('Test failed. Reconnect alerts.'))}>Test alert</button>}
    <small>Orders, payments and enquiries even when the app is closed or your session expires. Use a personal device. Logout stops alerts.</small>
    {note && <small role="status">{note}</small>}
  </section>;
}
