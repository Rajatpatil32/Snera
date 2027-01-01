'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {resolve} = require('node:path');
const vm = require('node:vm');
const {webcrypto} = require('node:crypto');
const read = file=>readFileSync(resolve(__dirname,'..',file),'utf8');
const clone = value=>JSON.parse(JSON.stringify(value));
const kinds = rows=>rows.map(row=>row.kind);
const kitPath = '/stl-files/hanuman-chalisa-mini-book';
const gravityPath = '/stl-files/gravity-phone-holder-v2';
const dailyPaths = require('../frontend/src/data/dailyPaths.json');
const apiPaths = require('../backend/data/dailyPaths.json');
const failures = ['checkout_validation_failed','order_create_failed','gateway_unavailable',
  'payment_failed','payment_closed','payment_review','payment_retry','enquiry_failed'];

function storage() {
  const entries = new Map();
  return {getItem:key=>entries.get(key)??null, setItem:(k,v)=>entries.set(k,v), removeItem:key=>entries.delete(key)};
}

// All requests stop at these local sinks. Do not initialise Google, MongoDB or a gateway.
async function browser(pathname, {full=true, traffic=true, privacy={}}={}) {
  const requests=[], growth=[], google=[];
  const ctx=vm.createContext({
    dailyPaths, navigator:privacy, document:{referrer:'https://www.google.co.in/search?q=private_search'},
    window:{dispatchEvent(){},crypto:webcrypto,location:{pathname,origin:'https://snera.in',
      search:'?utm_source=instagram&order=private_order&email=buyer@example.invalid&phone=919876543210',hash:'#private_hash'}},
    localStorage:storage(),sessionStorage:storage(),Event,AbortController,URL,URLSearchParams,
    setTimeout,clearTimeout,process:{env:{}},stopAnalytics(){},shopEvent:kind=>google.push(kind),
    API:{get:async()=>({data:{growthTracking:full,storeTraffic:traffic}}),getUri:({url})=>url,
      post:async(url,data)=>growth.push({url,...clone(data)})},
    fetch:async(url,options)=>requests.push({url,options}),
  });
  vm.runInContext(read('frontend/src/utils/growth.js').replace(/^import .*$/gm,'').replace(/^export /gm,''),ctx);
  ctx.startGrowth();
  await new Promise(done=>setImmediate(done));
  return {ctx,requests,google,growth,events:()=>requests.map(r=>JSON.parse(r.options.body))};
}

function load(file,deps) {
  const context={module:{},process:{env:{NODE_ENV:'production'}},require:key=>{
    assert.ok(Object.hasOwn(deps,key),'unexpected dependency '+key);
    return deps[key];
  }};
  vm.runInNewContext(read(file),context);
  return context.module.exports;
}

function receivers() {
  let receive;
  const saved=[];
  class Schema {
    constructor(fields){this.fields=fields;}
    index(){}
    path(key){return {enumValues:this.fields[key].enum};}
    static Types={ObjectId:String};
  }
  const mongoose={Schema,model:(_,schema)=>({schema,createCollection:async()=>{},createIndexes:async()=>{},
    create:async item=>saved.push(clone(item))})};
  const model=load('backend/models/GrowthEvent.js',{mongoose});
  const {parseEvent}=load('backend/services/growthTracking.js',{'../models/GrowthEvent':model});
  const router={get(){},post(path,...handlers){if(path==='/store-traffic/events') receive=handlers.at(-1);}};
  load('backend/routes/storeTraffic.js',{mongoose,express:{Router:()=>router,json(){}},
    '../data/dailyPaths.json':apiPaths,
    '../models/Admin':{},'../middleware/auth':()=>{},'../middleware/requestLimit':()=>()=>{}});
  return {parseEvent,saved,async submit(body,extra={}){
    let status;
    const headers={Origin:'https://snera.in', ...extra};
    await receive({body,get:name=>headers[name]},{set(){},sendStatus:n=>{status=n;}});
    return status;
  }};
}

