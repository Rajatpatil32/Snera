'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { createRequire } = require('node:module');
const { JSDOM } = createRequire(require.resolve('../frontend/package.json'))('jsdom');
const script = readFileSync(require.resolve('../frontend/public/invitation-studio.js'),'utf8');

function setup(t, hash='#editor/godh', user=null) {
  const { window:w } = new JSDOM('<main id="app"><div class="actions-panel"><button id="downloadVideo">Buy HD video</button></div></main>', {
    url:'https://snera.in/invitations/index.html'+hash, runScripts:'outside-only'
  });
  t.after(()=>w.close());
  const events=[];
  const doc=w.document;
  let finish;
  w.invitationMatcher=q=>q.trim();
  w.activeTemplate={pricePaise:24900};
  w.InviteCommerce = {user,config:{checkoutEnabled:true,singlePricePaise:19900},authModal:(action,cb)=>{events.push(action);finish=cb}};
  const buy=doc.querySelector('#downloadVideo');
  buy.onclick=()=>events.push(w.InviteCommerce.user ? 'review' : 'login');
  w.eval(script);
  return {w,doc,buy,events,finish(){w.InviteCommerce.user={role:'customer'};finish()}};
}
test('guest has a direct registration path to native review, retaining the sign-in action and template price',t=>{
  const studio=setup(t);
  const {w,doc,buy,events}=studio;
  assert.equal(w.invitationMatcher('digital wedding invitation'),'wedding invitation');
  assert.equal(w.invitationMatcher('Digital e-invites'),'');
  assert.equal(w.invitationMatcher('डिजिटल शादी'),'शादी');
  assert.match(doc.querySelector('[data-invite-review]').textContent,/₹249/);
  buy.click();
  doc.querySelector('[data-invite-register]').click();
  assert.deepEqual(events,['login','register']);
  studio.finish();
  assert.deepEqual(events,['login','register','review']);
  assert.equal(doc.querySelector('[data-invite-register]'),null);
});
test('no checkout additions on admin and guest links or for admin accounts',t=>{
  for(const [hash,user] of [['#admin',null],['?invite=private#editor/godh',null],['#editor/godh',{role:'admin'}]]){
    const {doc,events}=setup(t,hash,user);
    assert.equal(doc.querySelector('[data-invite-register],[data-invite-review]'),null);
    assert.deepEqual(events,[]);
  }
});
test('leaving the editor prevents an old callback from opening review',t=>{
  const s=setup(t);
  s.doc.querySelector('[data-invite-register]').click();
  s.doc.querySelector('#app').replaceChildren();
  s.finish();
  assert.deepEqual(s.events,['register']);
});

const { discover } = require('../invitations/server/discovery');
const { landing } = require('../invitations/server/landing');
const designs = require('../invitations/server/catalog.json').map(({variant,...t},i)=>({...t,pricePaise:i%2 ? 12950 : null}));
const config = {checkoutEnabled:true,singlePricePaise:19900};
function publicPage(t, key, {enabled=true, before=true, query='', rows=designs}={}) {
  const attrs = {...config,checkoutEnabled:enabled};
  const render = key==='index' ? landing : discover;
  let html = render(key,designs,attrs.singlePricePaise,enabled);
  if (before) html = html.replace(/<small>(?:HD MP4 ₹[0-9.,]+|Preview only)<\/small>/g,'')
    .replace(/<a href="https:\/\/wa.me\/919009651839\?text=[^"]+"[^>]*>Ask on WhatsApp<\/a> or /g,'');
  const {window:w} = new JSDOM(html,{url:'https://snera.in/invitations/'+key+'.html'+query,runScripts:'outside-only'});
  t.after(()=>w.close());
  w.InviteCommerce = {config:attrs};
  w.templates = rows;
  return w;
}
test('the full directory waits for the active API catalogue and respects per-design prices',async t=>{
  const w = publicPage(t,'invitation-templates');
  const d=w.document;
  w.templates=require('../invitations/public/catalog.json');
  w.eval(script);
  assert.equal(d.querySelector('[data-invite-cost]'),null);
  w.templates=designs;
  d.querySelector('#accountLink').textContent='Sign in';
  await Promise.resolve();
  const cards=d.querySelectorAll('a.sample');
  assert.equal(cards.length,designs.length);
  for(const card of cards){
    const design=designs.find(t=>card.getAttribute('href')==='create-'+t.id+'.html');
    assert.equal(card.querySelector('small').textContent,design.category+' · '+design.language);
    assert.equal(card.querySelector('[data-invite-cost]').textContent,design.pricePaise?'HD MP4 ₹129.5':'HD MP4 ₹199');
  }
});
test('help uses only the public design and canonical URL, even with a query, fragment and special characters',t=>{
  const name='Cake & Roses <img src=x> “樂”';
  const w=publicPage(t,'create-royal-vows',{query:'?utm_source=ignored#home',rows:[{...designs[0],name}]});
  w.eval(script);
  w.eval(script);
  const links=w.document.querySelectorAll('.invite-guide a[href^="https://wa.me/"]');
  assert.equal(links.length,1);
  const url=new URL(links[0].href);
  assert.equal(url.pathname,'/919009651839');
  assert.equal(url.searchParams.get('text'),'Hi SNERA! Can you help me personalise '+name+' for my event? https://snera.in/invitations/create-royal-vows.html');
  assert.equal(links[0].rel,'noopener noreferrer');
  assert.ok(w.document.querySelector('.invite-guide a[href^="mailto:"]'));
  assert.equal(w.document.querySelector('img[src=x]'),null);
});
test('disabled checkout, private links, invalid data and updated server markup stay safe',t=>{
  const paused=publicPage(t,'index',{enabled:false});
  paused.eval(script);
  assert.equal(paused.document.querySelector('[data-invite-cost]').textContent,'Preview only');
  const privatePage=publicPage(t,'create-royal-vows',{query:'?invite=guest'});
  privatePage.eval(script);
  assert.equal(privatePage.document.querySelector('[data-invite-cost],.invite-guide a[href^="https://wa.me/"]'),null);
  const invalid=publicPage(t,'invitation-templates',{rows:[{...designs[0],pricePaise:-12},{...designs[1],active:false}]});
  invalid.eval(script);
  assert.equal(invalid.document.querySelector('[data-invite-cost]'),null);
  for(const key of ['index','invitation-templates','create-royal-vows']){
    const w=publicPage(t,key,{before:false});
    const source=w.document.querySelector('.studio-landing').innerHTML;
    w.eval(script);
    assert.equal(w.document.querySelector('.studio-landing').innerHTML,source);
  }
});
