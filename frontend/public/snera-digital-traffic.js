// Optional SNERA-only measurement on the five public international pages.
// Page-only permission and its identifier never leave memory for browser storage.
(async function (w, d) {
  'use strict';
  const path = w.location.pathname;
  const api = 'https://api.snera.in/api';
  const request = {credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'};
  const idle = 30 * 60 * 1000;
  const channels = ['direct','organic_search','social','instagram','whatsapp','paid_search','paid_social','email','referral','other'];
  const footer = () => d.querySelector('#snd footer');
  function eligible() {
    if (w.self !== w.top || w.location.origin !== 'https://snera.in' || w.location.pathname !== path ||
        !/^\/digital\/(stl-kit|custom-stl|invitations|greetings|wedding-websites)$/.test(path) ||
        d.documentElement.getAttribute('data-snera-digital') !== path.slice(9) ||
        d.querySelector('link[rel="canonical"]')?.href !== 'https://snera.in'+path ||
        !d.querySelector('#snd button.snd-search') || !footer() ||
        w.navigator.globalPrivacyControl || [w.navigator.doNotTrack,w.doNotTrack,w.navigator.msDoNotTrack].some(x=>x==='1'||x===1||x==='yes') ||
        (!['','#snd-content','#customer-print','#kit-previews','#digital-catalogue'].includes(w.location.hash) &&
          (!/^#answer-[a-z0-9-]+$/.test(w.location.hash) ||
           !d.getElementById(w.location.hash.slice(1))?.matches('#snd main details[id]')))) return false;
    for (const key of new URLSearchParams(w.location.search).keys()) {
      if (!/^(?:market|utm_(source|medium|campaign|content|term)|fbclid|gclid|msclkid|gbraid|wbraid|igsh)$/.test(key)) return false;
    }
    return true;
  }
  function id() {
    return Array.from(w.crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
  }
  function channel() {
    const params = new URLSearchParams(w.location.search);
    const source = (params.get('utm_source')||'').toLowerCase();
    const medium = (params.get('utm_medium')||'').toLowerCase();
    const social = /^(facebook|fb|instagram|ig|meta|youtube|twitter|pinterest|linkedin|reddit|x)$/.test(source);
    if (params.has('gclid') || params.has('msclkid') || /^(cpc|ppc|paid_search|paidsearch)$/.test(medium)) return social?'paid_social':'paid_search';
    if (/^paid[-_]?social$/.test(medium)) return 'paid_social';
    if (/^(paid|ads|display|cpm|sponsored)$/.test(medium)) return social?'paid_social':'other';
    if (medium==='email') return 'email';
    if (/^(instagram|ig)$/.test(source)) return 'instagram';
    if (/^(whatsapp|wa)$/.test(source)) return 'whatsapp';
    if (social || medium==='social') return 'social';
    if (medium==='organic' && /^(google|bing|duckduckgo|yahoo|ecosia)$/.test(source)) return 'organic_search';
    let host='';
    try { if (d.referrer) host=new URL(d.referrer).hostname; } catch { /* no referrer */ }
    if (/(^|\.)(chatgpt\.com|chat\.openai\.com|gemini\.google\.com|perplexity\.ai|copilot\.microsoft\.com|claude\.ai)$/.test(host)) return 'ai_assistant';
    if (source || medium) return medium==='referral'?'referral':'other';
    if (!host || /(^|\.)snera\.in$/.test(host)) return 'direct';
    if (/(^|\.)(google\.(com|co\.in|co\.uk|in)|bing\.com|duckduckgo\.com|search\.yahoo\.com|ecosia\.org)$/.test(host)) return 'organic_search';
    if (/(^|\.)instagram\.com$/.test(host)) return 'instagram';
    if (/(^|\.)(whatsapp\.com|wa\.me)$/.test(host)) return 'whatsapp';
    return /(^|\.)(facebook\.com|youtube\.com|linkedin\.com|reddit\.com|twitter\.com|t\.co|x\.com|pinterest\.com)$/.test(host)?'social':'referral';
  }

  const get = key=>w.localStorage.getItem(key);
  const declined = ()=>['snera_traffic_v1','snera_measurement_v1'].some(k=>get(k)==='decline');
  if (!eligible() || declined()) return;
  const response = await fetch(api+'/config',request);
  const config = response.ok && await response.json();
  if (config?.storeTraffic!==true || typeof config.growthTracking!=='boolean' || !eligible() || declined()) return;
  const prefix = config.growthTracking ? 'snera_measurement' : 'snera_traffic';
  const key = prefix+'_v1';
  const fresh = ()=>!get('snera_traffic_v1') && !get('snera_measurement_v1');
  // An old "allow" alone has no expiry date. Require the current steps choice
  // and a live tab session. Never refresh or create the store's session here.
  function existing() {
    if (declined() || get(key)!=='allow' || get(key+'_steps')!=='yes' ||
        get(key+'_google') || get(key+'_digital_google')) return;
    const s=JSON.parse(w.sessionStorage.getItem(prefix+'_tab_v1'));
    if (!s || typeof s.id!=='string' || !/^[a-f0-9]{32}$/.test(s.id) ||
        !Number.isSafeInteger(s.last) || s.last<=0 || Date.now()<s.last || Date.now()-s.last>=idle ||
        (s.channel!==undefined && !channels.includes(s.channel)) ||
        (s.assistant!==undefined && typeof s.assistant!=='boolean')) return;
    return s;
  }
  let session, priorId, expiry;
  const pending = new Set();
  const controls = d.createElement('details');
  controls.style.cssText='max-width:40rem;margin:1rem auto 0';
  const label = d.createElement('summary');
  const description = d.createElement('p');
  description.textContent='SNERA can count visits to this product page and clicks on its WhatsApp quote button. We use a temporary ID and a traffic source such as search or social media. We don’t track your country, searches or messages, or use Google Analytics here. Records expire after 90 days. Permission for this page ends when you leave or after 30 minutes of inactivity.';
  const action = d.createElement('button');
  action.type='button';
  action.style.cssText='min-height:44px;padding:8px 16px;background:#fff;border:1px solid #164933;border-radius:9px';
  controls.append(label,description,action);
  function update() {
    label.textContent='Optional analytics on this page · '+(session?'On':'Off');
    action.textContent=session?'Turn off for this page':'Allow on this page';
    if (eligible() && (session || fresh())) {
      if (controls.parentNode!==footer()) footer().append(controls);
    } else controls.remove();
  }
  function stop() {
    session=undefined;
    clearTimeout(expiry);
    for (const controller of pending) controller.abort();
    pending.clear();
    try { update(); } catch { controls.remove(); }
  }
  function record(kind) {
    try {
      if (!session) return;
      const now=Date.now();
      const source=priorId && existing();
      if (!eligible() || now<session.last || now-session.last>=idle ||
          (priorId ? source?.id!==priorId : !fresh())) return stop();
      session.last=now;
      clearTimeout(expiry);
      expiry=setTimeout(stop,priorId ? idle-(now-source.last) : idle);
      const controller=new AbortController();
      pending.add(controller);
      fetch(api+'/store-traffic/events',{...request,method:'POST',keepalive:true,signal:controller.signal,
        headers:{'Content-Type':'application/json'},body:JSON.stringify({
          consent:true,eventId:id(),session:session.id,kind,stl:false,digital:path,channel:session.channel
        })}).catch(()=>{}).finally(()=>pending.delete(controller));
    } catch { stop(); }
  }
  action.onclick=e=>{
    if (!e.isTrusted) return;
    if (session) return stop();
    try {
      if (!eligible() || !fresh()) return;
      priorId=undefined;
      session={id:id(),channel:channel(),last:Date.now()};
      update();
      record('visit');
    } catch { stop(); }
  };
  // Only real clicks on a catalogue quote count. Never inspect the draft.
  d.addEventListener('click',e=>{
    if (!e.isTrusted || !session) return;
    const link=e.target.closest?.('#snd a.snd-quote');
    if (link?.origin==='https://wa.me' && link.pathname==='/919407104122') record('whatsapp');
  },true);
  w.addEventListener('storage',e=>{
    if (!e.key || /^snera_(traffic|measurement)_v1/.test(e.key)) stop();
  });
  w.addEventListener('pagehide',stop);
  // Switching digital markets replaces the footer, but must not count a new visit.
  new MutationObserver(()=>{try { update(); } catch { stop(); }}).observe(d.body,{childList:true});
  const active=existing();
  if (active) {
    priorId=active.id;
    // A growth ID can be attached to an order. Never reuse it here.
    session={id:config.growthTracking?id():active.id,last:active.last,
      channel:active.assistant?'ai_assistant':active.channel||'direct'};
  }
  update();
  record('visit');
})(window,document).catch(()=>{ /* Optional measurement must never interrupt shopping. */ });