async function roundTrip(b) {
  const r=receivers();
  for (const {url,options} of b.requests) {
    assert.equal(url,'/store-traffic/events');
    assert.equal(options.credentials,'omit');
    assert.equal(options.referrerPolicy,'no-referrer');
    assert.equal(await r.submit(JSON.parse(options.body)),204);
  }
  assert.equal(r.saved.length,b.requests.length);
  for (const {url,...row} of b.growth) {
    assert.equal(url,'/growth/events');
    assert.ok(r.parseEvent(row),'Growth rejected '+row.kind+' on '+row.path);
  }
  assert.doesNotMatch(JSON.stringify([r.saved,b.growth]),/private_|buyer@|919876543210|pay_secret|sensitive|https?:/);
  return r;
}

test('analytics requires consent and honours withdrawal, DNT, privacy signals and disabled configuration',async()=>{
  const b=await browser('/checkout');
  b.ctx.trackGrowth('payment_failed');
  assert.equal(b.requests.length+b.growth.length,0);
  b.ctx.setGrowthChoice('allow');
  b.ctx.trackGrowth('visit');
  assert.equal(b.requests.length,1);
  assert.equal(b.growth.length,1);
  b.ctx.setGrowthChoice('decline');
  b.ctx.trackGrowth('whatsapp');
  b.ctx.trackGrowth('checkout_validation_failed');
  assert.equal(b.requests.length+b.growth.length,2);
  assert.deepEqual(clone(b.ctx.growthOrderFields()),{});
  for(const [path,options] of [['/checkout',{privacy:{doNotTrack:'1'}}],['/checkout',{privacy:{globalPrivacyControl:true}}],
    ['/checkout',{traffic:false,full:false}],['/admin/dashboard',{}]]){
    const off=await browser(path,options);
    assert.equal(off.ctx.setGrowthChoice('allow',true),false);
    for(const k of ['visit','whatsapp',...failures]) off.ctx.trackGrowth(k);
    assert.equal(off.requests.length+off.growth.length+off.google.length,0);
  }
});

test('product enquiry and WhatsApp clicks reach Growth without unsupported product IDs',async()=>{
  const b=await browser('/product/example-frame');
  b.ctx.setGrowthChoice('allow');
  const id='a'.repeat(24);
  for(const kind of ['product','whatsapp','enquiry','cart']) b.ctx.trackGrowth(kind,id,'example-frame');
  assert.deepEqual(kinds(b.growth),['visit','product','whatsapp','enquiry','cart']);
  assert.deepEqual(b.growth.filter(e=>'productId' in e).map(e=>[e.kind,e.productId]),[['product',id],['cart',id]]);
  assert.equal(b.events().find(e=>e.kind==='whatsapp').product,'example-frame');
  assert.equal(b.google.length,0);
  await roundTrip(b);
});

test('STL guides and NFC routes retain only known public paths',async()=>{
  for (const path of ['/stl-files','/stl-files/image-to-stl','/stl-files/replacement-parts','/stl-files/keychains',kitPath,
    '/personalised-nfc','/personalised-nfc/multi-link-social-card','/personalised-nfc/google-review-stand',
    '/personalised-nfc/business-card','/build-your-nfc-pack']) {
    const b=await browser(path+'/');
    b.ctx.setGrowthChoice('allow');
    b.ctx.trackGrowth('whatsapp');
    assert.deepEqual(kinds(b.events()),['visit','whatsapp']);
    for (const row of b.events()) {
      assert.equal(row.digital,path);
      assert.equal(row.stl,path.startsWith('/stl-files'));
      assert.equal(row.channel,'instagram');
    }
    assert.equal(b.growth[0].path,'/'+path.split('/')[1]);
    await roundTrip(b);
  }
});

