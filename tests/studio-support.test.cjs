'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { createRequire } = require('node:module');
const { join } = require('node:path');
const { JSDOM } = createRequire(join(__dirname,'../frontend/package.json'))('jsdom');
const script = readFileSync(join(__dirname,'../frontend/public/snera-help.js'),'utf8');
const old = 'https://wa.me/919009651839';
const current = 'https://wa.me/919407104122';
const suffix = '?text=Hi%20SNERA%21%20%2B%20A%26B&lang=en#message';
const ctl = '<a class="chat" href="'+old+suffix+'">Help</a>';
const gallery = '<main id="root"><div class="choices"></div><aside class="bespoke">'+ctl+'</aside></main>';
const faq = '<main id="app"><div class="studio-landing"><section class="studio-faq"><div>'+ctl+'</div></section></div></main>';
function load(t, path, html, admin=false) {
  const {window:w}=new JSDOM(html,{url:'https://snera.in'+path,runScripts:'outside-only',pretendToBeVisual:true});
  t.after(()=>w.close());
  w.requestAnimationFrame=()=>0;
  w.navigator.globalPrivacyControl=true;
  if(admin) w.InviteCommerce={user:{role:'admin'}};
  w.eval(script);
  return w;
}
test('support destination changes only on approved public controls, keeping the exact message',t=>{
  for(const [url,html] of [['/invitations/index.html?utm_source=search',faq],['/invitations/weddings.html',gallery]]){
    const w=load(t,url,html+ctl);
    assert.deepEqual([...w.document.querySelectorAll('a')].map(a=>a.getAttribute('href')),[current+suffix,old+suffix]);
  }
  for(const target of [current,old+'7',old+'/other','https://wa.me/918602086006','https://example.org/?next='+old]){
    const w=load(t,'/invitations/index.html',faq.replace(old,target));
    assert.equal(w.document.querySelector('a').getAttribute('href'),target+suffix);
  }
});
test('the studio can replace the public preview without adding duplicate links',async t=>{
  const w=load(t,'/invitations/index.html#design/royal-vows','<main id="app"></main>');
  w.document.getElementById('app').innerHTML='<div class="showcase"><div class="sc-links">'+ctl.replace('chat','custom-order')+'</div></div>';
  await Promise.resolve();
  assert.equal(w.document.querySelectorAll('a').length,1);
  assert.equal(w.document.querySelector('a').href,current+suffix);
});
test('private, guest, administrator, order and editor contexts keep their original links',t=>{
  for(const path of ['admin.html','index.html#admin','index.html#orders','index.html#editor/royal-vows/project','index.html?token=private','guest.html','celebrate.html','index.html#guest/shared','index.html?invite=private','weddings.html?invite=guest','weddings.html#orders']){
    const w=load(t,'/invitations/'+path,path.startsWith('weddings')?gallery:faq);
    assert.equal(w.document.querySelector('a').href,old+suffix,path);
  }
  assert.equal(load(t,'/invitations/index.html',faq,true).document.querySelector('a').href,old+suffix);
  assert.equal(load(t,'/invitations/weddings.html',gallery.replace('choices','designer')).document.querySelector('a').href,old+suffix);
});
