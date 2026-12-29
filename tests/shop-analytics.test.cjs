const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const measurementDocument = require('./measurement-document.cjs');

test('Google measurement needs independent consent and excludes private routes and inputs', async () => {
  const storage = new Map([['snera_traffic_v1','allow']]);
  const scripts = [];
  const host = {document:{createElement:()=>({}),head:{appendChild:s=>scripts.push(s)}}};
  let removed = 0, frame;
  const window = { location:{origin:'https://snera.in',pathname:'/product/example',search:'?phone=9999999999'},dispatchEvent:()=>{} };
  const context = vm.createContext({window, navigator:{},process:{env:{}}, Event:class {},
    document:measurementDocument(host, f => { frame = f; }, () => removed++),
    localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
    API:{get:async()=>({data:{storeTraffic:true}})}});
  for (const name of ['shopAnalytics','growth']) vm.runInContext(fs.readFileSync('frontend/src/utils/'+name+'.js','utf8')
    .replace(/^import .*$/gm,'').replace(/^export /gm,''), context);
  context.startGrowth();
  await new Promise(resolve=>setImmediate(resolve));
  context.trackGrowth('visit');
  assert.equal(scripts.length,0);
  assert.equal(frame,undefined);
  context.setGrowthChoice('allow',true);
  context.trackGrowth('visit');
  context.trackGrowth('product','0123456789abcdef01234567');
  context.trackGrowth('cart','0123456789abcdef01234567');
  context.trackGrowth('whatsapp');
  context.trackGrowth('cart','private');
  assert.equal(frame.src,'/store-measurement.html');
  assert.equal(frame.referrerPolicy,'no-referrer');
  assert.equal(scripts.length,0);
  frame.onload();
  assert.equal(scripts.length,1);
  assert.equal(scripts[0].referrerPolicy,'no-referrer');
  assert.equal(host.dataLayer.find(a=>a[0]==='config')[2].send_page_view,false);
  assert.equal(Array.from(host.dataLayer).filter(a=>a[0]==='event').map(a=>a[1]).join(','),'page_view,view_item,add_to_cart,whatsapp_click');
  assert.doesNotMatch(JSON.stringify(host.dataLayer),/phone|9999999999|private/);
  // An older consent lacks checkout permission. Even after new opt-in,
  // the studio account pages and private order information stay excluded.
  storage.delete('snera_traffic_v1_steps');
  window.location.pathname='/checkout';
  context.trackGrowth('visit');
  assert.equal(removed,1);
  window.location.pathname='/shop';
  context.setGrowthChoice('decline');
  context.trackGrowth('visit');
  context.setGrowthChoice('allow');
  context.trackGrowth('visit');
  assert.equal(scripts.length,1);
});

test('only newly consented visits carry fixed source labels, without paths or search text', () => {
  const host = {document:{createElement:()=>({}),head:{appendChild:()=>{}}}};
  const location = {origin:'https://snera.in',pathname:'/shop',search:''};
  const document = measurementDocument(host);
  document.referrer='https://chatgpt.com/c/secret?q=private';
  const ctx=vm.createContext({document,window:{location},URL,URLSearchParams});
  vm.runInContext(fs.readFileSync('frontend/src/utils/shopAnalytics.js','utf8').replace(/^export /gm,''),ctx);
  function check(consent, expected) {
    ctx.stopAnalytics();
    ctx.shopEvent('visit',null,consent,false,false,()=>true);
    assert.equal(host.dataLayer.find(a=>a[0]==='config')[2].campaign_source,expected);
    assert.doesNotMatch(JSON.stringify(host.dataLayer),/secret|private|utm_source/);
  }
  check(false,undefined);
  check(true,'chatgpt.com');
  document.referrer='https://chatgpt.com.example.org/secret';
  check(true,undefined);
  location.search='?utm_source=chatgpt.com&utm_medium=cpc';
  check(true,undefined);
  location.search='?utm_source=chatgpt.com';
  check(true,'chatgpt.com');
  location.search='?utm_source=snera_qa&utm_medium=test';
  check(true,'snera_qa');
});

test('new Google sample consent only sends public paths and fixed events',()=>{
  const scripts=[];
  const host={document:{createElement:()=>({}),head:{appendChild:s=>scripts.push(s)}}};
  const location={origin:'https://snera.in',pathname:'/invitation-samples/godh',search:'?utm_term=family-secret',hash:'#editor/private'};
  const ctx=vm.createContext({document:measurementDocument(host),window:{location},URL,URLSearchParams});
  vm.runInContext(fs.readFileSync('frontend/src/utils/shopAnalytics.js','utf8').replace(/^export /gm,''),ctx);
  ctx.shopEvent('visit',undefined,true,true,false,()=>true);
  ctx.shopEvent('preview',undefined,true,true,false,()=>true);
  assert.equal(scripts.length,0);
  for(const kind of ['visit','preview','customise','whatsapp']) ctx.shopEvent(kind,undefined,true,true,true,()=>true);
  assert.equal(scripts.length,1);
  for(const pathname of ['/invitations/index.html','/invitations/weddings.html','/admin','/account','/track-order']) {
    location.pathname=pathname;
    ctx.shopEvent('visit',undefined,true,true,true,()=>true);
  }
  const rows=Array.from(host.dataLayer).filter(a=>a[0]==='event');
  assert.deepEqual(rows.map(x=>x[1]),['page_view','invitation_preview','invitation_customise','whatsapp_click']);
  assert.ok(rows.every(x=>x[2].page_location==='https://snera.in/invitation-samples/godh'));
  assert.doesNotMatch(JSON.stringify(host.dataLayer),/editor|private|family-secret|utm_term/);
});