test('public daily-use routes and Gravity count as STL with either store consent mode',async()=>{
  assert.deepEqual(dailyPaths,apiPaths);
  assert.equal(dailyPaths[0],'/stl-files/daily-use');
  assert.equal(new Set(dailyPaths).size,46);
  for (const path of dailyPaths) assert.match(path,/^\/stl-files\/daily-use(?:-[a-z0-9]+)*$/);
  for (const full of [false,true]) {
    const b=await browser(dailyPaths[0],{full});
    b.ctx.trackGrowth('visit');
    assert.equal(b.requests.length,0);
    b.ctx.setGrowthChoice('allow');
    const paths=[...dailyPaths,gravityPath];
    for (const path of paths) {
      b.ctx.window.location.pathname=path+'/';
      b.ctx.trackGrowth('visit');
      b.ctx.trackGrowth('whatsapp',undefined,'sensitive');
    }
    const pairs=paths.flatMap(path=>[['visit',path,true],['whatsapp',path,true]]);
    assert.deepEqual(b.events().map(e=>[e.kind,e.digital,e.stl]),pairs);
    assert.equal(new Set(b.events().map(e=>e.session)).size,1);
    assert.equal(b.google.length,0);
    assert.equal(b.growth.length,full?pairs.length:0);
    assert.ok(b.growth.every(e=>e.path==='/stl-files'));
    const r=await roundTrip(b);
    const event=b.events()[2];
    for(const change of [{stl:false},{channel:undefined},{product:'private'},{kind:'stl_order'},
      {kind:'payment_verified'},{kind:'preview'},{kind:'stl_download'},{digital:dailyPaths[1]+'?message=private'},
      {digital:dailyPaths[1]+'#private'},{digital:dailyPaths[1]+'/private'},{digital:'/stl-files/daily-use-unlisted'}])
      assert.equal(await r.submit({...event,...change}),400);
  }
  const legacy=await browser(dailyPaths[1],{full:false});
  legacy.ctx.localStorage.setItem('snera_traffic_v1','allow');
  legacy.ctx.trackGrowth('visit');
  legacy.ctx.trackGrowth('whatsapp');
  assert.ok(legacy.events().every(e=>e.stl===true && !e.channel && !e.digital));
  await roundTrip(legacy);
});

test('Google gets only consented public STL pages and approved events, never chat or payment data',async()=>{
  const b=await browser(dailyPaths[0],{full:false});
  const events=[];
  b.ctx.capture=(...args)=>events.push(args);
  vm.runInContext(read('frontend/src/utils/shopAnalytics.js').replace(/^export /gm,''),b.ctx);
  vm.runInContext('startFrame = () => { active = {loaded:true,tag:capture,pending:[],frame:{remove(){}}}; };',b.ctx);
  b.ctx.setGrowthChoice('allow',true);
  for (const suffix of ['_steps','_digital_google']) {
    const key='snera_traffic_v1'+suffix;
    b.ctx.localStorage.removeItem(key);
    b.ctx.trackGrowth('visit');
    b.ctx.localStorage.setItem(key,'yes');
  }
  const paths=[...dailyPaths,gravityPath];
  for (const path of paths) {
    b.ctx.window.location.pathname=path;
    for(const kind of ['visit','whatsapp','payment_verified']) b.ctx.trackGrowth(kind);
  }
  const expected=paths.flatMap(path=>['page_view','whatsapp_click'].map(name=>[name,'https://snera.in'+path]));
  assert.deepEqual(events.map(([,name,fields])=>[name,fields.page_location]),expected);
  for (const path of [dailyPaths[1]+'/private','/stl-files/daily-use-unlisted',gravityPath+'-private']) {
    b.ctx.window.location.pathname=path;
    b.ctx.trackGrowth('visit');
    const event=b.events().at(-1);
    assert.ok(!event.digital&&!event.stl);
  }
  b.ctx.window.location.pathname=dailyPaths[0];
  b.ctx.setGrowthChoice('decline');
  b.ctx.trackGrowth('whatsapp');
  assert.equal(events.length,expected.length);
  assert.doesNotMatch(JSON.stringify(events),/private|buyer@|919876543210|unlisted/);
});

test('checkout errors are observed separately from purchases, without gateway or form payloads',async()=>{
  const b=await browser('/checkout');
  b.ctx.setGrowthChoice('allow');
  b.ctx.trackGrowth('checkout');
  for (const error of failures) b.ctx.trackGrowth(error,'pay_secret',{email:'buyer@example.invalid'});
  assert.deepEqual(kinds(b.events()),['visit','checkout',...failures]);
  assert.deepEqual(kinds(b.growth),['visit','checkout']);
  const r=await roundTrip(b);
  const event=b.events().at(-1);
  for (const bad of [{consent:false},{kind:'unknown'},{channel:undefined},{orderId:'sensitive'},{message:'sensitive'},
    {digital:'/stl-files/sensitive'},{digital:'/personalised-nfc?private_email'}]) {
    assert.equal(await r.submit({...event,...bad}),400);
  }
  for (const headers of [{DNT:'1'},{'Sec-GPC':'1'},{Origin:'https://example.invalid'},{Authorization:'Bearer test'}]) {
    assert.equal(await r.submit(event,headers),204);
  }
  assert.equal(r.saved.length,b.requests.length);
  const legacy=await browser('/checkout',{full:false});
  legacy.ctx.localStorage.setItem('snera_traffic_v1','allow');
  for(const name of failures) legacy.ctx.trackGrowth(name);
  assert.equal(legacy.requests.length,0);
});

