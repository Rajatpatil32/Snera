'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');
const read=file=>readFileSync(join(__dirname,'..',file),'utf8');
const script=read('frontend/public/snera-digital-traffic.js');
const {items}=require('../frontend/public/snera-digital.js');
const now=Date.UTC(2026,11,30);
const pages=['stl-kit','custom-stl','invitations','greetings','wedding-websites'].map(name=>'/digital/'+name);
const traffic='snera_traffic_v1', tab='snera_traffic_tab_v1';
const session={id:'a'.repeat(32),last:now-5000,channel:'instagram'};
const allowed={[traffic]:'allow',[traffic+'_steps']:'yes'};
const localSession={[tab]:JSON.stringify(session)};
const api='https://api.snera.in/api';
function element(name) {
  return {name,style:{},children:[],append(...nodes){for(const n of nodes) {n.remove();this.children.push(n);n.parentNode=this;}},
    remove(){if (this.parentNode) this.parentNode.children=this.parentNode.children.filter(n=>n!==this);this.parentNode=null;}};
}
async function load({path=pages[0],local={},storage={},nav={},query='',hash='',ref='',canonical=path,
   origin='https://snera.in',config={growthTracking:false,storeTraffic:true},rendered=true,blocked=false,
   frame=false,duringConfig}={}) {
  let clock=now, footer=element('footer'), mutation;
  const requests=[],handlers={},writes=[],timers=new Set();
  function area(entries) {
    return {getItem(k){if(blocked)throw Error('storage');return entries[k]??null;},
      setItem(k,v){writes.push([k,v]);},removeItem(k){writes.push([k]);}};
  }
  const window={location:{origin,pathname:path,search:query,hash},navigator:nav,crypto:webcrypto,
    localStorage:area(local),sessionStorage:area(storage),addEventListener:(type,handler)=>{handlers[type]=handler;}};
  window.self=window;
  window.top=frame?{}:window;
  const answers=items.find(item=>'/digital/'+item.slug===path)?.questions.map(row=>row[2])||[];
  const document={referrer:ref,documentElement:{getAttribute:()=>path.slice(9)},body:{},
    getElementById:id=>answers.includes(id)?{matches:selector=>selector==='#snd main details[id]'}:null,
    createElement:element,addEventListener:(type,handler)=>{handlers[type]=handler;},
    querySelector:selector=>selector==='#snd footer'?footer:selector==='link[rel="canonical"]'?{href:'https://snera.in'+canonical}:
      selector==='#snd button.snd-search' && rendered};
  const fetch=async (url,opts)=>{
    requests.push({url,opts});
    if(url===api+'/config'){duringConfig?.();return {ok:true,json:async()=>config};}
    return {ok:true};
  };
  await vm.runInNewContext(script,{window,document,fetch,URL,URLSearchParams,AbortController,
    Date:{now:()=>clock},MutationObserver:class{constructor(fn){mutation=fn;}observe(){}},
    setTimeout:(fn,ms)=>{const timer={fn,ms};timers.add(timer);return timer;},clearTimeout:timer=>timers.delete(timer)});
  return {requests,writes,window,handlers,advance:ms=>{clock+=ms;},timers,refresh(){footer=element('footer');mutation?.();},
    events:()=>requests.filter(r=>r.opts.method==='POST').map(r=>JSON.parse(r.opts.body)),
    controls:()=>footer.children[0],press:(trusted=true)=>footer.children[0].children.at(-1).onclick({isTrusted:trusted}),
    click:(trusted=true,origin='https://wa.me',pathname='/919407104122')=>handlers.click?.({
      isTrusted:trusted,target:{closest:selector=>selector==='#snd a.snd-quote'?{origin,pathname,
        get href(){throw Error('quote must stay private');}}:null}
    })};
}

