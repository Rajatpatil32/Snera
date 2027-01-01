// Keep enhanced measurement away from forms, navigation history and chat links.
// Only manual events enter this empty document. No tag before explicit opt-in.
const stream = 'G-BCW8R0LR9Y';
const recoveryEvents = { payment_failed:'payment_failed', payment_closed:'payment_closed', gateway_unavailable:'gateway_unavailable', payment_retry:'payment_retry' };
const events = { ...recoveryEvents, preview: 'invitation_preview', customise: 'invitation_customise', visit: 'page_view', product: 'view_item', cart: 'add_to_cart', whatsapp: 'whatsapp_click', checkout:'begin_checkout', enquiry:'generate_lead', payment_attempt:'payment_open', payment_verified:'payment_verified' };
let active;

export function stopAnalytics() {
  if (!active) return;
  const { frame, pending, retry } = active;
  active = undefined;
  if (retry !== undefined) clearTimeout(retry);
  pending.length = 0;
  frame.onload = frame.onerror = null;
  try { frame.contentWindow['ga-disable-' + stream] = true; } catch { /* Detached frame. */ }
  frame.remove();
}

// Only fixed labels leave the browser. Never pass through arbitrary campaign values.
function publicSource() {
  try {
    const params = new URLSearchParams(window.location.search);
    if (['gclid','msclkid','gbraid','wbraid','fbclid'].some(k => params.has(k))) return {};
    const source = (params.get('utm_source') || '').toLowerCase();
    const medium = (params.get('utm_medium') || '').toLowerCase();
    if (source === 'snera_qa' && medium === 'test') {
      return { campaign_source: 'snera_qa', campaign_medium: 'test' };
    }
    if (medium && !['referral','organic'].includes(medium)) return {};
    const domain = source || (document.referrer ? new URL(document.referrer).hostname : '');
    const name = domain.replace(/^www[.]/, '');
    if (['chatgpt.com','chat.openai.com','perplexity.ai','claude.ai','gemini.google.com',
      'copilot.microsoft.com','grok.com','chat.deepseek.com'].includes(name)) {
      return { campaign_source: name, campaign_medium: 'referral' };
    }
    if (['google.com','google.co.in','bing.com','duckduckgo.com'].includes(name)) {
      return { campaign_source: name.split('.')[0], campaign_medium: 'organic' };
    }
  } catch { /* Unknown sources stay unattributed. */ }
  return {};
}

function permittedPath(kind, steps, digitalConsent, isDailyPage) {
  const { origin, pathname } = window.location;
  if (origin !== 'https://snera.in') return false;
  // The standalone analytics module has no catalogue. Only the storefront
  // supplies its public route check, which is repeated after an async load.
  if (/^\/stl-files\/(?:hanuman-chalisa-mini-book|gravity-phone-holder-v2)\/?$/.test(pathname) ||
      isDailyPage?.(pathname.replace(/\/$/, ''))) {
    return steps && digitalConsent && ['visit','whatsapp','enquiry'].includes(kind);
  }
  // Only public invitation samples have a Google option. The separately hosted
  // editor, accounts, order details and all other private routes stay excluded.
  const sample = digitalConsent && steps && ['visit','preview','customise','whatsapp'].includes(kind) &&
    /^\/(?:collection\/digital-video-invitations\/?|custom-greetings|wedding-invitation-message|wedding-websites\/[a-z0-9-]{1,70}|invitation-samples\/[a-z0-9-]{1,90})$/.test(pathname);
  if (['preview','customise'].includes(kind)) return sample;
  // The public hubs and shopping guides need the expanded Google choice.
  // Only fixed, non-sensitive destinations qualify. Keep privacy settings,
  // the Studio, order pages and account areas out of this list.
  const publicInfo = steps && digitalConsent &&
    /^\/(?:about|blog|custom|care-guide|size-guide|shipping-policy|refund-policy|terms)\/?$/.test(pathname);
  return sample || publicInfo ||
    (steps && /^\/(?:contact|checkout|personalised-nfc(?:\/(?:multi-link-social-card|business-card|google-review-stand))?|build-your-nfc-pack|build-your-bag-charm-pack)\/?$/.test(pathname)) ||
    /^\/(?:shop|stl-files(?:\/(?:image-to-stl|replacement-parts|keychains))?|(?:product|collection|blog|custom)\/[a-z0-9_-]{1,160})?\/?$/.test(pathname);
}

