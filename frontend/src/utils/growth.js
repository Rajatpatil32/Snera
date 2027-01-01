import { shopEvent, stopAnalytics } from './shopAnalytics';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import API from './api';
import dailyPaths from '../data/dailyPaths.json';

let CHOICE = 'snera_measurement_v1';
let SESSION = 'snera_measurement_tab_v1';
const CHANGE = 'snera:measurement-change';
const IDLE = 30 * 60 * 1000;
const requests = new Set();
let stopThisTab = false;
let configured = false;
let traffic = false;
let fullGrowth = false;
export const trafficOnly = () => traffic && !fullGrowth;
let configRequest;
const PAGES = new Set(['shop', 'product', 'checkout', 'order-success', 'track-order', 'contact',
  'custom', 'collection', 'blog', 'about', 'privacy-policy', 'refund-policy',
  'shipping-policy', 'terms', 'size-guide', 'care-guide', 'stl-files', 'personalised-nfc', 'build-your-nfc-pack']);
// Product concepts have public catalogue paths, but no shop SKU or checkout.
const isDailyPage = path => path.startsWith('/stl-files/daily-use') && dailyPaths.includes(path);

function eligible() {
  return process.env.REACT_APP_GROWTH_ENABLED !== 'false' &&
    typeof window !== 'undefined' && !/^\/admin(?:\/|$)/i.test(window.location.pathname) &&
    !navigator.globalPrivacyControl && navigator.doNotTrack !== '1';
}

// Share the in-flight config read with checkout. Do not cache across visits or
// let a build-time setting turn measurement on against the server's decision.
export async function storefrontConfig() {
  if (!configRequest) {
    configRequest = API.get('/config', { timeout: 8000 }).finally(() => { configRequest = null; });
  }
  return configRequest;
}

export function startGrowth() {
  if (!eligible()) return;
  let active = true;
  // One retry for a transient config failure. Never assume permission during a timeout.
  let retryTimer;
  const loadConfig = retry => storefrontConfig().then(({ data }) => {
    if (!active || !eligible()) return;
    fullGrowth = data?.growthTracking === true;
    traffic = data?.storeTraffic === true;
    if (!fullGrowth && !traffic) return;
    CHOICE = trafficOnly() ? 'snera_traffic_v1' : 'snera_measurement_v1';
    SESSION = trafficOnly() ? 'snera_traffic_tab_v1' : 'snera_measurement_tab_v1';
    configured = true;
    window.dispatchEvent(new Event(CHANGE));
  }).catch(() => {
    if (retry && active && eligible()) retryTimer = setTimeout(() => {
      if (active && eligible()) loadConfig(false);
    }, 2500);
  });
  loadConfig(true);
  return () => {
    active = false;
    clearTimeout(retryTimer);
    stopAnalytics();
    configured = false;
  };
}

export function growthChoice() {
  if (!configured || !eligible()) return 'off';
  if (stopThisTab) return 'decline';
  try {
    const choice = localStorage.getItem(CHOICE);
    if (!choice && trafficOnly() && localStorage.getItem('snera_measurement_v1') === 'decline') return 'decline';
    return choice;
  } catch { return 'off'; }
}

export function googleAllowed() {
  try { return growthChoice() === 'allow' && ['yes', 'with-source'].includes(localStorage.getItem(CHOICE + '_google')); }
  catch { return false; }
}

function reset() {
  stopAnalytics();
  for (const controller of requests) controller.abort();
  requests.clear();
  try { sessionStorage.removeItem(SESSION); } catch { /* storage unavailable */ }
}

export function setGrowthChoice(choice, google = false) {
  if (!configured || !eligible()) return false;
  // Google is an independent choice. Changing only that option must not
  // cancel authorised store events or start a second session in this tab.
  if (choice === 'allow' && growthChoice() === 'allow') stopAnalytics();
  else reset();
  // Even if storage fills up, a withdrawal takes effect in this tab now.
  stopThisTab = choice !== 'allow';
  try {
    localStorage.removeItem(CHOICE + '_google');
    localStorage.removeItem(CHOICE + '_digital_google');
    localStorage.removeItem(CHOICE + '_steps');
    localStorage.removeItem(CHOICE + '_journey');
    if (choice === 'allow') localStorage.setItem(CHOICE + '_journey','yes');
    if (choice === 'allow') localStorage.setItem(CHOICE + '_steps','yes');
    if (google && choice === 'allow') {
      localStorage.setItem(CHOICE + '_google', 'with-source');
      localStorage.setItem(CHOICE + '_digital_google', 'yes');
    }
    localStorage.setItem(CHOICE, choice === 'allow' ? 'allow' : 'decline');
    stopThisTab = false;
    window.dispatchEvent(new Event(CHANGE));
    return true;
  } catch {
    stopThisTab = true;
    reset();
    try { localStorage.removeItem(CHOICE); } catch { /* storage unavailable */ }
    window.dispatchEvent(new Event(CHANGE));
    return false;
  }
}