test('only the free STL link click counts, separately from a visit, enquiry or purchase',async()=>{
  const b=await browser('/stl-files',{full:false});
  b.ctx.setGrowthChoice('allow');
  b.ctx.trackGrowth('visit');
  assert.deepEqual(kinds(b.events()),['visit']);
  const source=read('frontend/src/pages/StlPage.jsx');
  const click=source.match(/href="\/downloads\/snera-5mm-fit-test\.stl"\s+download\s+onClick=\{([^}]+)\}/);
  assert.ok(click,'expected a download link click handler');
  vm.runInContext('('+click[1]+')()',b.ctx);
  assert.deepEqual(kinds(b.events()),['visit','stl_download']);
  assert.equal(b.growth.length+b.google.length,0);
  assert.deepEqual(clone(b.ctx.growthOrderFields()),{});
  const r=await roundTrip(b);
  const sample=b.events().at(-1);
  for(const invalid of [{stl:false},{digital:'/stl-files/keychains'},{digital:kitPath},{digital:undefined},{digital:'/checkout'}])
    assert.equal(await r.submit({...sample,...invalid}),400);
  assert.equal(r.saved.length,2);
});


test('paid kit events stay separate from free clicks, store payments and Growth',async()=>{
  for(const [path,full] of [['/stl-files',true],[kitPath,true],[kitPath,false],[gravityPath,true],[gravityPath,false]]){
    const b=await browser(path,{full});
    b.ctx.setGrowthChoice('allow');
    for (const event of ['stl_order','stl_payment_failed','stl_delivered']) b.ctx.trackGrowth(event);
    b.ctx.setGrowthChoice('decline');
    b.ctx.trackGrowth('stl_order');
    assert.deepEqual(kinds(b.events()),['visit','stl_order','stl_payment_failed','stl_delivered']);
    assert.deepEqual(kinds(b.growth),full?['visit']:[]);
    const r=await roundTrip(b);
    for(const event of b.events().slice(1)){
      assert.equal(event.digital,path);
      assert.equal(event.stl,true);
      for (const invalid of [{stl:false},{digital:'/checkout'},{digital:kitPath+'/private'},
        {digital:kitPath+'?order=private'},{digital:kitPath+'#private'}]) {
        assert.equal(await r.submit({...event,...invalid}),400);
      }
    }
    assert.equal(r.saved.length,4);
  }
});

test('only expanded Google consent allows public kit views, WhatsApp and enquiries',()=>{
  const location={origin:'https://snera.in',pathname:kitPath,search:'?order=private',hash:'#private'};
  const events=[];
  const ctx=vm.createContext({window:{location},capture:(...args)=>events.push(args)});
  vm.runInContext(read('frontend/src/utils/shopAnalytics.js').replace(/^export /gm,''),ctx);
  vm.runInContext('startFrame = () => { active = {loaded:true,tag:capture}; };',ctx);
  const fire=(kind,steps=true,digital=true)=>ctx.shopEvent(kind,undefined,false,steps,digital,()=>true);
  fire('visit',false,true);
  fire('visit',true,false);
  location.pathname=kitPath+'/private';
  fire('visit');
  location.pathname=kitPath;
  for (const kind of ['payment_verified','stl_order','stl_payment_failed','stl_delivered']) fire(kind);
  assert.equal(events.length,0);
  for (const kind of ['visit','whatsapp','enquiry']) fire(kind);
  assert.deepEqual(events.map(args=>args[1]),['page_view','whatsapp_click','generate_lead']);
  for (const [,,fields] of events) assert.equal(fields.page_location,'https://snera.in'+kitPath);
  assert.doesNotMatch(JSON.stringify(events),/private/);
});
