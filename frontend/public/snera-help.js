// Shared by the React shop, static wedding pages and Invitation Studio.
// No third-party scripts or requests. Only a visitor's tap opens WhatsApp.
(() => {
  'use strict';
  if (window.self !== window.top || document.getElementById('snera-help')) return;

  const host = document.createElement('aside');
  host.id = 'snera-help';
  host.setAttribute('aria-label', 'SNERA WhatsApp help');
  host.setAttribute('data-nosnippet', '');
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      :host{all:initial;position:fixed;z-index:20;right:max(16px,env(safe-area-inset-right));bottom:calc(18px + env(safe-area-inset-bottom,0px));font:400 14px/1.4 Jost,system-ui,sans-serif;color:#1c2921}
      :host([hidden]),[hidden]{display:none!important}
      *{box-sizing:border-box}
      a{display:flex;align-items:center;justify-content:center;gap:8px;background:#176447;color:#fff;text-decoration:none;font:600 14px/1.3 Jost,system-ui,sans-serif;border-radius:28px;width:50px;height:50px;box-shadow:0 4px 16px #19332635}
      a:hover{background:#0d5038}
      svg{flex:none;width:25px;height:25px;fill:currentColor}
      :host([expanded]){background:#fffefa;padding:17px;border:1px solid #dfdfd5;border-radius:18px;box-shadow:0 8px 32px #192d2424;width:min(272px,calc(100vw - 28px))}
      :host([expanded]) a{width:100%;height:44px;box-shadow:none}
      :host([expanded]) svg{width:21px;height:21px}
      :host(:not([expanded])) :is(div,button,span){display:none}
      b{display:block;font-size:16px;font-weight:600;line-height:1.3;margin:0 21px 4px 0}
      p{margin:0 0 13px;color:#48594f;font-size:14px}
      button{position:absolute;right:4px;top:4px;display:grid;place-items:center;cursor:pointer;width:36px;height:36px;background:none;color:#48594f;border:none;border-radius:50%;font:22px/1 system-ui}
      button:hover{background:#ebf0ea}
      :focus-visible{outline:3px solid #287658;outline-offset:3px}
      @media(max-width:600px){:host{right:max(12px,env(safe-area-inset-right));bottom:calc(12px + env(safe-area-inset-bottom,0px))}:host([expanded]){padding:14px;width:min(250px,calc(100vw - 24px))}}
      @media print{:host{display:none!important}}
    </style>
    <div><b>Can’t find what you’re looking for?</b><p>Tell us what’s on your mind. Let’s bring your idea to life.</p></div>
    <a aria-label="Connect on WhatsApp with SNERA" target="_blank" rel="noopener noreferrer nofollow" referrerpolicy="no-referrer">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="M12 1.3a10.6 10.6 0 0 0-9.22 15.84L1.3 22.7l5.7-1.46A10.6 10.6 0 1 0 12 1.3Zm0 1.86a8.74 8.74 0 1 1-4.42 16.28l-.34-.2-3.33.86.88-3.25-.23-.36A8.74 8.74 0 0 1 12 3.16Z"/><path d="M8.36 6.87c-.37 0-.7.19-.94.45-.55.57-.94 1.3-.94 2.33 0 1.57 1.14 3.06 1.35 3.32 1.56 2.12 3.21 3.42 5.68 4.15 1.46.44 2.97.04 3.68-1.22.2-.38.33-1.27.19-1.44-.17-.21-2.38-1.3-2.64-1.34-.26-.04-.4.1-.55.3l-.88 1.06c-.15.18-.36.22-.61.1a7.51 7.51 0 0 1-3.29-2.89c-.16-.29-.07-.42.11-.63.26-.28.68-.78.76-1.08.07-.24-.02-.44-.12-.69l-.91-2.13c-.15-.32-.58-.29-.89-.29Z"/></svg>
      <span>Connect on WhatsApp</span>
    </a>
    <button type="button" aria-label="Minimise WhatsApp help">×</button>`;

  const link = root.querySelector('a');
  const close = root.querySelector('button');
  const key = 'snera-help-minimised';
  let dismissed = false;
  try { dismissed = sessionStorage.getItem(key) === '1'; } catch (_) {}
  let show, shrink, route, frame;
  const overlays = '.cart-drw.open,.snera-chat-panel,dialog[open],#modalRoot:not(:empty),#mainnav.open,.full,#snera-phone-menu,#snera-gift-menu';
  const paymentOpen = () => Array.from(document.querySelectorAll('.razorpay-container')).some(el =>
    !el.hidden && getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden');
  const privateRoute = () => /^\/(?:admin|api|_shell\.html)(?:\/|$)/i.test(location.pathname) ||
    (location.pathname.startsWith('/invitations/') && (new URLSearchParams(location.search).has('invite') ||
      /^#\/?(?:admin|orders?|projects?|account|reset|login|register|payment)(?:[/?]|$)/i.test(location.hash) ||
      /\/(?:guest|celebrate)\.html$/i.test(location.pathname)));
  function minimise() {
    clearTimeout(show);
    clearTimeout(shrink);
    host.removeAttribute('expanded');
  }
  function dismiss() {
    dismissed = true;
    try { sessionStorage.setItem(key,'1'); } catch (_) {}
    const refocus = root.activeElement === close;
    minimise();
    if (refocus) link.focus({preventScroll:true});
    sync();
  }
  const sensitive = () => /^\/(?:checkout|order-success|track-order)\/?$/i.test(location.pathname);
  function updateLink() {
    // Never copy a form value, a guest link, order details or campaign parameters.
    const path = location.pathname;
    const productPath = path.match(/^\/(?:product|collection|custom|blog|wedding-websites)\/([^/]+)\/?$/i);
    let safeSlug = false;
    if (productPath) {
      try { safeSlug = /^[\p{L}\p{M}\p{N}_-]+$/u.test(decodeURIComponent(productPath[1])); } catch (_) {}
    }
    const maker = /^\/wedding-invitation-message\/?$/.test(path);
    const publicPage = maker || safeSlug ||
      /^\/invitations\/[a-z0-9_-]+\.html$/i.test(path) ||
      /^\/(?:shop|custom|stl-files|build-your-(?:nfc|bag-charm)-pack)\/?$/.test(path);
    const invitation = maker || /^\/(?:invitations|wedding-websites)\//.test(path);
    const stl = /^\/stl-files\/?$/.test(path);
    const message = sensitive() ? 'Hi SNERA! I need help with an order.' :
      stl ? 'Hi SNERA! I need a custom STL file for 3D printing. Can I share my design for a quote?' :
      invitation ? 'Hi SNERA! Can you help me choose or customise an invitation?' :
      'Hi SNERA! I have an idea in mind. Can you help me make it?';
    link.href = 'https://wa.me/919009651839?text=' + encodeURIComponent(message +
      (publicPage && !privateRoute() ? '\nhttps://snera.in' + path : ''));
    root.querySelector('b').textContent = 'Can’t find what you’re looking for?';
    root.querySelector('p').textContent = stl
      ? 'Send a photo or sketch. Let’s turn your idea into an STL file.'
      : invitation ? 'Tell us about your celebration. Let’s bring your invitation idea to life.'
      : 'Share a photo, sketch or idea. Let’s bring it to life together.';
  }

  function sync() {
    frame = null;
    const focus = document.activeElement;
    host.hidden = privateRoute() || paymentOpen() || !!document.querySelector(overlays) ||
      !!focus?.matches('textarea,input,select,[contenteditable="true"]');
    if (host.hidden) return;
    // Keep buy and navigation controls usable even on small phone screens.
    const box = host.getBoundingClientRect();
    const blockers = document.querySelectorAll('[data-snera-buy],.ap-add,.pack-actions,.checkout-actions,.studio-buttons,.wed-actions,.stl-wa,.ap-footer,.btn-dark,button[type="submit"]');
    for (const el of blockers) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || r.left >= box.right || r.right <= box.left || r.top >= box.bottom || r.bottom <= box.top) continue;
      if (host.hasAttribute('expanded')) { minimise(); schedule(); }
      else if (el.matches('.ap-footer')) return;
      else host.hidden = true;
      break;
    }
  }
  function schedule() {
    if (frame == null) frame = requestAnimationFrame(sync);
  }
  function visit() {
    const page = location.pathname + location.hash;
    if (route === page) { schedule(); return; }
    route = page;
    minimise();
    updateLink();
    sync();
    if (dismissed || sensitive() || privateRoute()) return;
    show = setTimeout(() => {
      if (host.hidden || innerHeight < 440 || root.activeElement || host.matches(':hover')) return;
      host.setAttribute('expanded', '');
      sync();
      const collapseWhenIdle = () => {
        if (!host.hasAttribute('expanded')) return;
        if (root.activeElement || host.matches(':hover')) shrink = setTimeout(collapseWhenIdle, 1000);
        else minimise();
      };
      shrink = setTimeout(collapseWhenIdle, 12000);
    }, 4000);
  }
  close.addEventListener('click', dismiss);
  root.addEventListener('keydown', e => { if (e.key === 'Escape' && host.hasAttribute('expanded')) dismiss(); });
  link.addEventListener('click', () => {
    updateLink();
    window.dispatchEvent(new Event('snera:whatsapp'));
    minimise();
  });
  document.body.append(host);
  document.body.setAttribute('data-snera-help', '');
  for (const event of ['snera:help-route','hashchange','popstate','pageshow']) window.addEventListener(event, visit);
  for (const event of ['scroll','resize','focusin','focusout']) window.addEventListener(event,schedule,{passive:true});
  new MutationObserver(records => {
    if (records.some(r => r.attributeName !== 'style' || r.target.matches('.razorpay-container'))) schedule();
  }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open','class','style']});
  visit();
})();
