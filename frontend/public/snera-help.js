// Shared by the React shop, static wedding pages and Invitation Studio.
// WhatsApp opens only on tap. Optional shop analytics require explicit consent.
(() => {
  'use strict';
  if (window.self !== window.top || document.getElementById('snera-help')) return;

  if (window.InviteCommerce && /^\/invitations\/(?:[a-z0-9-]+\.html)?$/.test(location.pathname) &&
      !new URLSearchParams(location.search).has('invite')) {
    const studio = document.createElement('script');
    studio.src = '/invitation-studio.js?v=2';
    document.head.append(studio);
  }

  // The invitation service can serve an older gallery between its own releases.
  // Supply the same gallery enhancements once, never on private invitations.
  if (location.pathname === '/invitations/weddings.html' &&
      !new URLSearchParams(location.search).has('invite') &&
      !document.querySelector('script[src^="/wedding-websites/preview.js"]')) {
    const style = document.createElement('link');
    style.rel = 'stylesheet';
    style.href = '/wedding-websites/preview.css?v=1';
    const script = document.createElement('script');
    script.src = '/wedding-websites/preview.js?v=1';
    document.head.append(style, script);
  }
  const host = document.createElement('aside');
  host.id = 'snera-help';
  host.setAttribute('aria-label', 'SNERA WhatsApp help');
  host.setAttribute('data-nosnippet', '');
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      :host{all:initial;position:fixed;z-index:999;right:max(14px,env(safe-area-inset-right));bottom:calc(max(14px,env(safe-area-inset-bottom)) + var(--lift,0px));font:400 14px/1.35 Jost,system-ui,sans-serif;color:#151515}
      :host([hidden]),[hidden]{display:none!important}
      *{box-sizing:border-box}
      section{position:absolute;right:0;bottom:calc(100% + 32px);width:min(254px,calc(100vw - 32px));padding:16px 18px 19px;border:1px solid #60645f;border-radius:23px 23px 0 23px;background:#fff;box-shadow:0 6px 22px #142c221a}
      section:after{content:"";position:absolute;right:-1px;top:100%;width:24px;height:23px;clip-path:polygon(0 0,100% 0,100% 100%);background:#60645f}
      section:before{content:"";position:absolute;right:0;top:calc(100% - 1px);width:24px;height:22px;clip-path:polygon(0 0,100% 0,100% 100%);background:white;z-index:1}
      i,button{background:#25d366;border:1px solid #127b41;border-radius:50%;display:grid;place-items:center;color:#132f23}
      i{width:34px;height:34px;margin-bottom:9px}
      svg{width:21px;height:21px;fill:currentColor;flex:none}
      b{display:block;font-size:15px;line-height:1.2}
      p{margin:5px 0 14px;font-size:13px}
      a{display:flex;align-items:center;gap:9px;background:#191919;color:white;border-radius:5px;text-decoration:none;padding:0 12px;min-height:44px;font-weight:600;box-shadow:-3px 3px #23c866}
      a:hover{background:#123d2b}
      a:after{content:"›";font:22px/1 system-ui;margin-left:auto}
      button{cursor:pointer;width:46px;height:46px;padding:0;box-shadow:0 3px 12px #132f2320}
      button svg{width:26px;height:26px}
      button[aria-expanded=true] svg{display:none}
      button[aria-expanded=true]:after{content:"";width:13px;height:13px;border:solid currentColor;border-width:0 2px 2px 0;transform:translateY(-3px) rotate(45deg)}
      :focus-visible{outline:3px solid #127b41;outline-offset:3px}
      @media(max-width:600px),(max-height:550px){section{width:min(226px,calc(100vw - 32px));padding:12px 15px 16px}i{width:29px;height:29px;margin-bottom:7px}p{margin:4px 0 10px}}
      @media(max-height:470px){section{bottom:calc(100% + 10px);max-height:calc(100dvh - 95px - var(--lift,0px));overflow:auto;border-radius:18px}i{display:none}}
      section[data-nfc-prompt]{right:54px;bottom:0;width:max-content;max-width:calc(100vw - 94px);max-height:none;padding:0;border:0;border-radius:24px;background:transparent}
      section[data-nfc-prompt] i,section[data-nfc-prompt] b,section[data-nfc-prompt] p,section[data-nfc-prompt]:before,section[data-nfc-prompt]:after{display:none}
      section[data-nfc-prompt] a{background:#153e33;border-radius:24px;min-height:46px;padding:0 16px;box-shadow:0 0 0 1px #fff}
      @media print{:host{display:none!important}}
      section{transform-origin:bottom right}
      section[inert]{opacity:0;visibility:hidden;pointer-events:none}
      button:before{content:"";position:absolute;inset:0;border-radius:50%;pointer-events:none}
      @media(prefers-reduced-motion:no-preference){
        section{transition:opacity .18s ease,transform .22s ease-out,visibility .22s}
        section[inert]{transform:scale(.94);transition-duration:.14s}
        button:before{animation:snera-ring 3.8s ease-out infinite}
        button:hover:before,button:focus-visible:before{animation-play-state:paused}
        @keyframes snera-ring{0%{box-shadow:0 0 0 0 #25d36680}42%,100%{box-shadow:0 0 0 10px #25d36600}}
      }
    </style>
    <section id="prompt" inert>
      <i aria-hidden="true"><svg viewBox="0 0 24 24"><path fill="#fff" stroke="currentColor" stroke-width="1.6" d="M3 4h18v13h-3v4l-5-4H3Z"/></svg></i>
      <b></b><p></p>
      <a aria-label="Chat With Us on WhatsApp" target="_blank" rel="noopener noreferrer nofollow" referrerpolicy="no-referrer"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="M12 1.3a10.6 10.6 0 0 0-9.22 15.84L1.3 22.7l5.7-1.46A10.6 10.6 0 1 0 12 1.3Zm0 1.86a8.74 8.74 0 1 1-4.42 16.28l-.34-.2-3.33.86.88-3.25-.23-.36A8.74 8.74 0 0 1 12 3.16Z"/><path d="M8.36 6.87c-.37 0-.7.19-.94.45-.55.57-.94 1.3-.94 2.33 0 1.57 1.14 3.06 1.35 3.32 1.56 2.12 3.21 3.42 5.68 4.15 1.46.44 2.97.04 3.68-1.22.2-.38.33-1.27.19-1.44-.17-.21-2.38-1.3-2.64-1.34-.26-.04-.4.1-.55.3l-.88 1.06c-.15.18-.36.22-.61.1a7.51 7.51 0 0 1-3.29-2.89c-.16-.29-.07-.42.11-.63.26-.28.68-.78.76-1.08.07-.24-.02-.44-.12-.69l-.91-2.13c-.15-.32-.58-.29-.89-.29Z"/></svg>Chat With Us</a>
    </section>
    <button type="button" aria-label="Open WhatsApp help" aria-expanded="false" aria-controls="prompt"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="M12 1.3a10.6 10.6 0 0 0-9.22 15.84L1.3 22.7l5.7-1.46A10.6 10.6 0 1 0 12 1.3Zm0 1.86a8.74 8.74 0 1 1-4.42 16.28l-.34-.2-3.33.86.88-3.25-.23-.36A8.74 8.74 0 0 1 12 3.16Z"/><path d="M8.36 6.87c-.37 0-.7.19-.94.45-.55.57-.94 1.3-.94 2.33 0 1.57 1.14 3.06 1.35 3.32 1.56 2.12 3.21 3.42 5.68 4.15 1.46.44 2.97.04 3.68-1.22.2-.38.33-1.27.19-1.44-.17-.21-2.38-1.3-2.64-1.34-.26-.04-.4.1-.55.3l-.88 1.06c-.15.18-.36.22-.61.1a7.51 7.51 0 0 1-3.29-2.89c-.16-.29-.07-.42.11-.63.26-.28.68-.78.76-1.08.07-.24-.02-.44-.12-.69l-.91-2.13c-.15-.32-.58-.29-.89-.29Z"/></svg></button>`;

  const link = root.querySelector('a');
  const toggle = root.querySelector('button');
  const panel = root.querySelector('section');
  let route, show, frame, promptScrollY, expanded = false, automaticPrompt = false;
  const analyticsChoices = 'aside[aria-label="Optional analytics"],aside[aria-label="Optional shop analytics"]';
  const choiceControls = analyticsChoices.split(',').map(aside =>
    ['button','a','summary'].map(tag => aside + ' ' + tag).join(',')
  ).join(',');
  const overlays = '.cart-drw.open,.snera-chat-panel,dialog[open],#modalRoot:not(:empty),#mainnav.open,#snera-phone-menu,#snera-gift-menu,.razorpay-container,[aria-modal="true"]';
  const visible = el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
  const privateRoute = () => /^\/(?:admin|api|_shell\.html)(?:\/|$)/i.test(location.pathname) ||
    (location.pathname.startsWith('/invitations/') && (new URLSearchParams(location.search).has('invite') ||
      /^#\/?(?:admin|orders?|projects?|account|reset|login|register|payment)(?:[/?]|$)/i.test(location.hash) ||
      /\/(?:guest|celebrate)\.html$/i.test(location.pathname)));
  // The independently published Studio can still render the previous support
  // number. Change only the destination of these first-party public controls.
  if (location.origin === 'https://snera.in' &&
      /^\/invitations\/(?:(?:index|weddings|wedding-invitations|birthday-invitations|engagement-invitations|baby-shower-invitations|save-the-date|haldi-mehndi-invitations|create-[a-z0-9-]+)\.html)?$/.test(location.pathname)) {
    const wedding = location.pathname === '/invitations/weddings.html';
    const area = document.getElementById(wedding ? 'root' : 'app');
    const controls = wedding ? '.bespoke > a.chat' :
      '.studio-landing .studio-faq > div > a, .studio-landing .invite-guide > p > a, .showcase .sc-links > a.custom-order';
    function refreshSupport() {
      if (privateRoute() || window.InviteCommerce?.user?.role === 'admin' ||
          !/^(?:#(?:home|designs|templates|(?:design|wedding)\/[a-z0-9-]+))?$/.test(location.hash) ||
          [...new URLSearchParams(location.search).keys()].some(k => !/^(?:utm_[a-z]+|gclid|fbclid|msclkid)$/.test(k))) return;
      if (wedding && !area.querySelector('.choices')) return;
      for (const anchor of area.querySelectorAll(controls)) {
        const href = anchor.getAttribute('href');
        if (href && /^https:\/\/wa\.me\/919009651839(?:\?|#|$)/.test(href)) {
          anchor.setAttribute('href', href.replace('https://wa.me/919009651839', 'https://wa.me/919407104122'));
        }
      }
    }
    if (area) {
      refreshSupport();
      new MutationObserver(refreshSupport).observe(area, {childList:true});
      window.addEventListener('hashchange', refreshSupport);
    }
  }
  // Static invitation pages share this script with the store. Do not read
  // invitation names, private query values or editor state into a draft.
  function campaign() {
    const path = location.pathname;
    const now = Date.now();
    const festive = now >= Date.parse('2026-12-24T00:00:00+05:30') && now < Date.parse('2027-01-08T00:00:00+05:30');
    const season = !festive ? 'Personalised' : 'New Year 2027';
    const label = document.getElementById('greeting-season');
    if (label) label.textContent = '✦ ' + (festive ? season : 'Made for your occasion');
    const current = document.getElementById('snera-occasion-strip');
    const studio = /^\/(?:invitations(?:\/|$)|wedding-websites\/|wedding-invitation-message\/?$)/.test(path);
    if (!studio || privateRoute() || /(?:^#\/?)(?:checkout|preview|payment|guest|share)(?:[/?]|$)/i.test(location.hash) ||
        /\b(?:token|guest|invite|order|project|payment)=/i.test(location.search)) {
      current?.remove();
      return;
    }
    const header = document.querySelector('body > header');
    if (!header) return;
    const strip = current || document.createElement('aside');
    strip.id = 'snera-occasion-strip';
    strip.setAttribute('aria-label','Custom video enquiries');
    if (!current) {
      strip.style.cssText = 'position:relative;display:flex;flex-wrap:wrap;gap:4px 16px;align-items:center;justify-content:center;text-align:center;background:linear-gradient(110deg,#0c332b,#215441);color:#fff8e9;padding:9px 15px;font:500 14px/1.4 system-ui;box-sizing:border-box';
      strip.innerHTML = '<span></span><a href="/custom-greetings" target="_blank" rel="noopener noreferrer" style="color:#ffe4a7;text-decoration:underline;text-underline-offset:3px;font-weight:650;padding:5px 0">Watch a sample & enquire ↗</a>';
      header.after(strip);
    }
    const match = path.match(/^\/invitations\/create-([a-z0-9-]+)\.html$/) ||
      location.hash.match(/^#editor\/([a-z0-9-]+)$/);
    const occasion = match?.[1] || (/baby-shower/.test(path) ? 'little-miracle'
      : /mehndi/.test(path) ? 'mehndi' : /haldi/.test(path) ? 'haldi' : /engagement/.test(path) ? 'ring-affair'
      : /save-the-date/.test(path) ? 'date-in-bloom' : /wedding/.test(path) ? 'royal-vows'
      : /birthday/.test(path) ? 'birthday-dream' : '');
    const action = strip.querySelector('a');
    action.href = '/custom-greetings' + (occasion ? '?occasion=' + occasion : '');
    const title = strip.querySelector('span');
    const text = '✦ ' + season + ' greetings & invitations';
    if (title.textContent !== text) title.textContent = text;
  }
  const kind = document.getElementById('greeting-kind');
  const film = document.getElementById('film');
  if (kind && film) {
    const options = Array.from(kind.options);
    const params = new URLSearchParams(location.search);
    const requested = params.get('occasion');
    const initial = requested === 'wedding' ? 'royal-vows' : requested === 'birthday' ? 'birthday-dream' : requested;
    const picks = document.querySelectorAll('[data-film]');
    const direct = document.getElementById('direct-film');
    const copy = document.getElementById('copy-sample');
    const status = document.getElementById('sample-status');
    if (copy && status && navigator.clipboard?.writeText) {
      copy.hidden = false;
      copy.onclick = async () => {
        const id = kind.value;
        if (!options.some(opt => opt.value === id)) return;
        // Share the public sample alone, even on a tagged campaign landing.
        const link = 'https://snera.in/invitation-samples/' + id;
        try {
          await navigator.clipboard.writeText(link);
          if (kind.value === id) status.textContent = 'Link copied';
        } catch {
          if (kind.value === id) status.textContent = 'Copy this link manually — ' + link;
        }
      };
    }
    const update = () => {
      const option = kind.selectedOptions[0];
      if (!option || !options.includes(option)) return;
      const id = option.value;
      const name = option.textContent;
      const watch = document.getElementById('watch-page');
      if (status) status.textContent = '';
      if (watch) watch.href = '/invitation-samples/' + id;
      if (id !== film.dataset.selected) {
        film.pause();
        film.dataset.selected = id;
        direct.hidden = true;
        direct.href = '/films/' + id + '.mp4';
        film.removeAttribute('poster');
        film.poster = '/films/' + id + '.jpg';
        film.src = direct.href;
        film.setAttribute('aria-label', name + ' sample');
        film.load();
        const schema = document.getElementById('sample-video-schema');
        if (schema) {
          const data = JSON.parse(schema.textContent);
          data.name = name + ' | SNERA video sample';
          data.description = option.dataset.caption;
          data.contentUrl = 'https://snera.in/films/' + id + '.mp4';
          data.thumbnailUrl = 'https://snera.in/films/' + id + '.jpg';
          schema.textContent = JSON.stringify(data);
        }
        if (kind.dataset.initialised && location.protocol.startsWith('http')) {
          const url = new URL(location.href);
          url.searchParams.set('occasion', id);
          history.replaceState(history.state, '', url);
        }
        kind.dataset.initialised = 'yes';
      }
      for (const btn of picks) btn.setAttribute('aria-pressed',String(btn.dataset.film === id));
      document.getElementById('transcript').textContent = option.dataset.caption;
      document.getElementById('counter').textContent = (kind.selectedIndex + 1) + ' / ' + options.length;
      const message = 'Hi SNERA! I like the ' + name + ' sample. Could you share pricing and timing for my own version? https://snera.in/invitation-samples/' + id;
      document.getElementById('greeting-wa').href = 'https://wa.me/919407104122?text=' + encodeURIComponent(message);
      document.getElementById('greeting-request').href = '/contact?greeting=film-' + id + '#design-request';
    };
    film.addEventListener('error',()=>{ direct.hidden = false; });
    film.addEventListener('loadeddata',()=>{ direct.hidden = true; });
    const step = delta => { kind.selectedIndex = (kind.selectedIndex + delta + options.length) % options.length; update(); };
    document.getElementById('next').onclick = () => step(1);
    document.getElementById('prev').onclick = () => step(-1);
    for (const btn of picks) btn.onclick = () => { kind.value = btn.dataset.film; update(); };
    if (options.some(o=>o.value===initial)) kind.value = initial;
    else kind.value =
      Date.now() < Date.parse('2027-01-08T00:00:00+05:30') ? 'newyear' : 'royal-vows';
    kind.addEventListener('change',update);
    window.addEventListener('pageshow',update);
    update();
  }
  if (kind || /^\/(invitations\/|wedding-websites\/|wedding-invitation-message)/.test(location.pathname)) {
    campaign();
    for (const event of ['pageshow','hashchange','popstate']) window.addEventListener(event,campaign);
    setInterval(campaign,60000);
  }
  // The dedicated page already has both enquiry choices in its main card.
  if (kind || location.pathname.startsWith('/invitation-samples/')) {
    measureDigital().catch(()=>{});
    return;
  }
  const sensitive = () => /^\/(?:checkout|order-success|track-order)\/?$/i.test(location.pathname);
  function onNfcPage() {
    const path = location.pathname.replace(/\/$/, '');
    if (/^\/(?:personalised-nfc(?:\/(?:multi-link-social-card|business-card|google-review-stand))?|build-your-nfc-pack)$/i.test(path)) return true;
    if (path.toLowerCase() === '/collection/gifts' && new URLSearchParams(location.search).get('section') === 'nfc') return true;
    const item = path.match(/^\/(?:product|collection)\/([a-z0-9_-]+)$/i);
    if (item && /(?:^|[-_])nfc(?:[-_]|$)/i.test(item[1])) return true;
    // React resolves searches and checkout bags without exposing their contents.
    if (/^\/(?:shop|collection\/gifts|checkout)$/i.test(path)) return document.documentElement.dataset.sneraNfcPath === path;
    // Only an exact, currently displayed product may qualify by its metadata.
    return /^\/product\/[a-z0-9_-]+$/i.test(path) &&
      (document.documentElement.dataset.sneraNfcPath === path ||
       document.querySelector('[data-snera-nfc-product]')?.getAttribute('data-snera-nfc-product') === path);
  }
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
      /^\/(?:shop|custom|stl-files|personalised-nfc(?:\/(?:multi-link-social-card|business-card|google-review-stand))?|build-your-(?:nfc|bag-charm)-pack)\/?$/.test(path);
    const invitation = maker || /^\/(?:invitations|wedding-websites)\//.test(path);
    const stl = /^\/stl-files\/?$/.test(path);
    const nfc = onNfcPage();
    const message = sensitive() ? 'Hi SNERA! I need help with an order.' :
      nfc ? 'Hi SNERA Tech Team! I would like a personalised NFC product. Can you help with the options and a quote?' :
      stl ? 'Hi SNERA! I need a custom STL file for 3D printing. Can I share my design for a quote?' :
      invitation ? 'Hi SNERA! Can you help me choose or customise an invitation?' :
      'Hi SNERA! I have an idea in mind. Can you help me make it?';
    link.href = 'https://wa.me/' + (nfc ? '919826992021' : '919407104122') + '?text=' + encodeURIComponent(message +
      (publicPage && !privateRoute() ? '\nhttps://snera.in' + path + (nfc && /^\/collection\/gifts\/?$/i.test(path) ? '?section=nfc' : '') : ''));
    root.querySelector('b').textContent = nfc ? 'Customise your NFC product' : 'Can’t find what you’re looking for?';
    root.querySelector('p').textContent = nfc ? 'Need a custom design, NFC setup or pricing? Chat with the SNERA Tech Team.' : stl
      ? 'Send a photo or sketch. Let’s turn your idea into an STL file.'
      : invitation ? 'Tell us about your celebration. Let’s bring your invitation idea to life.'
      : 'Tell us what’s on your mind. Let’s bring your idea to life.';
  }


  // Kit checkout has its own inline support link. Keep the floating chat
  // off the payment and download controls, including during client routing.
  const inlineKitHelp = () => /^\/stl-files\/hanuman-chalisa-mini-book\/?$/i.test(location.pathname) ||
    (/^\/stl-files\/?$/i.test(location.pathname) && window.innerWidth <= 900 && !!document.querySelector('main .stl-kit'));
  function sync() {
    frame = null;
    host.hidden = inlineKitHelp() || privateRoute() || Array.from(document.querySelectorAll(overlays)).some(visible) ||
      !!document.activeElement?.matches('textarea,input,select,[contenteditable="true"]');
    if (host.hidden) return;
    // A slow settings response can insert the consent panel after the
    // automatic invitation opens. Always leave all choices reachable.
    const choices = document.querySelector(analyticsChoices);
    if (choices && automaticPrompt && !onNfcPage()) return setExpanded(false);
    // Only reserve space for a bottom dock. In-flow cards pass behind the widget.
    let lift = 0;
    const box = toggle.getBoundingClientRect();
    const checked = new Set();
    for (const el of document.querySelectorAll('[data-snera-buy],.ap-add,.pack-actions,.checkout-actions,.studio-buttons,.wed-actions,.stl-wa,.btn-dark,button[type="submit"]')) {
      for (let dock = el; dock && dock !== document.body && !checked.has(dock); dock = dock.parentElement) {
        checked.add(dock);
        const style = getComputedStyle(dock);
        if (style.position !== 'fixed' && !(style.position === 'sticky' && style.bottom !== 'auto')) continue;
        const r = dock.getBoundingClientRect();
        if (r.width && r.height && r.height <= 150 && r.right > box.left && r.left < box.right &&
            r.top < innerHeight && r.bottom >= innerHeight - 60 && style.visibility !== 'hidden') {
          lift = Math.max(lift, Math.round(innerHeight - r.top));
        }
        break;
      }
    }
    // Keep the automatic NFC invitation clear of purchase and consent controls,
    // including when the page finishes loading after the prompt has appeared.
    if ((!expanded && choices) || (onNfcPage() && promptScrollY != null)) {
      const floor = box.bottom + (parseFloat(host.style.getPropertyValue('--lift')) || 0);
      const left = expanded ? box.right - 54 - panel.offsetWidth : box.left;
      const height = expanded ? Math.max(box.height, panel.offsetHeight) : box.height;
      const controls = expanded
        ? 'main .nfc-button,main button,main input,main select,main textarea,main a[href^="https://wa.me/"],aside[aria-label="Optional analytics"] button'
        : choiceControls;
      const rects = Array.from(document.querySelectorAll(controls), el => el.getBoundingClientRect())
        .filter(r => r.width && r.height && r.right > left && r.left < box.right && r.top < floor && r.bottom > 0)
        .sort((a,b) => b.top - a.top);
      for (const r of rects) {
        if (r.top < floor - lift && r.bottom > floor - lift - height && r.top > height + 16)
          lift = Math.ceil(floor - r.top + 8);
      }
    }
    const next = lift + 'px';
    if (host.style.getPropertyValue('--lift') !== next) host.style.setProperty('--lift',next);
    panel.toggleAttribute('inert', !expanded);
    toggle.setAttribute('aria-expanded', String(expanded));
    toggle.setAttribute('aria-label', expanded ? 'Minimise WhatsApp help' : 'Open WhatsApp help');
  }
  function schedule() {
    if (frame == null) frame = requestAnimationFrame(sync);
  }
  // A tab visit includes reloads, SPA navigation and trips to static pages.
  // Keep a memory fallback when browser storage is unavailable.
  const promptKey = 'snera_help_shown_v1';
  const nfcPromptKey = 'snera_nfc_help_shown_v1';
  let shown = false;
  const nfcShown = new Set();
  function nfcPageKey() {
    return location.pathname.replace(/\/$/, '') + (/^\/collection\/gifts\/?$/i.test(location.pathname) ? '?section=nfc' : '');
  }
  function shownNfcPages() {
    try {
      const list = JSON.parse(sessionStorage.getItem(nfcPromptKey) || '[]');
      return Array.isArray(list) ? list.filter(x => typeof x === 'string').slice(-100) : [];
    } catch { return []; }
  }
  function alreadyShown() {
    if (onNfcPage()) return nfcShown.has(nfcPageKey()) || shownNfcPages().includes(nfcPageKey());
    try { return shown || sessionStorage.getItem(promptKey) === '1'; }
    catch { return shown; }
  }
  function setExpanded(value, automatic = false) {
    const compact = value && automatic && onNfcPage();
    promptScrollY = compact ? window.scrollY : null;
    if (value) {
      panel.toggleAttribute('data-nfc-prompt', compact);
      link.lastChild.textContent = compact ? 'Customise NFC' : 'Chat With Us';
      link.setAttribute('aria-label', compact ? 'Customise NFC on WhatsApp' : 'Chat With Us on WhatsApp');
    }
    if (value && onNfcPage()) {
      const key = nfcPageKey();
      nfcShown.add(key);
      try { sessionStorage.setItem(nfcPromptKey, JSON.stringify([...new Set([...shownNfcPages(),key])].slice(-100))); } catch { /* Memory only. */ }
    } else if (value && !shown) {
      shown = true;
      try { sessionStorage.setItem(promptKey, '1'); } catch { /* Memory only. */ }
    }
    clearTimeout(show);
    automaticPrompt = value && automatic;
    expanded = value;
    sync();
  }
  function visit(event) {
    const page = location.pathname + location.hash + (onNfcPage() ? '|nfc' : '');
    // A cached document may still contain an open panel from before dismissal.
    if (route === page && !event?.persisted) { schedule(); return; }
    route = page;
    setExpanded(false);
    updateLink();
    // The STL landing page already leads with a WhatsApp quote. Keep the
    // floating launcher available without covering the preview as React loads.
    if (/^\/stl-files\/?$/i.test(location.pathname)) return;
    if (inlineKitHelp() || document.getElementById('design-request') || location.hash === '#design-request' || document.getElementById('snera-occasion-strip') || sensitive() || privateRoute() || alreadyShown()) return;
    show = setTimeout(() => {
      if (!onNfcPage() && document.querySelector(analyticsChoices)) return;
      if (!alreadyShown() && !host.hidden && !sensitive() && !privateRoute()) setExpanded(true, true);
    }, 1400);
  }
  toggle.addEventListener('click', () => {
    setExpanded(!expanded);
    if (expanded) link.focus({preventScroll:true});
  });
  root.addEventListener('keydown', e => {
    if (e.key === 'Escape' && expanded) {
      setExpanded(false);
      toggle.focus({preventScroll:true});
    }
  });
  link.addEventListener('click', () => {
    updateLink();
    window.dispatchEvent(new Event('snera:whatsapp'));
    setExpanded(false);
  });
  document.body.append(host);
  document.body.setAttribute('data-snera-help', '');
  for (const event of ['snera:help-route','hashchange','popstate','pageshow']) window.addEventListener(event, visit);
  for (const event of ['resize','focusin','focusout']) window.addEventListener(event,schedule,{passive:true});
  // A deliberate tap on the launcher still opens the full help panel.
  window.addEventListener('scroll', () => {
    if (promptScrollY != null && Math.abs(window.scrollY - promptScrollY) > 12) setExpanded(false);
    if (!expanded && document.querySelector(analyticsChoices)) schedule();
  }, { passive: true });
  new MutationObserver(records => {
    if (records.some(r => r.attributeName !== 'style' || r.target.matches('.razorpay-container'))) schedule();
  }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open','class','style','aria-modal']});
  visit();

  // These public documents run outside the React shop. Keep guest links,
  // editor state, order identifiers and form contents out of analytics.
  async function measureDigital() {
    const path = location.pathname;
    if (location.origin !== 'https://snera.in' ||
        !/^\/(?:invitations\/[a-z0-9-]{1,90}\.html|wedding-websites\/[a-z0-9-]{1,70}|wedding-invitation-message|custom-greetings|invitation-samples\/[a-z0-9-]{1,90})$/.test(path)) return;
    const studio = path.startsWith('/invitations/') && path !== '/invitations/weddings.html';
    const preview = /^#(?:design|wedding)\/[a-z0-9-]{1,90}$/;
    const editor = /^#editor\/[a-z0-9-]{1,90}(?:\/media)?$/;
    function publicPage() {
      if (location.pathname !== path || privateRoute() || navigator.globalPrivacyControl || navigator.doNotTrack === '1' ||
          document.querySelector('link[rel="canonical"]')?.href !== 'https://snera.in'+path) return false;
      // The wedding order manager and editor reuse the public gallery URL.
      if (path === '/invitations/weddings.html' && !document.querySelector('#root .choices')) return false;
      // Only public template links and fixed public anchors. Never send a
      // fragment, draft, campaign value, search term, guest token or click ID.
      const hash = location.hash;
      if (hash && hash !== '#designs' && !(path === '/custom-greetings' && ['#occasion-directory','#quote','#samples'].includes(hash)) &&
          !(path.startsWith('/invitation-samples/') && hash === '#sample-wording') &&
          !(studio && (preview.test(hash) || editor.test(hash) ||
            /^#(?:home|templates|category\/(?:[a-zA-Z-]|%20|%26){1,90})$/.test(hash)))) return false;
      for (const [name,value] of new URLSearchParams(location.search)) {
        if (name === 'view' && value === 'gallery') continue;
        if (name === 'occasion' && path === '/custom-greetings' && /^[a-z0-9-]{1,90}$/.test(value)) continue;
        if (!/^(?:utm_(?:source|medium|campaign|content|term)|fbclid|gclid|msclkid|gbraid|wbraid|igsh)$/.test(name)) return false;
      }
      return true;
    }
    function channelForVisit() {
      const params = new URLSearchParams(location.search);
      const source = (params.get('utm_source') || '').toLowerCase();
      const medium = (params.get('utm_medium') || '').toLowerCase();
      const social = /^(?:facebook|fb|instagram|ig|meta|youtube|twitter|pinterest|linkedin|reddit|x)$/.test(source);
      if (params.has('gclid') || params.has('msclkid') || /^(?:cpc|ppc|paid_search|paidsearch)$/.test(medium)) return social ? 'paid_social' : 'paid_search';
      if (/^paid[-_]?social$/.test(medium)) return 'paid_social';
      if (/^(?:paid|ads|display|cpm|sponsored)$/.test(medium)) return social ? 'paid_social' : 'other';
      if (medium === 'email') return 'email';
      if (/^(?:instagram|ig)$/.test(source)) return 'instagram';
      if (/^(?:whatsapp|wa)$/.test(source)) return 'whatsapp';
      if (social || medium === 'social') return 'social';
      if (medium === 'organic' && /^(?:google|bing|duckduckgo|yahoo|ecosia)$/.test(source)) return 'organic_search';
      let host = '';
      try { if (document.referrer) host = new URL(document.referrer).hostname; } catch { /* No source. */ }
      if (/(^|\.)(chatgpt\.com|chat\.openai\.com|gemini\.google\.com|perplexity\.ai|copilot\.microsoft\.com|claude\.ai)$/.test(host)) return 'ai_assistant';
      if (source || medium) return medium === 'referral' ? 'referral' : 'other';
      if (!host || /(^|\.)snera\.in$/.test(host)) return 'direct';
      if (/(^|\.)(google\.(com|co\.in|co\.uk|in)|bing\.com|duckduckgo\.com|search\.yahoo\.com|ecosia\.org)$/.test(host)) return 'organic_search';
      if (/(^|\.)instagram\.com$/.test(host)) return 'instagram';
      if (/(^|\.)(whatsapp\.com|wa\.me)$/.test(host)) return 'whatsapp';
      return /(^|\.)(facebook\.com|youtube\.com|linkedin\.com|reddit\.com|twitter\.com|t\.co|x\.com|pinterest\.com)$/.test(host) ? 'social' : 'referral';
    }
    if (!publicPage()) return;
    const api = 'https://api.snera.in/api';
    const options = {credentials:'omit',referrerPolicy:'no-referrer'};
    // A transient config error must not permanently hide the privacy controls
    // on a public sample. A missing, off or denied config never enables tracking.
    async function readConfig() {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const response = await fetch(api+'/config',{...options,signal:controller.signal});
        if (response.status >= 500) throw new Error('Unavailable configuration');
        return response.ok ? await response.json() : {};
      } finally { clearTimeout(timer); }
    }
    let config;
    try { config = await readConfig(); }
    catch {
      if (!publicPage()) return;
      await new Promise(resolve => setTimeout(resolve, 1500));
      if (!publicPage()) return;
      config = await readConfig();
    }
    if (config?.storeTraffic !== true || !publicPage()) return;
    const prefix = config.growthTracking === true ? 'snera_measurement' : 'snera_traffic';
    const key = prefix+'_v1', sessionKey = prefix+'_tab_v1';
    const id = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),
      n => n.toString(16).padStart(2,'0')).join('');
    // A previous Google choice covered the shop only. Never extend it to
    // samples retroactively or load Google on the invitation service.
    const canOfferGoogle = !path.startsWith('/invitations/');
    const googleAllowed = () => canOfferGoogle && publicPage() &&
      localStorage.getItem(key)==='allow' && localStorage.getItem(key+'_steps')==='yes' &&
      localStorage.getItem(key+'_journey')==='yes' && localStorage.getItem(key+'_digital_google')==='yes' &&
      localStorage.getItem(key+'_google')==='with-source';
    if (canOfferGoogle) {
      let analytics;
      const tagStatus = status => {
        if (!googleAllowed() || !['loaded','failed'].includes(status)) return;
        fetch(api+'/store-traffic/tag-status',{...options,method:'POST',
          headers:{'Content-Type':'application/json'},body:JSON.stringify({consent:true,status})}).catch(()=>{});
      };
      const stopIfNeeded = () => {
        try { if (googleAllowed()) return; } catch { /* Storage disabled. */ }
        analytics?.stopAnalytics();
      };
      window.addEventListener('storage',stopIfNeeded);
      window.addEventListener('hashchange',stopIfNeeded);
      window.addEventListener('pagehide',()=>analytics?.stopAnalytics());
      window.addEventListener('snera:digital-event',e=>{
        if (e.detail?.path!==path || !['visit','preview','customise','whatsapp'].includes(e.detail.kind)) return;
        try {
          if (!googleAllowed()) return;
          const kind = e.detail.kind;
          import('/digital-analytics.js?v=2').then(module=>{
            if (!googleAllowed()) return;
            analytics = module;
            analytics.shopEvent(kind,undefined,true,true,true,googleAllowed,tagStatus);
          }).catch(()=>{ /* Optional analytics never block the gallery. */ });
        } catch { /* No tracking if consent cannot be read. */ }
      });
    }
    function record(kind) {
      try {
        if (!publicPage() || localStorage.getItem(key)!=='allow' || localStorage.getItem(key+'_steps')!=='yes') return;
        if (['preview','customise','hd_review','hd_continue'].includes(kind) && localStorage.getItem(key+'_journey')!=='yes') return;
        const now = Date.now();
        const savedSession = sessionStorage.getItem(sessionKey);
        let session;
        try { session = JSON.parse(savedSession); } catch { /* Replace malformed tab data. */ }
        if (!session || typeof session.id !== 'string' || !/^[a-f0-9]{32}$/.test(session.id) || !Number.isFinite(session.last) ||
            (session.channel !== undefined && !['direct','organic_search','social','instagram','whatsapp','paid_search','paid_social','email','referral','other'].includes(session.channel)) ||
            now-session.last>=1800000 || now<session.last) {
          const channel = channelForVisit();
          session = {id:id(),channel:channel === 'ai_assistant' ? 'referral' : channel,assistant:channel === 'ai_assistant'};
        }
        session.last = now;
        sessionStorage.setItem(sessionKey,JSON.stringify(session));
        window.dispatchEvent(new CustomEvent('snera:digital-event',{detail:{kind,path}}));
        fetch(api+'/store-traffic/events',{...options,method:'POST',keepalive:true,
          headers:{'Content-Type':'application/json'},body:JSON.stringify({
            consent:true,eventId:id(),session:session.id,kind,stl:false,digital:path,channel:session.assistant===true?'ai_assistant':session.channel||'direct'
          })}).catch(()=>{});
        return true;
      } catch { /* Storage and analytics are optional. */ }
    }
    // No choice is preselected. Keep the controls in flow, away from the video.
    const priorChoice = () => localStorage.getItem(key) || localStorage.getItem('snera_measurement_v1') ||
      (config.growthTracking && localStorage.getItem('snera_traffic_v1') === 'decline');
    if (!priorChoice()) {
      const bar = document.createElement('aside');
      bar.setAttribute('aria-label','Optional shop analytics');
      bar.style.cssText='background:#eff3ec;color:#20372b;font:13px/1.35 system-ui;padding:7px 3%;display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:6px 16px';
      bar.innerHTML='<span style="flex:1 1 390px;max-width:790px">Allow 90-day analytics for visits, previews, edits, shopping and enquiry clicks? ' +
        (config.growthTracking?'A temporary tab ID can link these actions to a store order. ':'') +
        (canOfferGoogle?'“Include Google” adds Analytics cookies. ':'') +
        '<a href="/privacy-policy" style="text-decoration:underline;color:inherit">Privacy</a></span>';
      const actions = document.createElement('div');
      actions.style.cssText='display:flex;flex-wrap:wrap;gap:5px;justify-content:center';
      for (const choice of canOfferGoogle ? ['allow','google','decline'] : ['allow','decline']) {
        const b = document.createElement('button');
        b.type='button';
        b.style.cssText='background:white;color:#20372b;border:1px solid #456050;border-radius:8px;padding:6px 8px;min-height:44px;font:500 13px/1.3 system-ui;cursor:pointer';
        b.textContent=choice==='allow'?'SNERA only':choice==='google'?'Include Google':'Decline';
        b.onclick=()=>{
          bar.remove();
          try {
            if (!publicPage() || priorChoice()) return;
            for (const suffix of ['_google','_digital_google','_steps','_journey']) localStorage.removeItem(key+suffix);
            if (choice!=='decline') {
              localStorage.setItem(key+'_steps','yes');
              localStorage.setItem(key+'_journey','yes');
              if (choice==='google') {
                localStorage.setItem(key+'_google','with-source');
                localStorage.setItem(key+'_digital_google','yes');
              }
            }
            localStorage.setItem(key,choice==='decline'?'decline':'allow');
            if (choice!=='decline') record('visit');
          } catch { /* No measurement without a saved choice. */ }
        };
        actions.append(b);
      }
      bar.append(actions);
      document.body.prepend(bar);
      window.addEventListener('hashchange',()=>{if(!publicPage()) bar.remove();});
    }
    record('visit');
    // Count intentional play once per sample, not every resume or buffering
    // event. Nothing is recorded for a catalogue animation or editor autoplay.
    const video = document.querySelector('video');
    if (video) {
      const seen = new Set();
      video.addEventListener('playing',()=>{
        const sample = video.dataset.selected || path;
        if (seen.has(sample)) return;
        if (record('preview')) seen.add(sample);
      });
    }
    window.addEventListener('snera:whatsapp',()=>record('whatsapp'));
    window.addEventListener('click',e=>{
      const button = e.target.closest?.('a,button');
      if (!button || button.disabled || !publicPage()) return;
      // Capture user intent before the studio opens a modal. The account
      // callback can re-click the same button to resume a review.
      if (studio && editor.test(location.hash) && e.isTrusted) {
        if (button.matches('[data-invite-register],#downloadVideo')) return record('hd_review');
        if (button.id === 'confirmRender' && button.textContent.trim() === 'Continue to payment') return record('hd_continue');
      }
      if (button.origin === 'https://wa.me' && button.pathname === '/919407104122') return record('whatsapp');
      if (button.matches('button[data-do="demo"],button[data-preview],#filmPlay[aria-label="Play preview"]') ||
          (button.id === 'playPreview' && button.textContent.includes('Play preview'))) return record('preview');
      if (button.matches('button[data-do="choose"],button[data-do="use"]')) return record('customise');
      // Resolve both #hash and relative or absolute public studio links. A
      // hashchange is not another click, and quote links are not editor opens.
      if (button.origin !== location.origin || !/^\/invitations\/[a-z0-9-]{1,90}\.html$/.test(button.pathname)) return;
      if (button.search && !button.getAttribute('href').startsWith('#')) return;
      if (editor.test(button.hash)) record('customise');
      else if (preview.test(button.hash) || (!button.hash && /^\/invitations\/create-/.test(button.pathname) &&
          (path.startsWith('/invitation-samples/') || path === '/custom-greetings'))) record('preview');
    },true);
  }
  measureDigital().catch(()=>{});
})();

