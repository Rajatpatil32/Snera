'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const { createRequire } = require('node:module');
const { JSDOM } = createRequire(require.resolve('../frontend/package.json'))('jsdom');
const script = fs.readFileSync(require.resolve('../frontend/public/snera-help.js'), 'utf8');
const origin = 'https://snera.in';
const choice = 'snera_traffic_v1';
const consent = { [choice]:'allow', [choice+'_steps']:'yes', [choice+'_journey']:'yes' };
const sample = '/invitation-samples/godh';
const index = '/invitations/index.html';

// No resources are loaded. Exercise the deployed helper with a local DOM,
// an intercepted config response, and capture-only network and event sinks.
async function page(ctx, route, opts = {}) {
  const address = new URL(route, origin);
  const {window:w} = new JSDOM('<link rel="canonical"><body><main id="root"><div class="choices"></div><video></video></main>', {
    url:address.href, referrer:opts.referrer, runScripts:'outside-only', pretendToBeVisual:true
  });
  ctx.after(() => w.close());
  const doc = w.document;
  // The popover's layout observer is unrelated to measurement. Disabling
  // layout also keeps jsdom from scheduling redraws while a test closes.
  w.MutationObserver = class { observe() {} };
  doc.querySelector('link').href = origin+(opts.canonical || address.pathname);
  Object.assign(w.navigator,opts.signals);
  w.crypto.randomUUID = randomUUID;
  w.AbortSignal.timeout = opts.legacy ? undefined : AbortSignal.timeout;
  if (opts.legacy) w.crypto.randomUUID = undefined;
  if (opts.damaged) w.sessionStorage.setItem('snera_traffic_tab_v1','malformed');
  for (const [key,value] of Object.entries(opts.consent || consent)) w.localStorage.setItem(key,value);
  if (opts.session) w.sessionStorage.setItem('snera_traffic_tab_v1',JSON.stringify(opts.session));
  const calls = [], events = [], signals = [];
  const addListener=w.addEventListener.bind(w);
  const captures=[];
  w.addEventListener=(type,fn,options)=>{
    if(type==='click' && options===true) captures.push(fn);
    addListener(type,fn,options);
  };
  w.fetch = async (url,options) => {
    calls.push({url,options});
    if (url.endsWith('/config') && opts.unavailable && calls.length <= opts.unavailable) {
      return {ok:false,status:503};
    }
    if (url.endsWith('/config')) return {ok:opts.ok!==false,json:()=>({storeTraffic:opts.enabled!==false,growthTracking:!!opts.full})};
    if (url.endsWith('/store-traffic/events')) events.push(JSON.parse(options.body));
    return {ok:true};
  };
  w.addEventListener('snera:digital-event',e=>signals.push(JSON.parse(JSON.stringify(e.detail))));
  doc.addEventListener('click',e=>e.preventDefault());
  w.eval(script);
  await new Promise(resolve=>setImmediate(resolve));
  function click(markup, user=false) {
    const node=doc.createElement('div');
    node.innerHTML=markup;
    doc.querySelector('main').append(node);
    const target=node.querySelector('span') || node.firstElementChild;
    // jsdom clicks are untrusted. Supply a click directly to the capture
    // listener to exercise the trusted branch without touching checkout.
    if(user) captures.forEach(fn=>fn({target,isTrusted:true}));
    else target.click();
    node.remove();
  }
  const kinds = () => events.map(e=>e.kind);
  return {w,doc,click,events,calls,signals,kinds};
}

test('tagged previews use a stable first-party session and fixed channel, with no URL details',async ctx=>{
  const r=await page(ctx,sample+'?utm_source=instagram&utm_medium=social&utm_campaign=invite_wedding&fbclid=sensitive',{
    referrer:'https://www.instagram.com/private/content'
  });
  r.click('<a class="studio-action" href="/invitations/create-godh.html"><span>Preview</span></a>');
  r.click('<a href="/contact?greeting=film-godh#design-request">Get a quote</a>');
  r.click('<a href="https://wa.me/919407104122?text=sensitive">WhatsApp</a>');
  assert.deepEqual(r.kinds(),['visit','preview','whatsapp']);
  assert.equal(new Set(r.events.map(x=>x.session)).size,1);
  assert.equal(new Set(r.events.map(x=>x.eventId)).size,3);
  assert.deepEqual(r.signals,r.events.map(({kind})=>({kind,path:sample})));
  for(const e of r.events) {
    assert.deepEqual(Object.keys(e).sort(),['channel','consent','digital','eventId','kind','session','stl']);
    assert.equal(e.digital,sample);
    assert.equal(e.channel,'instagram');
  }
  for (const c of r.calls) {
    assert.equal(c.options.referrerPolicy,'no-referrer');
    assert.equal(c.options.credentials,'omit');
    assert.match(c.url,/^https:\/\/api\.snera\.in\/api\/(config|store-traffic\/events)$/);
  }
  assert.doesNotMatch(JSON.stringify([r.calls,r.signals,r.w.sessionStorage]),/sensitive|utm_|invite_wedding|instagram\.com|private|create-godh/);
});

