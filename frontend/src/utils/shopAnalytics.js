// Keep enhanced measurement away from forms, navigation history and chat links.
// Only manual events enter this empty document. No tag before explicit opt-in.
const stream = 'G-BCW8R0LR9Y';
const events = { preview: 'invitation_preview', customise: 'invitation_customise', visit: 'page_view', product: 'view_item', cart: 'add_to_cart', whatsapp: 'whatsapp_click', checkout:'begin_checkout', enquiry:'generate_lead', payment_attempt:'payment_open', payment_verified:'payment_verified' };
let frame;
let tag;

export function stopAnalytics() {
  tag = undefined;
  frame?.remove();
  frame = undefined;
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

export function shopEvent(kind, productId, includeSource = false, steps = false, digitalConsent = false) {
  if (!steps && ['checkout','enquiry','payment_attempt','payment_verified'].includes(kind)) return;
  const { origin, pathname } = window.location;
  // The separately hosted invitation editor and account screens must never
  // load this tag. Only the public shop samples have a digital Google option.
  const sample = digitalConsent && steps && ['visit','preview','customise','whatsapp'].includes(kind) &&
    /^\/(?:collection\/digital-video-invitations\/?|custom-greetings|wedding-invitation-message|wedding-websites\/[a-z0-9-]{1,70}|invitation-samples\/[a-z0-9-]{1,90})$/.test(pathname);
  if (['preview','customise'].includes(kind) && !sample) return;
  if (origin !== 'https://snera.in' || (!sample && !(steps && /^\/(?:contact|checkout|personalised-nfc(?:\/(?:multi-link-social-card|business-card|google-review-stand))?|build-your-nfc-pack|build-your-bag-charm-pack)\/?$/.test(pathname)) && !/^\/(?:shop|stl-files(?:\/(?:image-to-stl|replacement-parts|keychains))?|(?:product|collection|blog|custom)\/[a-z0-9_-]{1,160})?\/?$/.test(pathname))) {
    stopAnalytics();
    return;
  }
  if (!Object.prototype.hasOwnProperty.call(events, kind)) return;
  const fields = { page_location: origin + pathname, page_referrer: '', page_title: 'SNERA ' + (pathname.split('/')[1] || 'home') };
  if (kind === 'product' || kind === 'cart') {
    if (!/^[a-f0-9]{24}$/i.test(productId)) return;
    fields.items = [{ item_id: productId }];
  }
  if (!frame) {
    frame = document.createElement('iframe');
    frame.hidden = true;
    frame.title = 'Optional store analytics';
    frame.referrerPolicy = 'no-referrer';
    document.body.appendChild(frame);
    const host = frame.contentWindow;
    const doc = host.document;
    host.dataLayer = [];
    tag = host.gtag = function () { host.dataLayer.push(arguments); };
    tag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied',
      ad_user_data: 'denied', ad_personalization: 'denied' });
    tag('js', new Date());
    tag('config', stream, { ...(includeSource ? publicSource() : {}),
      cookie_domain: 'snera.in', send_page_view: false, allow_google_signals: false,
      allow_ad_personalization_signals: false, cookie_expires: 7776000, cookie_update: false,
      page_location: fields.page_location, page_referrer: '', page_title: fields.page_title });
    const script = doc.createElement('script');
    script.async = true;
    script.referrerPolicy = 'no-referrer';
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + stream;
    doc.head.appendChild(script);
  }
  tag('event', events[kind], { ...fields, send_to: stream });
}
