// First-party storefront preference. Never use this hint to authorise a payment or a download.
(function (w, d) {
  'use strict';
  if (w.SneraMarket) return;
  const loc = w.location;
  const key = 'snera_market_v1';
  const markets = { IN:'India', US:'United States', CA:'Canada', WORLD:'Worldwide' };
  const domestic = {
    'chalisa-cube':'/stl-files/hanuman-chalisa-photo-cube',
    'stl-kit':'/stl-files/hanuman-chalisa-mini-book',
    'custom-stl':'/stl-files',
    invitations:'/invitations/',
    greetings:'/custom-greetings',
    'wedding-websites':'/invitations/weddings.html'
  };
  const known = code => typeof code === 'string' && Object.prototype.hasOwnProperty.call(markets, code);
  const digital = d.documentElement.getAttribute('data-snera-digital');
  const url = slug => '/digital/' + slug;
  const params = () => new URLSearchParams(loc.search);
  function saved(area) {
    try {
      const code = w[area].getItem(key);
      if (known(code)) return code;
    } catch (_) { /* Storage may be disabled. */ }
    return '';
  }
  function store(area, code) {
    try {
      w[area].setItem(key, code);
      return saved(area) === code;
    } catch (_) { return false; }
  }
  // A shared preference only seeds new tabs. Switching elsewhere should never
  // tear down an active checkout, invitation editor or quote in this tab.
  const tab = saved('sessionStorage');
  let selection = tab || saved('localStorage');
  let temporary = !tab && !!selection && !store('sessionStorage', selection);
  function remember(code) {
    selection = code;
    // If the tab cannot persist the choice, carry it on safe catalogue links.
    temporary = !store('sessionStorage', code);
    store('localStorage', code);
  }
  function device() {
    let zone = '';
    try { zone = w.Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (_) {}
    if (/^Asia\/(Kolkata|Calcutta)$/.test(zone)) return 'IN';
    if (/^(Canada\/|America\/(Toronto|Montreal|Vancouver|Halifax|Winnipeg|Edmonton|St_Johns|Regina|Iqaluit|Dawson|Dawson_Creek|Whitehorse|Moncton|Thunder_Bay|Glace_Bay|Atikokan|Fort_Nelson|Goose_Bay|Inuvik|Swift_Current|Rankin_Inlet|Resolute|Cambridge_Bay|Creston|Blanc-Sablon|Yellowknife)$)/.test(zone)) return 'CA';
    if (/^(US\/|Pacific\/Honolulu$|America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Detroit|Anchorage|Adak|Boise|Juneau|Nome|Sitka|Metlakatla|Yakutat|Menominee|Indianapolis|Louisville|Indiana\/.+|Kentucky\/.+|North_Dakota\/.+)$)/.test(zone)) return 'US';
    // UTC and fixed offsets identify no country. Ask instead of displacing an India URL.
    return zone && zone.includes('/') && !zone.startsWith('Etc/') ? 'WORLD' : '';
  }
  const hint = device();
  const country = () => selection || hint;
  let lastQuery;
  function applyMarketQuery() {
    if (lastQuery === loc.search) return;
    lastQuery = loc.search;
    const query = params();
    const requested = query.get('market');
    if (!known(requested)) return;
    remember(requested);
    if (temporary || !w.history || !w.history.replaceState) return;
    // Leave unrelated query fields byte-for-byte intact, including signed links.
    const search = loc.search.slice(1).split('&').filter(pair=>!new URLSearchParams(pair).has('market')).join('&');
    try { w.history.replaceState(w.history.state,'',loc.pathname + (search ? '?' + search : '') + loc.hash); } catch (_) {}
    lastQuery = loc.search;
  }
  const path = () => loc.pathname.toLowerCase().replace(/\.html$/,'').replace(/\/+$/,'') || '/';
  function item(p) {
    if (p === domestic['chalisa-cube'] || p === '/product/jai-shri-ram-hanuman-folding-photo-cube-keychain') return 'chalisa-cube';
    if (/^\/(wedding-websites|invitations\/weddings)(\/|$)/.test(p)) return 'wedding-websites';
    if (/^\/(custom-greetings|invitation-samples)(\/|$)/.test(p)) return 'greetings';
    if (/^\/(invitations|invitation-guides|wedding-invitation-message|product\/personalized-video-invitation|collection\/digital-video-invitations)(\/|$)/.test(p)) return 'invitations';
    if (/^\/stl-files(\/|$)/.test(p) && p !== domestic['stl-kit']) return 'custom-stl';
    return 'stl-kit';
  }
  function recent(value) {
    const age = Date.now() - value;
    return Number.isSafeInteger(value) && age >= 0 && age < 7 * 86400000;
  }
  function recovery(p) {
    if (/^\/(admin|track-order|order-success)(\/|$)/.test(p)) return true;
    if (/^\/invitations(\/|$)/.test(p)) {
      return /^\/invitations\/wedding\/(guest|celebrate)(\/|$)/.test(p) ||
        ['invite','guest','token','order','payment','project'].some(name=>params().has(name)) ||
        /^#\/?(orders|account|admin|reset|projects?|guest|payment|preview|checkout|share)(\/|\?|$)/i.test(loc.hash) ||
        /^#editor\/[^/]+\/project(\/|$)/.test(loc.hash);
    }
    try {
      if (p === '/checkout') {
        const row = JSON.parse(w.sessionStorage.getItem('snera_pending_store_order_v1'));
        return !!row && /^SNR\d{5,16}$/.test(row.number) && recent(row.at);
      }
      if (p === domestic['chalisa-cube']) {
        const row = JSON.parse(w.sessionStorage.getItem('snera_cube_v3_stl_v1'));
        return !!row && /^[a-f0-9]{64}$/.test(row.token) && row.licence==='personal' && recent(row.created) &&
          /^STL-[A-F0-9]{24}$/.test(row.reference || '');
      }
      if (p === '/stl-files/gravity-phone-holder-v2') {
        const row = JSON.parse(w.sessionStorage.getItem('snera_gravity_v2_stl_v1'));
        return !!row && /^[a-f0-9]{64}$/.test(row.token) && row.licence==='personal' && recent(row.created) &&
          /^STL-[A-F0-9]{24}$/.test(row.reference || '');
      }
      if (p === domestic['stl-kit'] || p === '/stl-files') {
        const row = JSON.parse(w.sessionStorage.getItem('snera_chalisa_stl_v1'));
        return !!row && /^[a-f0-9]{64}$/.test(row.token) &&
          ['personal','commercial-print'].includes(row.licence) && recent(row.created) &&
          (!row.reference || /^STL-[A-F0-9]{24}$/.test(row.reference));
      }
    } catch (_) { /* Missing recovery state */ }
    return false;
  }
  let dailyIndia;
  const dailyPage=p=>/^\/stl-files\/daily-use(?:-[a-z0-9-]+)?$/.test(p);
  function setMarket(code) {
    if (!known(code)) return;
    remember(code);
    const slug = digital || item(path());
    const suffix = temporary ? '?market=' + code : '';
    // Keep the current design and re-render its regional enquiry options.
    if (!digital && dailyPage(path())) {
      loc.assign(path() + suffix);
      return;
    }
    if (code === 'IN') {
      if (digital) loc.assign(domestic[slug] + suffix);
      else {
        const picker = d.getElementById('snera-pick-region');
        if (picker) picker.remove();
        d.documentElement.style.visibility = '';
      }
    } else if (digital && !temporary) {
      show(code);
    } else {
      loc.assign(url(slug) + suffix);
    }
  }
  let shown = '';
  function show(code) {
    if (!w.SneraDigital || !digital || !d.body) return;
    const market = code && code !== 'IN' ? code : 'WORLD';
    if (shown === market) return;
    const link = slug => url(slug) + (temporary ? '?market=' + market : '');
    w.SneraDigital.render({slug:digital,market,url:link,homeUrl:link('stl-kit'),setMarket});
    shown = market;
  }
  function choose() {
    if (!d.body || d.getElementById('snera-pick-region') || country() || recovery(path())) return;
    const box = d.createElement('dialog');
    box.id = 'snera-pick-region';
    box.setAttribute('aria-labelledby','snera-pick-title');
    box.style.cssText = 'width:min(92vw,420px);max-width:92vw;padding:25px;box-sizing:border-box;border:1px solid #ded8c9;border-radius:18px;margin:auto;background:#fffdf7;color:#163d30;text-align:center;font:16px/1.5 system-ui,sans-serif;box-shadow:0 12px 65px #0d281e40';
    box.innerHTML = '<style>#snera-pick-region::backdrop{background:#f7f4eb}#snera-pick-region button{display:block;margin:8px auto;width:100%;min-height:46px;background:#164933;color:#fff;border:0;border-radius:9px;cursor:pointer;font:600 16px system-ui,sans-serif}</style><strong style="letter-spacing:3px">SNERA</strong><h2 id="snera-pick-title" style="font:26px/1.2 Georgia,serif;margin:16px auto">Where are you shopping from?</h2><p style="margin:12px 0 20px">Outside India, explore digital products and get prices on WhatsApp.</p>';
    for (const [code,title] of Object.entries(markets)) {
      const button = d.createElement('button');
      button.textContent = title;
      button.onclick = () => setMarket(code);
      box.appendChild(button);
    }
    box.addEventListener('cancel',e=>e.preventDefault());
    d.body.appendChild(box);
    if (box.showModal) box.showModal();
    else { box.open = true; box.style.position='fixed'; box.style.inset='0'; box.style.zIndex='2147483647'; }
  }
  let pending = '';
  function redirect(target) {
    if (pending === target) return;
    pending = target;
    d.documentElement.style.visibility = 'hidden';
    loc.replace(target);
    w.setTimeout(()=>{
      if (pending !== target) return;
      pending = '';
      d.documentElement.style.visibility = '';
    }, 8000);
  }
  function check() {
    applyMarketQuery();
    const code = country(), p = path();
    if (digital) {
      if (code === 'IN') redirect(domestic[digital] + (temporary ? '?market=IN' : ''));
      else show(code);
      return;
    }
    // The standalone Pocket 5 page handles its own India checkout, order recovery and overseas quotes.
    if (p === '/stl-files/pocket-5-cable-winder') return;
    // The shared concept pages default to file enquiries if the region is unknown.
    if (dailyPage(p)) { dailyIndia = code === 'IN'; return; }
    if (recovery(p) || code === 'IN') return;
    if (!code) { choose(); return; }
    // Never forward a search, order ID, customer fields, hash or invitation link.
    const target = url(item(p)) + (temporary ? '?market=' + code : '');
    // An out-of-date SPA fallback must never loop if an asset is missing.
    if (p === '/digital/stl-kit') return;
    redirect(target);
  }
  w.SneraMarket = Object.freeze({check,setMarket,
    isIndia:()=>country()==='IN',
    isInternational:()=>!!country() && country() !== 'IN'});
  check();
  if (d.readyState === 'loading' && !digital && !country()) d.addEventListener('DOMContentLoaded',check,{once:true});
  w.addEventListener('hashchange',check);
  w.addEventListener('pageshow',e=>{
    if (!e.persisted) return;
    // On a history restore, pick up changes made on another page of this tab.
    if (!temporary) selection = saved('sessionStorage') || selection;
    pending = '';
    d.documentElement.style.visibility = '';
    // Restoring a cached page also restores its previous enquiry controls.
    if (dailyPage(path()) && dailyIndia !== (country() === 'IN')) {
      loc.replace(path() + (temporary && selection ? '?market=' + selection : ''));
      return;
    }
    check();
  });
})(window, document);