test('HD intent tracks distinct trusted actions, never login continuations, subscription renders or purchases',async ctx=>{
  const r=await page(ctx,index+'#editor/godh');
  const review='<button id="downloadVideo">Review HD video</button>';
  const next='<button id="confirmRender">Continue to payment</button>';
  r.click('<button data-invite-register>Create account</button>',true);
  r.click(review);
  r.click('<button id="confirmRender">Start render</button>',true);
  r.click('<button id="confirmRender" disabled>Continue to payment</button>',true);
  r.click(next,true);
  assert.deepEqual(r.kinds(),['visit','hd_review','hd_continue']);
  r.click(review,true);
  assert.equal(r.events.at(-1).kind,'hd_review');
  r.w.history.replaceState(null,'','#design/godh');
  r.click(next,true);
  r.click(review,true);
  assert.equal(r.events.length,4);
  const prior=await page(ctx,index+'#editor/godh',{consent:{[choice]:'allow',[choice+'_steps']:'yes'}});
  prior.click(review,true);
  prior.click(next,true);
  assert.deepEqual(prior.kinds(),['visit']);
});

test('same-document and prefixed template controls register once, with no user-entered details',async ctx=>{
  const r=await page(ctx,index+'?utm_source=youtube&utm_medium=social#templates');
  r.click('<button data-preview="godh">Preview</button>');
  r.w.history.replaceState(null,'','#design/godh');
  r.w.dispatchEvent(new r.w.Event('hashchange'));
  r.click('<a href="#editor/godh">Personalise</a>');
  r.w.history.replaceState(null,'','#editor/godh');
  r.click('<button id="playPreview">▶ Play preview</button>');
  r.click('<button id="playPreview">Ⅱ Pause preview</button>');
  r.click('<a href="/invitations/index.html#wedding/royal-vows">Watch sample</a>');
  r.click('<a href="index.html#editor/godh/media">Upload</a>');
  r.click('<a href="https://external.invalid/invitations/index.html#editor/godh">Offsite</a>');
  r.click('<a href="index.html?invite=secret#editor/godh">Private</a>');
  assert.deepEqual(r.kinds(),['visit','preview','customise','preview','preview','customise']);
  assert.ok(r.events.every(e=>e.channel==='social'&&e.digital===index));
  assert.doesNotMatch(JSON.stringify([r.events,r.signals]),/editor|godh|royal|youtube|secret/);
  for (const fragment of ['#admin','#orders','#project/123','#account','#editor/godh/private-id']) {
    r.w.history.replaceState(null,'',fragment);
    r.click('<a href="#editor/godh">Private editor control</a>');
    r.w.dispatchEvent(new r.w.Event('snera:whatsapp'));
  }
  assert.equal(r.events.length,6);
});

test('public direct links count a landing, never an implied click',async ctx=>{
  for (const [route,referrer,channel] of [
    [index+'#editor/godh','','direct'],
    [sample+'#sample-wording','https://perplexity.ai/','ai_assistant'],
    ['/custom-greetings#samples','https://www.pinterest.com/','social'],
    [index+'#wedding/royal-vows','https://www.google.co.in/','organic_search'],
    [index+'#design/godh','https://chatgpt.com/c/sensitive','ai_assistant'],
    ['/custom-greetings?occasion=godh&utm_source=pinterest&utm_medium=social','','social'],
    ['/invitations/weddings.html#designs','https://l.instagram.com/','instagram'],
    ['/invitations/create-godh.html','https://snera.in/invitations/index.html#project/private','direct']
  ]) {
    const r=await page(ctx,route,{referrer:referrer||undefined});
    assert.deepEqual(r.kinds(),['visit'],route);
    assert.equal(r.events[0].channel,channel);
    assert.equal(r.events[0].digital,new URL(route,origin).pathname);
  }
});

test('wedding previews count public actions only and ignore the same-path private manager',async ctx=>{
  const r=await page(ctx,'/invitations/weddings.html');
  r.click('<button data-do="demo">Preview</button>');
  r.click('<button data-do="use">Use this design</button>');
  r.doc.querySelector('.choices').remove();
  r.click('<a href="https://wa.me/919407104122?text=private">Contact</a>');
  r.w.dispatchEvent(new r.w.Event('snera:whatsapp'));
  assert.deepEqual(r.kinds(),['visit','preview','customise']);
});