test('all five canonical digital pages emit only consented visits and real quote clicks, even after a country switch',async()=>{
  for(const path of pages) {
    const b=await load({path,local:allowed,storage:localSession,query:'?market=CA&utm_source=secret&utm_campaign=test@example.invalid&gclid=hidden',
      ref:'https://example.invalid/search?user=secret#private',hash:'#kit-previews'});
    b.refresh();
    assert.ok(b.controls());
    b.click(false);
    b.click(true,'https://example.invalid');
    b.click(true,'https://wa.me','/wrong');
    b.click();
    const events=b.events();
    assert.deepEqual(events.map(e=>e.kind),['visit','whatsapp']);
    assert.notEqual(events[0].eventId,events[1].eventId);
    for(const e of events) {
      assert.match(e.eventId,/^[a-f0-9]{32}$/);
      assert.deepEqual(e,{consent:true,eventId:e.eventId,session:session.id,kind:e.kind,stl:false,digital:path,channel:'instagram'});
    }
    for(const r of b.requests) {
      assert.ok([api+'/config',api+'/store-traffic/events'].includes(r.url));
      assert.equal(r.opts.referrerPolicy,'no-referrer');
      assert.equal(r.opts.credentials,'omit');
      assert.equal(r.opts.redirect,'error');
    }
    assert.deepEqual(b.writes,[]);
  }
});

test('answer links must match the current public page and never leave the browser',async()=>{
  for(const item of items) {
    const path='/digital/'+item.slug;
    for(const [,,id] of item.questions) {
      const b=await load({path,hash:'#'+id,local:allowed,storage:localSession});
      assert.ok(b.controls());
      b.click();
      assert.deepEqual(b.events().map(e=>e.kind),['visit','whatsapp']);
      assert.ok(!JSON.stringify(b.events()).includes(id));
      b.window.location.hash='#answer-unknown';
      b.click();
      assert.equal(b.events().length,2);
    }
  }
  const off=await load({path:pages[0],hash:'#answer-unknown',local:allowed,storage:localSession});
  assert.equal(off.requests.length,0);
});

test('no tracking for private contexts, denied choices, stale sessions, privacy signals or incomplete configuration',async()=>{
  for(const opts of [{local:{}},{local:{[traffic]:'allow'}},{storage:{}},{local:{...allowed,snera_measurement_v1:'decline'}},
    {local:{...allowed,[traffic]:'decline'}},{local:{...allowed,[traffic+'_google']:'with-source'}},
    {local:{...allowed,[traffic+'_digital_google']:'yes'}},{nav:{doNotTrack:'1'}},{nav:{globalPrivacyControl:true}},
    {nav:{msDoNotTrack:'1'}},{config:{}},{config:{storeTraffic:false,growthTracking:false}},{config:{storeTraffic:true}},
    {blocked:true},{frame:true},{rendered:false},{origin:'https://other.invalid'},{canonical:'/digital/greetings'},
    {query:'?invite=private'},{query:'?q=search'},{hash:'#order/private'},{path:'/stl-files'},{path:'/invitations/index.html'},
    {path:'/digital/private'},{path:'/digital/stl-kit/private'},{path:'/checkout'},{storage:{[tab]:'broken'}},
    ...[{last:now-1800000},{last:now+1},{id:'bad'},{channel:'CA'},{assistant:'yes'}]
      .map(invalid=>({storage:{[tab]:JSON.stringify({...session,...invalid})}}))]) {
    const b=await load({local:allowed,storage:localSession,...opts});
    b.click();
    assert.deepEqual(b.events(),[],JSON.stringify(opts));
    assert.deepEqual(b.writes,[]);
  }
});