function onGrowthChoice(listener) {
  const change = e => {
    if (e.type === 'storage' && e.key && e.key !== CHOICE && e.key !== CHOICE + '_google') return;
    if (!googleAllowed()) stopAnalytics();
    if (e.type === 'storage' && growthChoice() !== 'allow') reset();
    listener();
  };
  window.addEventListener(CHANGE, change);
  window.addEventListener('storage', change);
  return () => {
    window.removeEventListener(CHANGE, change);
    window.removeEventListener('storage', change);
  };
}

export function useGrowthChoice() {
  return useSyncExternalStore(onGrowthChoice, growthChoice, () => 'off');
}

export function useGoogleAllowed() {
  return useSyncExternalStore(onGrowthChoice, googleAllowed, () => false);
}

// Only a channel bucket and a campaign label can leave this browser.
// Never forward query strings, click IDs, search terms or referral URLs.
export function landingSource(search, referrer) {
  const params = new URLSearchParams(search);
  const source = (params.get('utm_source') || '').trim().toLowerCase();
  const medium = (params.get('utm_medium') || '').trim().toLowerCase();
  const label = (params.get('utm_campaign') || '').trim().toLowerCase();
  const campaign = /^[a-z][a-z0-9_-]{1,39}$/.test(label) && !/\d{7}/.test(label) &&
    label.replace(/\D/g, '').length < 10 ? label : '';
  let host = '';
  try { if (referrer) host = new URL(referrer).hostname.toLowerCase(); } catch { /* no referrer */ }
  if (/(^|\.)snera\.in$/.test(host)) host = '';
  const social = /^(?:facebook|fb|instagram|ig|meta|youtube|twitter|pinterest|linkedin|reddit|x)$/;
  let channel;
  if (params.has('gclid') || params.has('msclkid') || /^(?:paid_search|paidsearch|ppc|cpc)$/.test(medium)) {
    channel = social.test(source) ? 'paid_social' : 'paid_search';
  } else if (/^(?:paid_social|paidsocial|paid-social)$/.test(medium)) channel = 'paid_social';
  else if (/^(?:paid|ads|display|cpm|sponsored)$/.test(medium)) channel = social.test(source) ? 'paid_social' : 'other';
  else if (medium === 'email') channel = 'email';
  else if (/^(?:instagram|ig)$/.test(source)) channel = 'instagram';
  else if (/^(?:whatsapp|wa)$/.test(source)) channel = 'whatsapp';
  else if (social.test(source) || medium === 'social') channel = 'social';
  else if (medium === 'organic' && /^(?:google|bing|duckduckgo|yahoo|ecosia)$/.test(source)) channel = 'organic_search';
  else if (source || medium) channel = medium === 'referral' ? 'referral' : 'other';
  else if (/(^|\.)(?:google\.(?:com|co\.in|co\.uk|in)|bing\.com|duckduckgo\.com|search\.yahoo\.com|ecosia\.org)$/.test(host)) channel = 'organic_search';
  else if (/(^|\.)instagram\.com$/.test(host)) channel = 'instagram';
  else if (/(^|\.)(?:whatsapp\.com|wa\.me)$/.test(host)) channel = 'whatsapp';
  else if (/(^|\.)(?:facebook\.com|youtube\.com|linkedin\.com|reddit\.com|twitter\.com|t\.co|x\.com|pinterest\.com)$/.test(host)) channel = 'social';
  else channel = host ? 'referral' : 'direct';
  return { channel, campaign };
}

