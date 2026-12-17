import { useEffect } from 'react';
import API from './api';

const KEY = 'snera_checkout_activity_v1';
const CHANGE = 'snera:checkout-activity-change';
const DAY = 24 * 60 * 60 * 1000;
const INTERVAL = 15000;
const valid = token => typeof token === 'string' && /^[a-f0-9]{64}$/.test(token);

function read() {
  try {
    const data = JSON.parse(window.sessionStorage.getItem(KEY) || 'null');
    const remaining = data?.expires - Date.now();
    if (valid(data?.token) && Number.isSafeInteger(data.expires) && remaining > 0 && remaining <= DAY) return data;
  } catch { /* Storage may be unavailable or malformed. */ }
  try { window.sessionStorage.removeItem(KEY); } catch { /* Optional. */ }
  return null;
}

export function clearCheckoutActivity() {
  if (typeof window === 'undefined') return;
  try { window.sessionStorage.removeItem(KEY); } catch { /* Still stop the active listener. */ }
  window.dispatchEvent(new CustomEvent(CHANGE, { detail: 'clear' }));
}

export async function cancelCheckoutReminder() {
  const current = read();
  if (!current) return;
  await API.post('/orders/checkout-activity', { token:current.token, stop:true }, {timeout:8000});
  if (read()?.token === current.token) clearCheckoutActivity();
}

export function rememberCheckoutActivity(token) {
  if (typeof window === 'undefined' || !valid(token) || read()?.token === token) return;
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify({ token, expires: Date.now() + DAY }));
  } catch {
    clearCheckoutActivity();
    return;
  }
  window.dispatchEvent(new Event(CHANGE));
}

// Only a recent checkout enquiry can have a timer. Never send form fields,
// keystrokes or a periodic heartbeat from an untouched checkout tab.
export function useCheckoutActivity() {
  useEffect(() => {
    let saved, expiry, trailing, request, last;
    function stop() {
      saved = null;
      clearTimeout(expiry);
      clearTimeout(trailing);
      trailing = null;
      request?.abort();
    }
    function refresh(event) {
      stop();
      if (event?.detail === 'clear') return;
      saved = read();
      last = -Infinity;
      if (saved) expiry = setTimeout(clearCheckoutActivity, saved.expires - Date.now());
    }
    async function send() {
      trailing = null;
      if (!saved) return;
      if (saved.expires <= Date.now()) return clearCheckoutActivity();
      last = Date.now();
      const current = saved;
      request = new AbortController();
      try {
        const result = await API.post('/orders/checkout-activity', { token: current.token },
          { timeout: 8000, signal: request.signal });
        if (saved === current && result?.data?.expired === true) clearCheckoutActivity();
      } catch (err) {
        if (saved === current && [404, 410].includes(err.response?.status)) clearCheckoutActivity();
        // Transient errors can wait for a real interaction.
      }
    }
    function activity(event) {
      if (!saved || document.hidden || event?.repeat || trailing !== null) return;
      const wait = last + INTERVAL - Date.now();
      if (wait > INTERVAL - 1000 && (!event || event.type === 'pageshow' || event.type === 'visibilitychange')) return;
      if (wait > 0) trailing = setTimeout(send, wait);
      else send();
    }
    refresh();
    // A restored checkout is activity. Saving a newly issued token alone isn't.
    const restored = saved;
    if (restored) Promise.resolve().then(() => { if (saved === restored) activity(); });
    const events = ['input', 'keydown', 'pointerdown', 'pageshow'];
    events.forEach(name => window.addEventListener(name, activity, true));
    document.addEventListener('visibilitychange', activity);
    window.addEventListener(CHANGE, refresh);
    return () => {
      stop();
      events.forEach(name => window.removeEventListener(name, activity, true));
      document.removeEventListener('visibilitychange', activity);
      window.removeEventListener(CHANGE, refresh);
    };
  }, []);
}