test('page-only opt-in expires on leaving or inactivity, can be withdrawn, never persists or reads chat contents',async()=>{
  for(const reason of ['turnOff','expiry','pagehide','decline','privacy']){
    const local={};
    const b=await load({local,query:'?utm_source=ig&utm_campaign=secret',hash:'#digital-catalogue'});
    assert.equal(b.controls().name,'details');
    assert.equal(b.controls().open,undefined);
    b.press(false);
    b.click();
    assert.equal(b.events().length,0);
    b.press();
    b.click();
    assert.deepEqual(b.events().map(e=>[e.kind,e.channel]),[['visit','instagram'],['whatsapp','instagram']]);
    assert.equal(b.events()[0].session,b.events()[1].session);
    b.refresh();
    if (reason==='turnOff') b.press();
    if (reason==='expiry') b.advance(1800000);
    if (reason==='pagehide') b.handlers.pagehide();
    if (reason==='decline') local[traffic]='decline';
    if (reason==='privacy') b.window.navigator.globalPrivacyControl=true;
    b.click();
    assert.equal(b.events().length,2,reason);
    assert.deepEqual(b.writes,[]);
    assert.equal(b.timers.size,0);
  }
  const assistant=await load({ref:'https://chatgpt.com/c/private'});
  assistant.press();
  assert.equal(assistant.events()[0].channel,'ai_assistant');
});

test('late withdrawal, expiry and changes to order-linked consent fail closed',async()=>{
  const local={...allowed};
  const b=await load({local,storage:localSession,duringConfig:()=>{local[traffic]='decline';}});
  b.click();
  assert.equal(b.events().length,0);
  const expires=await load({local:allowed,storage:localSession});
  expires.advance(1795000);
  expires.click();
  assert.equal(expires.events().length,1);
  const growth=await load({local:{snera_measurement_v1:'allow',snera_measurement_v1_steps:'yes'},
    storage:{snera_measurement_tab_v1:JSON.stringify({...session,assistant:true,campaign:'private'})},
    config:{growthTracking:true,storeTraffic:true}});
  growth.click();
  assert.equal(growth.events().length,2);
  assert.notEqual(growth.events()[0].session,session.id);
  assert.equal(growth.events()[0].channel,'ai_assistant');
  assert.doesNotMatch(JSON.stringify(growth.events()),/private/);
  growth.handlers.storage({key:'snera_measurement_v1'});
  growth.click();
  assert.equal(growth.events().length,2);
  assert.deepEqual(growth.writes,[]);
});

test('store API accepts only the public international quote paths and visit or WhatsApp kinds',async()=>{
  let receive;
  const records=[];
  const router={get(){},post(route,...handlers){if(route==='/store-traffic/events')receive=handlers.at(-1);}};
  const deps={express:{Router:()=>router,json(){}},mongoose:{Schema:class{},model:()=>({
    createCollection:async()=>{},createIndexes:async()=>{},create:async value=>records.push(value)})},
    '../data/dailyPaths.json':require('../backend/data/dailyPaths.json'),
    '../middleware/auth':()=>{},'../middleware/requestLimit':()=>()=>{},'../models/Admin':{}};
  vm.runInNewContext(read('backend/routes/storeTraffic.js'),{process:{env:{NODE_ENV:'production'}},module:{},require:k=>deps[k]});
  async function submit(body,headers={}) {
    let code;
    await receive({body,get:k=>({Origin:'https://snera.in',...headers})[k]},{set(){},sendStatus:n=>{code=n;}});
    return code;
  }
  for (const path of pages) {
    const b=await load({path,local:allowed,storage:localSession});
    b.click();
    for(const e of b.events())assert.equal(await submit(e),204);
  }
  assert.equal(records.length,10);
  const sample=JSON.parse(JSON.stringify(records[0]));
  for(const change of [{consent:false},{stl:true},{kind:'payment_verified'},{kind:'enquiry'},{kind:'preview'},{kind:'product'},
    {kind:'stl_download'},{channel:undefined},{channel:'CA'},{product:'phone'},{market:'CA'},{quote:'private'},
    {digital:'/digital/stl-kit?market=US'},{digital:'/digital/stl-kit#private'},{digital:'/digital/other'},{digital:'/digital/'},
    {digital:'/digital/custom-stl/suffix'}]) assert.equal(await submit({...sample,...change}),400,JSON.stringify(change));
  for(const h of [{Origin:'https://elsewhere.invalid'},{'Sec-GPC':'1'},{DNT:'1'},{'User-Agent':'bot'}])assert.equal(await submit(sample,h),204);
  assert.equal(records.length,10);
});