test('measurement document has no standalone script, form or navigation', () => {
  const html = fs.readFileSync('frontend/public/store-measurement.html','utf8');
  assert.match(html, /id="snera-measurement"/);
  assert.match(html, /name="robots" content="noindex/);
  assert.match(html, /name="referrer" content="no-referrer"/);
  assert.doesNotMatch(html, /<(script|iframe|form|a|link|img)\b|http-equiv/i);
});

test('late frame loads cannot replay revoked events, run on private pages or use a fallback shell', () => {
  const scripts = [];
  const host = {document:{createElement:()=>({}),head:{appendChild:s=>scripts.push(s)}}};
  const location = {origin:'https://snera.in',pathname:'/shop',search:''};
  let frame, consent = true;
  const document = measurementDocument(host, f => { frame=f; });
  const ctx = vm.createContext({document,window:{location},URL,URLSearchParams});
  vm.runInContext(fs.readFileSync('frontend/src/utils/shopAnalytics.js','utf8').replace(/^export /gm,''),ctx);
  const send = kind => ctx.shopEvent(kind,null,true,true,true,()=>consent);
  ctx.shopEvent('visit');
  assert.equal(frame,undefined);
  send('visit');
  const stale = frame.onload;
  ctx.stopAnalytics();
  send('visit');
  stale();
  consent = false;
  frame.onload();
  consent = true;
  send('visit');
  host.document.documentElement.id = 'root';
  frame.onload();
  send('visit');
  location.pathname='/admin';
  frame.onload();
  assert.equal(scripts.length,0);
  location.pathname='/stl-files';
  send('whatsapp');
  frame.onload();
  assert.equal(scripts.length,1);
  assert.deepEqual(Array.from(host.dataLayer).filter(x=>x[0]==='event').map(x=>x[1]),['whatsapp_click']);
  scripts[0].onerror();
  send('visit');
  frame.onload();
  assert.equal(scripts.length,2);
  assert.deepEqual(Array.from(host.dataLayer).filter(x=>x[0]==='event').map(x=>x[1]),['page_view']);
});

test('consenting shoppers can cross public hubs and guides without detaching their active measurement document', () => {
  const scripts = [];
  let removed = 0;
  const host = {document:{createElement:()=>({}),head:{appendChild:s=>scripts.push(s)}}};
  const location = {origin:'https://snera.in',pathname:'/',search:'?phone=private',hash:'#draft'};
  const document = measurementDocument(host, frame=>frame.onload(), ()=>removed++);
  const ctx = vm.createContext({document,window:{location},URL,URLSearchParams});
  vm.runInContext(fs.readFileSync('frontend/src/utils/shopAnalytics.js','utf8').replace(/^export /gm,''),ctx);
  const visit=(pathname,steps=true,expanded=true,allowed=true)=>{
    location.pathname=pathname;
    ctx.shopEvent('visit',undefined,true,steps,expanded,()=>allowed);
  };
  const hubs=['/custom','/blog','/about','/care-guide','/size-guide','/shipping-policy','/refund-policy','/terms'];
  for(const pathname of hubs) {
    visit(pathname,false);
    visit(pathname,true,false);
    visit(pathname,true,true,false);
  }
  assert.equal(scripts.length,0);
  const journey=['/stl-files','/product/example',...hubs,'/blog/','/custom/','/shop'];
  for(const pathname of journey) visit(pathname);
  assert.equal(scripts.length,1);
  assert.equal(removed,0);
  const pages = () => Array.from(host.dataLayer).filter(a=>a[0]==='event');
  assert.deepEqual(pages().map(row=>row[2].page_location),journey.map(p=>location.origin+p));
  assert.ok(pages().every(row=>row[1]==='page_view' && row[2].page_referrer===''));
  assert.doesNotMatch(JSON.stringify(host.dataLayer),/phone|private|draft/);
  for(const pathname of ['/privacy-policy','/admin','/terms/order','/customer','/track-order','/order-success','/account','/invitations/index.html']) visit(pathname);
  assert.equal(removed,1);
  assert.equal(scripts.length,1);
  assert.equal(pages().length,journey.length);
});
