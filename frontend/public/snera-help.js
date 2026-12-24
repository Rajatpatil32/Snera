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
  let route, show, frame, expanded = false;
  const overlays = '.cart-drw.open,.snera-chat-panel,dialog[open],#modalRoot:not(:empty),#mainnav.open,#snera-phone-menu,#snera-gift-menu,.razorpay-container,[aria-modal="true"]';
  const visible = el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
  const privateRoute = () => /^\/(?:admin|api|_shell\.html)(?:\/|$)/i.test(location.pathname) ||
    (location.pathname.startsWith('/invitations/') && (new URLSearchParams(location.search).has('invite') ||
      /^#\/?(?:admin|orders?|projects?|account|reset|login|register|payment)(?:[/?]|$)/i.test(location.hash) ||
      /\/(?:guest|celebrate)\.html$/i.test(location.pathname)));
  // Static invitation pages share this script with the store. Do not read
  // invitation names, private query values or editor state into a draft.
  function campaign() {
    const path = location.pathname;
    const now = Date.now();
    const festive = now >= Date.parse('2026-12-24T00:00:00+05:30') && now < Date.parse('2027-01-08T00:00:00+05:30');
    const season = !festive ? 'Personalised' : now < Date.parse('2026-12-26T00:00:00+05:30') ? 'Christmas & New Year 2027' : 'New Year 2027';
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
      strip.innerHTML = '<span></span><a href="/custom-greetings" target="_blank" rel="noopener noreferrer" style="color:#ffe4a7;text-decoration:underline;text-underline-offset:3px;font-weight:650;padding:5px 0">Request a custom design ↗</a>';
      header.after(strip);
    }
    const occasion = /wedding|engagement|haldi|mehndi|save-the-date/.test(path) ? 'wedding'
      : /birthday/.test(path) ? 'birthday' : '';
    const action = strip.querySelector('a');
    if (occasion) action.href = '/custom-greetings?occasion=' + occasion;
    const title = strip.querySelector('span');
    const text = '✦ ' + season + ' greetings & invitations';
    if (title.textContent !== text) title.textContent = text;
  }
  const kind = document.getElementById('greeting-kind');
  if (kind && document.getElementById('greeting-wa')) {
    const preset = new URLSearchParams(location.search).get('occasion');
    if (['birthday','wedding','custom','newyear','christmas','party','business','memories','occasion'].includes(preset)) kind.value = preset;
    const prepare = () => {
      const choice = kind.selectedOptions[0];
      if (!choice) return;
      const draft = 'Hi SNERA! I’m interested in ' + choice.textContent + '. Could you share design options, pricing and delivery time?';
      document.getElementById('greeting-wa').href = 'https://wa.me/919009651839?text=' + encodeURIComponent(draft);
      document.getElementById('greeting-request').href = '/contact?greeting=' + encodeURIComponent(choice.value) + '#design-request';
    };
    kind.addEventListener('change',prepare);
    window.addEventListener('pageshow',prepare);
    prepare();
  }
  if (kind || /^\/(invitations\/|wedding-websites\/|wedding-invitation-message)/.test(location.pathname)) {
    campaign();
    for (const event of ['pageshow','hashchange','popstate']) window.addEventListener(event,campaign);
    setInterval(campaign,60000);
  }
  // The dedicated page already has both enquiry choices in its main card.
  if (kind) return;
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
      : 'Tell us what’s on your mind. Let’s bring your idea to life.';
  }


  function sync() {
    frame = null;
    host.hidden = privateRoute() || Array.from(document.querySelectorAll(overlays)).some(visible) ||
      !!document.activeElement?.matches('textarea,input,select,[contenteditable="true"]');
    if (host.hidden) return;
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
  let shown = false;
  function alreadyShown() {
    try { return shown || sessionStorage.getItem(promptKey) === '1'; }
    catch { return shown; }
  }
  function setExpanded(value) {
    if (value && !shown) {
      shown = true;
      try { sessionStorage.setItem(promptKey, '1'); } catch { /* Memory only. */ }
    }
    clearTimeout(show);
    expanded = value;
    sync();
  }
  function visit(event) {
    const page = location.pathname + location.hash;
    // A cached document may still contain an open panel from before dismissal.
    if (route === page && !event?.persisted) { schedule(); return; }
    route = page;
    setExpanded(false);
    updateLink();
    if (document.getElementById('design-request') || location.hash === '#design-request' || document.getElementById('snera-occasion-strip') || sensitive() || privateRoute() || alreadyShown()) return;
    show = setTimeout(() => {
      if (!alreadyShown() && !host.hidden && !sensitive() && !privateRoute()) setExpanded(true);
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
  new MutationObserver(records => {
    if (records.some(r => r.attributeName !== 'style' || r.target.matches('.razorpay-container'))) schedule();
  }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open','class','style','aria-modal']});
  visit();

  // These public documents run outside the React shop. Keep guest links,
  // editor state, order identifiers and form contents out of analytics.
  async function measureDigital() {
    const path = location.pathname;
    if (!/^\/(?:invitations\/[a-z0-9-]+\.html|wedding-websites\/[a-z0-9-]+|wedding-invitation-message)$/.test(path)) return;
    const publicPage = () => location.pathname===path && !privateRoute() && !navigator.globalPrivacyControl && navigator.doNotTrack !== '1' &&
      (!location.search || location.search==='?view=gallery') && (!location.hash || location.hash === '#designs') &&
      document.querySelector('link[rel="canonical"]')?.href === 'https://snera.in'+path;
    if (!publicPage()) return;
    const api = 'https://api.snera.in/api';
    const options = {credentials:'omit',referrerPolicy:'no-referrer'};
    const config = await fetch(api+'/config',{...options,signal:AbortSignal.timeout(5000)}).then(r=>r.json());
    if (config.storeTraffic !== true || !publicPage()) return;
    const prefix = config.growthTracking === true ? 'snera_measurement' : 'snera_traffic';
    const key = prefix+'_v1', sessionKey = prefix+'_tab_v1';
    const id = () => crypto.randomUUID().replaceAll('-','');
    function record(kind) {
      try {
        if (!publicPage() || localStorage.getItem(key)!=='allow' || localStorage.getItem(key+'_steps')!=='yes') return;
        if (['preview','customise'].includes(kind) && localStorage.getItem(key+'_journey')!=='yes') return;
        const now = Date.now();
        let session = JSON.parse(sessionStorage.getItem(sessionKey)||'null');
        if (!session || !/^[a-f0-9]{32}$/.test(session.id) || !Number.isFinite(session.last) ||
            now-session.last>=1800000 || now<session.last) {
          const source = document.referrer && new URL(document.referrer).hostname;
          const channel = !source || source===location.hostname ? 'direct' :
            /(^|\.)(google\.(com|co\.in)|bing\.com|duckduckgo\.com)$/.test(source) ? 'organic_search' : 'referral';
          const assistant = /(^|\.)(chatgpt\.com|chat\.openai\.com|gemini\.google\.com|perplexity\.ai|copilot\.microsoft\.com|claude\.ai)$/.test(source);
          session = {id:id(),channel,assistant};
        }
        session.last = now;
        sessionStorage.setItem(sessionKey,JSON.stringify(session));
        fetch(api+'/store-traffic/events',{...options,method:'POST',keepalive:true,
          headers:{'Content-Type':'application/json'},body:JSON.stringify({
            consent:true,eventId:id(),session:session.id,kind,stl:false,digital:path,channel:session.assistant?'ai_assistant':session.channel||'direct'
          })}).catch(()=>{});
      } catch { /* Storage and analytics are optional. */ }
    }
    // First-time studio visitors can opt in without going through the shop.
    // Do not expand an older choice or enrol anyone in Google Analytics.
    if (!config.growthTracking && !localStorage.getItem(key) && !localStorage.getItem('snera_measurement_v1')) {
      const bar = document.createElement('aside');
      bar.setAttribute('aria-label','Optional shop analytics');
      bar.style.cssText='background:#eff3ec;color:#20372b;font:14px/1.5 system-ui;padding:12px 5%;display:flex;align-items:center;flex-wrap:wrap;gap:10px';
      bar.innerHTML='<span style="flex:1 1 360px">May SNERA measure traffic sources, page views, invitation preview and customise clicks, shopping and checkout steps, enquiries and WhatsApp clicks for 90 days? No chat or form contents. <a href="/privacy-policy" style="text-decoration:underline;color:inherit">Privacy settings</a></span>';
      for (const choice of ['allow','decline']) {
        const b = document.createElement('button');
        b.type='button';
        b.style.cssText='background:white;color:#20372b;border:1px solid #456050;border-radius:8px;padding:10px 14px';
        b.textContent=choice==='allow'?'SNERA only':'Decline';
        b.onclick=()=>{
          bar.remove();
          try {
            if (!publicPage() || localStorage.getItem(key)) return;
            localStorage.removeItem(key+'_google');
            localStorage.removeItem(key+'_steps');
            localStorage.removeItem(key+'_journey');
            if (choice==='allow') {
              localStorage.setItem(key+'_steps','yes');
              localStorage.setItem(key+'_journey','yes');
            }
            localStorage.setItem(key,choice);
            if (choice==='allow') record('visit');
          } catch { /* No measurement without a saved choice. */ }
        };
        bar.append(b);
      }
      document.body.prepend(bar);
      window.addEventListener('hashchange',()=>{if(!publicPage()) bar.remove();});
    }
    record('visit');
    window.addEventListener('snera:whatsapp',()=>record('whatsapp'));
    window.addEventListener('click',e=>{
      const button = e.target.closest?.('a,button');
      if (!button) return;
      if (button.matches('a[href^="https://wa.me/"]')) record('whatsapp');
      else if (button.matches('a[href^="index.html#design/"],a[href^="index.html#wedding/"],button[data-do="demo"]')) record('preview');
      else if (button.matches('a[href^="index.html#editor/"],button[data-do="choose"],button[data-do="use"]')) record('customise');
    },true);
  }
  measureDigital().catch(()=>{});
})();

// Public greeting samples. The artwork and names are fixed, never customer data.
(() => {
  const box = document.getElementById('samples');
  const kind = document.getElementById('greeting-kind');
  if (!box || !kind || !box.querySelector('#scene')) return;
  const scene = box.querySelector('#scene'), play = box.querySelector('#play');
  const progress = box.querySelector('progress');
  const buttons = [...box.querySelectorAll('[data-style]')];
  const styles = {
    snow: ['Christmas · Snowfall', '#071f37','#386484', [
      ['FROM THE MEHRAS','Merry Christmas','With love from Indore'],
      ['OUR WISH FOR YOU','A little more time','for long dinners and longer stories.'],
      ['WITH LOVE','Aarav & Mira','Christmas  •  25 December 2026']]],
    gold: ['New Year · Golden sky','#100d24','#563255', [
      ['HAPPY NEW YEAR','2027','A fresh chapter begins'],
      ['TO OUR FRIENDS','Here’s to more','midnight calls and unplanned trips.'],
      ['HAPPY NEW YEAR','With love','Anaya, Kabir & family']]],
    disco: ['Party · Midnight club','#200d39','#8a244c', [
      ['31 DECEMBER 2026','Midnight Club','A New Year’s Eve invitation'],
      ['JOIN US AT 8 PM','The Rooftop','Rose House  •  Indore'],
      ['DRESS IN BLACK & GOLD','See you at midnight','RSVP to Noor by 29 December']]]
  };
  for (const [value,[title]] of Object.entries(styles)) kind.add(new Option(title+' sample',value));
  const many = (n,fn) => Array.from({length:n},(_,i)=>fn(i)).join('');
  const pine = (x,y,s) => `<g transform="translate(${x} ${y}) scale(${s})"><path fill="#082d34" d="M0 0l-30 70h12l-26 45h88L18 70h12Z"/><path fill="#e4f8ff" d="M0 0l-25 58 25-13 25 13Z M-17 71l-22 35 39-20 39 20-22-35L0 60Z"/></g>`;
  const house = (x,y,s) => `<g transform="translate(${x} ${y}) scale(${s})"><path fill="#a14630" d="M0 0l42-36L84 0v45H0Z"/><path fill="none" stroke="#fff8ed" stroke-width="10" d="M-7 3l49-44L91 3"/><path fill="#ffcf74" d="M12 9h15v18H12zM54 9h15v18H54zM35 20h10v25H35z"/></g>`;
  const village = `<circle cx="492" cy="68" r="32" fill="#fff1cc"/><g transform="translate(0 42)"><path fill="#8cb6cc" d="M0 290Q150 348 316 306T640 302V420H0Z"/>${house(160,326,.82)}${house(254,305,1.35)}${house(393,328,.75)}${pine(97,207,1.4)}${pine(482,268,.9)}${pine(551,188,1.55)}<path fill="#ebfaff" d="M0 354Q170 330 318 368T640 327V420H0Z"/>${pine(42,245,1.55)}${pine(600,283,1.2)}</g>`;
  const skyline = many(32,i=> {
    const y=286+(i*47)%89;
    return `<rect x="${20*i}" y="${y}" width="21" height="145" fill="#120d21"/>${many(8,j=>`<rect x="${20*i+4+j%2*8}" y="${y+8+Math.floor(j/2)*12}" width="4" height="5" fill="#ffc47c" opacity="${.16+(i*j%8)/10}"/>`)}`;
  });
  const fireworks = [[92,84],[537,100],[366,47],[184,326],[494,331]].map(([x,y],i)=>
    `<g transform="translate(${x} ${y})"><g class="burst" stroke="${i%2?'#ffaab1':'#ffdc88'}" stroke-linecap="round">${many(36,j=>`<path transform="rotate(${10*j})" stroke-width="${j%2+1}" d="M0 23V${j%2?55:77}m0 7v1"/>`)}</g></g>`).join('');
  const disco = `<path stroke="#fbe6ce" d="M320 0V29"/><circle cx="320" cy="65" r="42" fill="#49154a"/><clipPath id="mirror"><circle cx="320" cy="65" r="41"/></clipPath><g clip-path="url(#mirror)">${many(100,i=>`<rect x="${276+i%10*9}" y="${21+Math.floor(i/10)*9}" width="8" height="8" fill="${['#fed3ec','#e494cc','#b889dc','#fff8ed','#864eae'][(i*i+Math.floor(i/10)*3)%5]}"/>`)}</g>${many(19,i=>`<path fill="none" stroke="#ee9fc2" stroke-opacity=".45" d="M0 ${307+i*7}Q320 ${460-i*10} 640 ${307+i*7}"/>`)}`;
  let active,elapsed=0,started=0,frame=null;
  function draw(ms) {
    progress.value=ms;
    const index=Math.min(2,Math.floor(ms/4000)), part=ms-index*4000;
    const fade=Math.min(1,index?part/500:1,index===2?1:(4000-part)/500);
    const words=styles[active][3][index];
    scene.querySelectorAll('text').forEach((node,i)=>{
      if(node.textContent!==words[i]){
        node.textContent=words[i];
        if(i===1)node.setAttribute('font-size',words[i]==='2027'?88:62);
      }
      node.setAttribute('opacity',fade);
      node.setAttribute('transform',`translate(0 ${(1-fade)*16})`);
    });
    scene.querySelectorAll('.burst').forEach((node,i)=>{
      const phase=((ms+700+i*743)%2900)/2900;
      node.setAttribute('transform',`scale(${Math.sqrt(phase)*1.18})`);
      node.setAttribute('opacity',Math.sin(Math.PI*phase));
    });
    scene.querySelectorAll('.drift').forEach((node,i)=>{
      const y=(i*61+ms*(.021+i%4*.009))%440-10;
      node.setAttribute('transform',`translate(${i*137%640+10*Math.sin(i+ms/1300)} ${y}) rotate(${ms/13+i})`);
    });
  }
  function stop(){
    cancelAnimationFrame(frame); frame=null;
    play.textContent=elapsed>=12000?'↻ Replay':elapsed?'▶ Resume':'▶ Play 12s';
  }
  function tick(time){
    elapsed=Math.max(0,Math.min(12000,time-started));
    draw(elapsed);
    if(elapsed>=12000)stop(); else frame=requestAnimationFrame(tick);
  }
  function show(style){
    active=style; elapsed=0; stop();
    const [title,top,bottom,lines]=styles[style];
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.style===style)));
    scene.setAttribute('aria-label',title+' sample. '+lines.flat().join('. '));
    scene.innerHTML=`<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs>
      <rect width="640" height="420" fill="url(#sky)"/>
      ${many(90,i=>`<circle cx="${(i*271)%635}" cy="${i*i*13%414}" r="${i%3*.5+.55}" fill="#fff1b4" opacity=".65"/>`)}
      ${style==='snow'?village:style==='gold'?fireworks+skyline:disco}
      ${many(64,i=>style==='disco'?`<rect class="drift" width="4" height="10" fill="${i%2?'#fcd381':'#ef89d1'}" opacity=".7"/>`:`<circle class="drift" r="${1+i%3}" fill="${style==='gold'?'#ffca78':'white'}" opacity=".55"/>`)}
      <rect x="13" y="13" width="614" height="394" fill="none" stroke="#ffe3a9" stroke-opacity=".5" rx="14"/>
      <g transform="translate(0 ${style==='snow'?-18:0})" text-anchor="middle" fill="#fff7df" style="text-shadow:0 2px 8px #170d26">
      <text x="320" y="146" font-family="sans-serif" font-size="19" letter-spacing="4" fill="#ffe0a4"/>
      <text x="320" y="222" font-family="Georgia,serif" font-size="62" font-style="italic"/>
      <text x="320" y="272" font-family="Georgia,serif" font-size="28"/></g>`;
    draw(0);
  }
  play.onclick=()=>{
    if(frame!==null)return stop();
    if(elapsed>=12000)elapsed=0;
    started=performance.now()-elapsed;
    play.textContent='Ⅱ Pause'; frame=requestAnimationFrame(tick);
  };
  buttons.forEach(b=>b.onclick=()=>show(b.dataset.style));
  box.querySelector('#choose').onclick=()=>{
    kind.value=active;
    kind.dispatchEvent(new Event('change',{bubbles:true}));
    kind.focus();
    kind.scrollIntoView({block:'center'});
  };
  function sync(){
    const match=({christmas:'snow',newyear:'gold',party:'disco',snow:'snow',gold:'gold',disco:'disco'})[kind.value];
    if(match && match!==active)show(match);
  }
  kind.addEventListener('change',sync);
  window.addEventListener('pageshow',sync);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
  show(Date.now()<Date.parse('2026-12-26T00:00:00+05:30')?'snow':'gold');
  sync(); box.hidden=false;
})();
