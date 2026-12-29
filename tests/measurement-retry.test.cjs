'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.resolve(__dirname, '../frontend/src/utils/shopAnalytics.js'),'utf8')
  .replace(/^export /gm,'');

function harness(){
  const frames=[], tags=[], timers=new Set(), statuses=[];
  let permitted=true;
  const location={origin:'https://snera.in',pathname:'/stl-files',search:'?q=private'};
  const document={
    createElement(){
      const nav={responseStatus:200}, resource={responseStatus:200};
      const host={performance:{
        getEntriesByType:()=>[nav],getEntriesByName:()=>[resource]
      },document:{referrer:'',documentElement:{id:'snera-measurement'},createElement:()=>({}),
        head:{appendChild(script){tags.push(script);}}}};
      return { contentWindow:host,nav,resource,setAttribute(){},style:{},
        remove(){this.removed=true;} };
    },
    body:{appendChild(frame){frame.contentWindow.document.URL=frame.src;frames.push(frame);}}
  };
  const script=vm.createContext({document,window:{location},URL,URLSearchParams,
    setTimeout(fn,ms){assert(ms>=500&&ms<=5000);timers.add(fn);return fn;},
    clearTimeout(fn){timers.delete(fn);}
  });
  vm.runInContext(source,script);
  const send=(kind='visit')=>script.shopEvent(kind,null,true,true,true,()=>permitted,status=>statuses.push(status));
  const load=(code=200)=>{const f=frames.at(-1);f.nav.responseStatus=code;f.onload();};
  const fail=(code=503)=>{frames.at(-1).resource.responseStatus=code;tags.at(-1).onerror();};
  const tick=()=>{for(const fn of [...timers]){timers.delete(fn);fn();}};
  return {send,load,fail,frames,tags,statuses,timers,tick,location,stop:script.stopAnalytics,
    revoke:()=>{permitted=false;},
    events:()=>Array.from(frames.at(-1).contentWindow.dataLayer||[]).filter(x=>x[0]==='event')};
}

test('A transient helper or script failure gets one consent-checked retry without duplicate events',()=>{
  for(const phase of ['helper','tag']){
    const h=harness();
    h.send();
    if(phase==='helper')h.load(503);
    else{ h.load(); h.fail(502); }
    assert.equal(h.timers.size,1);
    assert.deepEqual(h.statuses,[]);
    assert.equal(h.frames[0].removed,true);
    h.location.pathname='/shop';
    h.send();
    h.tick();
    assert.equal(h.frames.length,2);
    h.load();
    h.tags.at(-1).onload();
    assert.deepEqual(h.events().map(x=>x[2].page_location),['https://snera.in/stl-files','https://snera.in/shop']);
    assert.doesNotMatch(JSON.stringify(h.events()),/private/);
    h.fail(); // A stale error after successful execution must never resend.
    h.tick();
    assert.equal(h.frames.length,2);
    assert.equal(h.timers.size,0);
    assert.equal(h.events().length,2);
    assert.deepEqual(h.statuses,['loaded']);
  }
});

test('The retry budget ends at one failure and cannot outlive withdrawal or a private navigation',()=>{
  for(const phase of ['helper','tag']){
    for(const change of ['stop','withdraw','private','repeat']){
      const h=harness();
      const reject=()=>{ if(phase==='helper')h.load(504); else { h.load();h.fail(500); } };
      h.send();reject();
      assert.equal(h.timers.size,1);
      if(change==='stop')h.stop();
      if(change==='withdraw')h.revoke();
      if(change==='private')h.location.pathname='/order-success';
      h.tick();
      if(change==='repeat')reject();
      h.tick();
      assert.equal(h.frames.length,change==='repeat'?2:1);
      assert.equal(h.timers.size,0);
      assert(h.frames.every(f=>f.removed));
      assert.deepEqual(h.statuses,change==='repeat'?['failed']:[]);
    }
  }
});

test('Opaque errors, blocks, bad helper pages and redirects never cause a retry',()=>{
  for(const code of [0,403,404,429,undefined]){
    const h=harness();
    h.send();h.load();h.fail(code===undefined?null:code);h.tick();
    assert.equal(h.frames.length,1);
    assert.equal(h.tags.length,1);
    assert.deepEqual(h.statuses,['failed']);
  }
  for(const reason of ['wrong document','wrong URL','redirect','referrer','navigation failure']){
    const h=harness();h.send();
    const f=h.frames[0],d=f.contentWindow.document;
    if(reason==='wrong document')d.documentElement.id='root';
    if(reason==='wrong URL')d.URL='https://other.example/';
    if(reason==='redirect')f.nav.redirectCount=1;
    if(reason==='referrer')d.referrer='https://other.example/';
    if(reason==='navigation failure')f.onerror();
    else h.load(reason==='wrong document'?200:503);
    h.tick();
    assert.equal(h.tags.length,0);
    assert.equal(h.frames.length,1);
    assert(f.removed);
    assert.deepEqual(h.statuses,['failed']);
  }
});

test('Load status reports once per sequence and never after consent or route eligibility ends',()=>{
  for(const change of ['normal','revoke','stop','private']){
    const h=harness();
    h.send();h.load();
    const script=h.tags[0];
    assert.equal(script.crossOrigin,'anonymous');
    if(change==='revoke')h.revoke();
    if(change==='stop')h.stop();
    if(change==='private')h.location.pathname='/track-order';
    script.onload();script.onload();script.onerror();
    assert.deepEqual(h.statuses,change==='normal'?['loaded']:[]);
    assert.equal(h.timers.size,0);
  }
});