test('no measurement for private, unrecognised, noncanonical and opted-out pages',async ctx=>{
  for (const [route,opts] of [
    [index+'#admin'],[index+'#project/123'],[index+'#account'],[index+'#reset/secret'],
    ['/invitations/guest.html'],['/invitations/weddings.html?invite=secret&utm_source=instagram'],
    [sample+'?order=private'],[index+'?utm_source=youtube&token=secret'],[sample,{canonical:index}],
    [sample,{signals:{globalPrivacyControl:true}}],[sample,{signals:{doNotTrack:'1'}}],
    ['https://external.invalid'+sample],['/shop']
  ]) {
    const r=await page(ctx,route,opts);
    assert.deepEqual(r.calls,[],route);
    assert.deepEqual(r.signals,[]);
  }
  for(const opts of [{enabled:false},{ok:false},{consent:{}},{consent:{[choice]:'decline'}},{consent:{[choice]:'allow'}}]){
    const r=await page(ctx,sample,opts);
    r.click('<a href="/invitations/create-godh.html">Preview</a>');
    assert.deepEqual(r.events,[]);
    assert.deepEqual(r.signals,[]);
  }
});

test('fresh and existing visitors can refuse journey tracking, including mid-page withdrawal',async ctx=>{
  const r=await page(ctx,sample,{consent:{}});
  const video=r.doc.querySelector('video');
  const play=()=>video.dispatchEvent(new r.w.Event('playing'));
  play();
  assert.deepEqual(r.events,[]);
  const button=[...r.doc.querySelectorAll('aside button')].find(b=>b.textContent==='SNERA only');
  button.click();
  assert.equal(r.w.localStorage.getItem(choice+'_google'),null);
  play();play();
  assert.deepEqual(r.kinds(),['visit','preview']);
  r.w.localStorage.setItem(choice,'decline');
  r.click('<a href="/invitations/create-godh.html">Preview</a>');
  r.w.dispatchEvent(new r.w.Event('snera:whatsapp'));
  assert.deepEqual(r.kinds(),['visit','preview']);
  const prior=await page(ctx,sample,{consent:{[choice]:'allow',[choice+'_steps']:'yes'}});
  prior.click('<a href="/invitations/create-godh.html">Preview</a>');
  assert.deepEqual(prior.kinds(),['visit']);
  assert.deepEqual(prior.signals,[{kind:'visit',path:sample}]);
});


test('public samples keep the consent gate on older browsers and recover malformed session data',async ctx=>{
  for (const options of [{legacy:true},{damaged:true}]) {
    const visitor = await page(ctx,sample,{...options,consent:{}});
    assert.equal(visitor.calls.length,1);
    assert.deepEqual(visitor.events,[]);
    const decisions=[...visitor.doc.querySelectorAll('aside button')];
    assert.deepEqual(decisions.map(b=>b.textContent),['SNERA only','Include Google','Decline']);
    decisions[1].click();
    assert.deepEqual(visitor.kinds(),['visit']);
    assert.match(visitor.events[0].session,/^[0-9a-f]{32}$/);
    assert.deepEqual(visitor.signals,[{kind:'visit',path:sample}]);
  }
});

test('public sample config retries a transient failure once and respects later privacy changes',async ctx=>{
  const visitors=await Promise.all([
    page(ctx,sample,{unavailable:1}),
    page(ctx,sample,{unavailable:2}),
    page(ctx,sample,{unavailable:1,enabled:false}),
    page(ctx,sample,{unavailable:1}),
    page(ctx,sample,{unavailable:1,consent:{[choice]:'decline'}}),
  ]);
  for(const visitor of visitors)assert.deepEqual(visitor.kinds(),[]);
  visitors[3].w.history.replaceState(null,'',sample+'?order=private');
  await new Promise(resolve=>setTimeout(resolve,1700));
  assert.deepEqual(visitors[0].kinds(),['visit']);
  for (const visitor of visitors.slice(1))assert.deepEqual(visitor.kinds(),[]);
  assert.deepEqual(visitors.map(v=>v.calls.filter(c=>c.url.endsWith('/config')).length),[2,2,2,1,2]);
});

test('first-time studio visitors can opt in under full measurement, decline stays in effect',async ctx=>{
  const first=await page(ctx,index,{consent:{},full:true});
  const buttons=[...first.doc.querySelectorAll('aside button')];
  assert.equal(buttons.some(b=>b.textContent==='Include Google'),false);
  assert.deepEqual(first.kinds(),[]);
  buttons.find(b=>b.textContent==='SNERA only').click();
  assert.deepEqual(first.kinds(),['visit']);
  assert.equal(first.w.localStorage.getItem('snera_measurement_v1'),'allow');
  const prior=await page(ctx,index,{consent:{[choice]:'decline'},full:true});
  assert.deepEqual(prior.kinds(),[]);
  assert.equal([...prior.doc.querySelectorAll('aside button')].some(b=>b.textContent==='SNERA only'),false);
});
