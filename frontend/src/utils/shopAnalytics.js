// Keep enhanced measurement away from forms, navigation history and chat links.
// Only manual events enter this empty document. No tag before explicit opt-in.
const stream = 'G-BCW8R0LR9Y';
const events = { visit: 'page_view', product: 'view_item', cart: 'add_to_cart', whatsapp: 'whatsapp_click' };
let frame;
let tag;

export function stopAnalytics() {
  tag = undefined;
  frame?.remove();
  frame = undefined;
}

export function shopEvent(kind, productId) {
  const { origin, pathname } = window.location;
  if (origin !== 'https://snera.in' || !/^\/(?:shop|stl-files|(?:product|collection|blog|custom)\/[a-z0-9_-]{1,160})?\/?$/.test(pathname)) {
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
    tag('config', stream, { send_page_view: false, allow_google_signals: false,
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