// The Google tag loads but cannot deliver events from about:blank. Wait for
// our script-free HTTPS document before creating any Google resources.
function startFrame(config, allowed, onStatus, pending = [], retried = false) {
  const frame = document.createElement('iframe');
  const state = { frame, pending };
  active = state;
  // A display:none frame is 0px high and can produce false 90% scrolls.
  frame.tabIndex = -1;
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;border:0;visibility:hidden;pointer-events:none';
  frame.title = 'Optional store analytics';
  frame.referrerPolicy = 'no-referrer';
  frame.src = '/store-measurement.html';
  // A script load is a local diagnostic only. It cannot confirm receipt by Google.
  const report = status => {
    if (active !== state || state.reported) return;
    state.reported = true;
    try { if (allowed()) onStatus?.(status); } catch { /* Optional diagnostics. */ }
  };
  const cancel = () => {
    report('failed');
    if (active === state) stopAnalytics();
  };
  // Retry only a confirmed transient HTTP failure before the tag executes.
  // Never retry an opaque failure, a privacy block, a redirect or a collect hit.
  const retryLoad = timing => {
    if (active !== state || state.loaded || state.retry !== undefined) return;
    if (retried || ![500,502,503,504].includes(timing?.responseStatus) ||
        timing.redirectCount || timing.redirectStart || !allowed()) return cancel();
    frame.onload = frame.onerror = null;
    state.tag = undefined;
    frame.remove();
    state.retry = setTimeout(() => {
      if (active !== state) return;
      try {
        if (!allowed()) return cancel();
        startFrame(config, allowed, onStatus, pending, true);
      } catch { stopAnalytics(); }
    }, 1000);
  };
  frame.onerror = cancel;
  frame.onload = () => {
    if (active !== state || state.retry !== undefined) return;
    try {
      const host = frame.contentWindow;
      const doc = host.document;
      // Reject redirects, fallback storefront shells and revoked permissions.
      if (state.tag || doc.URL !== frame.src || doc.referrer || !allowed()) return cancel();
      const nav = host.performance?.getEntriesByType?.('navigation')?.[0];
      if (nav?.redirectCount) return cancel();
      if (nav?.responseStatus >= 400) return retryLoad(nav);
      if (doc.documentElement.id !== 'snera-measurement') return cancel();
      host.dataLayer = [];
      const tag = host.gtag = function () { host.dataLayer.push(arguments); };
      tag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied',
        ad_user_data: 'denied', ad_personalization: 'denied' });
      tag('js', new Date());
      tag('config', stream, { ...config, cookie_domain: 'snera.in', send_page_view: false,
        allow_google_signals: false, allow_ad_personalization_signals: false,
        cookie_expires: 7776000, cookie_update: false });
      state.tag = tag;
      for (const args of state.pending) tag(...args);
      const script = doc.createElement('script');
      script.async = true;
      script.referrerPolicy = 'no-referrer';
      // Prefer a privacy-preserving CORS response with an observable HTTP status.
      script.crossOrigin = 'anonymous';
      script.onload = () => {
        if (active !== state || state.loaded || state.retry !== undefined) return;
        try { if (!allowed()) return cancel(); } catch { return cancel(); }
        state.loaded = true;
        pending.length = 0;
        report('loaded');
      };
      script.onerror = () => {
        if (active !== state || state.loaded || state.retry !== undefined) return;
        try {
          const entry = host.performance?.getEntriesByName?.(script.src, 'resource')?.[0];
          retryLoad(entry);
        } catch { cancel(); }
      };
      script.src = 'https://www.googletagmanager.com/gtag/js?id=' + stream;
      doc.head.appendChild(script);
    } catch { cancel(); }
  };
  document.body.appendChild(frame);
}

export function shopEvent(kind, productId, includeSource = false, steps = false, digitalConsent = false, stillAllowed, onStatus, isDailyPage) {
  if (!Object.prototype.hasOwnProperty.call(events, kind)) return;
  if (Object.prototype.hasOwnProperty.call(recoveryEvents,kind) && (!steps || !/^\/checkout\/?$/.test(window.location.pathname))) return;
  if (!steps && ['checkout','enquiry','payment_attempt','payment_verified'].includes(kind)) return;
  const allowed = () => permittedPath(kind, steps, digitalConsent, isDailyPage) && stillAllowed?.();
  if (!allowed()) return stopAnalytics();
  const { origin, pathname } = window.location;
  const fields = { page_location: origin + pathname, page_referrer: '', page_title: 'SNERA ' + (pathname.split('/')[1] || 'home') };
  const event = { ...fields, send_to: stream };
  if (kind === 'product' || kind === 'cart') {
    if (typeof productId !== 'string' || !/^[a-f0-9]{24}$/i.test(productId)) return;
    event.items = [{ item_id: productId }];
  }
  if (!active) startFrame({ ...fields, ...(includeSource ? publicSource() : {}) }, allowed, onStatus);
  const args = ['event', events[kind], event];
  // Retain a bounded copy only until the script loads, for one safe retry.
  if (active && !active.loaded && active.pending.length < 100) active.pending.push(args);
  if (active?.tag) active.tag(...args);
}
