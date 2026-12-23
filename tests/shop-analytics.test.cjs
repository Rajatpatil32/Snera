const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

test('Google measurement needs independent consent and excludes private routes and inputs', async () => {
  const storage = new Map([['snera_traffic_v1','allow']]);
  const scripts = [];
  const host = {document:{createElement:()=>({}),head:{appendChild:s=>scripts.push(s)}}};
  let removed = 0;
  const window = { location:{origin:'https://snera.in',pathname:'/product/example',search:'?phone=9999999999'},dispatchEvent:()=>{} };
  const context = vm.createContext({window, navigator:{},process:{env:{}}, Event:class {},
    document:{createElement:()=>({contentWindow:host,remove:()=>removed++}),body:{appendChild:()=>{}}},
    localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
    API:{get:async()=>({data:{storeTraffic:true}})}});
  for (const name of ['shopAnalytics','growth']) vm.runInContext(fs.readFileSync('frontend/src/utils/'+name+'.js','utf8')
    .replace(/^import .*$/gm,'').replace(/^export /gm,''), context);
  context.startGrowth();
  await new Promise(resolve=>setImmediate(resolve));
  context.trackGrowth('visit');
  assert.equal(scripts.length,0);
  context.setGrowthChoice('allow',true);
  context.trackGrowth('visit');
  context.trackGrowth('product','0123456789abcdef01234567');
  context.trackGrowth('cart','0123456789abcdef01234567');
  context.trackGrowth('whatsapp');
  context.trackGrowth('cart','private');
  assert.equal(scripts.length,1);
  assert.equal(Array.from(host.dataLayer).filter(a=>a[0]==='event').map(a=>a[1]).join(','),'page_view,view_item,add_to_cart,whatsapp_click');
  assert.doesNotMatch(JSON.stringify(host.dataLayer),/phone|9999999999|private/);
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
  const document = {referrer:'https://chatgpt.com/c/secret?q=private',createElement:()=>({contentWindow:host,remove:()=>{}}),body:{appendChild:()=>{}}};
  const ctx=vm.createContext({document,window:{location},URL,URLSearchParams});
  vm.runInContext(fs.readFileSync('frontend/src/utils/shopAnalytics.js','utf8').replace(/^export /gm,''),ctx);
  function check(consent, expected) {
    ctx.stopAnalytics();
    ctx.shopEvent('visit',null,consent);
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