function randomId() {
  return Array.from(window.crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
}

function currentSession() {
  const item = JSON.parse(sessionStorage.getItem(SESSION) || 'null');
  if (!item || !/^[a-f0-9]{32}$/.test(item.id) || !Number.isFinite(item.last)) return null;
  const elapsed = Date.now() - item.last;
  return elapsed >= 0 && elapsed < IDLE ? item : null;
}

const diagnostics = new Set(['checkout_validation_failed','order_create_failed','gateway_unavailable','payment_failed','payment_closed','payment_review','payment_retry','stl_order','stl_payment_failed','stl_delivered','stl_download','enquiry_failed']);
const stages = [...diagnostics,'preview','visit','product','cart','checkout','payment_attempt','payment_verified','whatsapp','enquiry'];
function detailed() {
  try { return localStorage.getItem(CHOICE + '_steps') === 'yes'; } catch { return false; }
}
function emit(session, kind, productId, productSlug, digitalSource) {
  if (traffic && stages.includes(kind) && (detailed() || kind === 'visit' || kind === 'whatsapp')) {
    const controller = new AbortController();
    requests.add(controller);
    const path = window.location.pathname.toLowerCase().replace(/\/$/, '');
    const stl = isDailyPage(path) ||
      /^\/stl-files(?:\/(?:image-to-stl|replacement-parts|keychains|hanuman-chalisa-mini-book|gravity-phone-holder-v2))?$/.test(path);
    const data = { consent: true, eventId: randomId(), session: session.id, kind, stl };
    if (detailed()) {
      const nfc = /^\/personalised-nfc(?:\/(?:multi-link-social-card|business-card|google-review-stand))?$/.test(path);
      if (stl || nfc || ['/build-your-nfc-pack','/product/personalized-video-invitation','/collection/digital-video-invitations'].includes(path)) data.digital = path;
      if (kind === 'enquiry' && digitalSource === '/custom-greetings' && localStorage.getItem(CHOICE + '_journey') === 'yes') data.digital = digitalSource;
      const slug = productSlug || window.location.pathname.match(/^\/product\/([a-z0-9_-]+)\/?$/i)?.[1];
      if (!stl && typeof slug === 'string' && /^[a-z0-9_-]{1,200}$/i.test(slug)) data.product = slug;
      data.channel = session.assistant ? 'ai_assistant' : session.channel || 'direct';
    }
    fetch(API.getUri({url:'/store-traffic/events'}), {
      method:'POST', headers:{'Content-Type':'application/json'}, credentials:'omit',
      keepalive:true, signal:controller.signal, referrerPolicy:'no-referrer', body:JSON.stringify(data)
    }).catch(() => {}).finally(() => requests.delete(controller));
  }
  if (!fullGrowth || diagnostics.has(kind) || kind === 'payment_verified' || kind === 'preview') return;
  const section = window.location.pathname.split('/')[1];
  const path = !section ? '/' : PAGES.has(section) ? '/' + section : '/other';
  const data = { consent: true, eventId: randomId(), session: session.id, kind, path,
    channel: session.channel, campaign: session.campaign };
  if ((kind === 'product' || kind === 'cart') && productId) data.productId = productId;
  const controller = new AbortController();
  requests.add(controller);
  API.post('/growth/events', data, { signal: controller.signal, timeout: 4000 })
    .catch(() => {}).finally(() => requests.delete(controller));
}

// Only one result per helper lifecycle after opt-in. Never report which
// page, visitor, device, order or measurement session triggered the load.
function tagStatus(status) {
  if (!traffic || !googleAllowed() || !['loaded','failed'].includes(status)) return;
  fetch(API.getUri({url:'/store-traffic/tag-status'}), {
    method:'POST', credentials:'omit', referrerPolicy:'no-referrer',
    headers:{'Content-Type':'application/json'},body:JSON.stringify({consent:true,status})
  }).catch(()=>{});
}

export function trackGrowth(kind, productId, productSlug, digitalSource) {
  if (growthChoice() !== 'allow') return;
  try {
    if (kind === 'preview' && (!traffic || !detailed() || localStorage.getItem(CHOICE + '_journey') !== 'yes' ||
        !/^\/collection\/digital-video-invitations\/?$/.test(window.location.pathname))) return;
    if (googleAllowed()) {
      const source = localStorage.getItem(CHOICE + '_google') === 'with-source';
      const steps = detailed();
      const digital = localStorage.getItem(CHOICE + '_digital_google') === 'yes';
      // Consent can change in another tab while the measurement document loads.
      shopEvent(kind, productId, source, steps, digital, () =>
        googleAllowed() && (!source || localStorage.getItem(CHOICE + '_google') === 'with-source') &&
        (!steps || detailed()) && (!digital || localStorage.getItem(CHOICE + '_digital_google') === 'yes'), tagStatus, isDailyPage);
    }
  } catch { stopAnalytics(); if (kind === 'preview') return; }
  // Observations are opt-in. No gateway details or identifiers enter the traffic report.
  if (diagnostics.has(kind) && (!traffic || !detailed())) return;
  if (!fullGrowth && !['visit', 'whatsapp'].includes(kind) && !detailed()) return;
  try {
    let session = currentSession();
    const newVisit = !session;
    if (!session) session = { id: randomId(), ...(fullGrowth ? landingSource(window.location.search, document.referrer) : detailed() ? {channel:landingSource(window.location.search,document.referrer).channel} : {}) };
    if (newVisit && detailed() && document.referrer) {
      try {
        session.assistant = /(^|\.)(chatgpt\.com|chat\.openai\.com|gemini\.google\.com|perplexity\.ai|copilot\.microsoft\.com|claude\.ai)$/.test(new URL(document.referrer).hostname);
      } catch { /* Unknown referral. */ }
    }
    session.last = Date.now();
    sessionStorage.setItem(SESSION, JSON.stringify(session));
    if (newVisit && kind !== 'visit') emit(session, 'visit');
    emit(session, kind, productId, productSlug, digitalSource);
  } catch { /* Analytics failures must never interrupt shopping. */ }
}

export function growthOrderFields() {
  if (!fullGrowth || growthChoice() !== 'allow') return {};
  try {
    const session = currentSession();
    if (session) return { growthSession: session.id, growthConsent: true };
  } catch { /* checkout still works without storage */ }
  return {};
}

// React development remounts effects. Track one exposure, including when the
// shopper makes their choice after a product or checkout has already loaded.
export function useGrowthExposure(kind, key, productId) {
  const last = useRef(null);
  useEffect(() => {
    // Register before the config request finishes, including when the product
    // was already loaded by the time measurement was enabled.
    if (!eligible() || !key) return;
    function observe() {
      if (growthChoice() !== 'allow') { last.current = null; return; }
      if (last.current === key) return;
      last.current = key;
      trackGrowth(kind, productId);
    }
    observe();
    return onGrowthChoice(observe);
  }, [kind, key, productId]);
}
