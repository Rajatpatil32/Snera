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
