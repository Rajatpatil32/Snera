'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const {languages, message} = require('../frontend/public/wedding-message');
const {render}=require('../frontend/scripts/wedding-message.cjs');
const {buildManifest}=require('../backend/services/seoRender');

test('all language, guest and function choices produce a complete plain text message without shifting the date',()=>{
  for(const [language,l] of Object.entries(languages)) {
    for(let audience=0;audience<4;audience++)for(let event=0;event<l.events.length;event++){
      const text=message({language,audience,event,first:'A & B',second:'हर्ष',place:'Indore',date:'2028-02-29',time:'00:09'});
      for(const part of ['A & B','हर्ष','Indore',l.events[event]]) assert.ok(text.includes(part),part);
      assert.doesNotMatch(text,/undefined|Invalid|\[|null/);
      if(language==='en')assert.match(text,/29 February 2028/);
      if(event===1)assert.ok(text.includes(l.later));
    }
  }
  for(const date of ['2027-02-29','10000-01-01','','bad'])assert.match(message({date}),/\[Date\]/);
  assert.doesNotMatch(message({event:1}),/\[Venue/);
  assert.ok(message({event:6,note:'RSVP by 18 January'}).endsWith('RSVP by 18 January'));
});

test('message page is readable without JS and exposes six matching samples with a single canonical',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'snera-message-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const page=render(dir,'https://snera.in');
  assert.equal(page.path,'/wedding-invitation-message');
  const html=fs.readFileSync(path.join(dir,page.path+'.html'),'utf8');
  assert.equal((html.match(/<h1>/g)||[]).length,1);
  assert.equal(html.split('rel="canonical"').length,2);
  assert.equal(html.split('<blockquote ').length,7);
  const [web,list]=JSON.parse(html.match(/application\/ld\+json">([^<]+)/)[1])['@graph'];
  assert.equal(web.url,'https://snera.in'+page.path);
  assert.equal(list.numberOfItems,6);
  for(const item of list.itemListElement)assert.ok(html.includes('id="'+new URL(item.url).hash.slice(1)+'"'));
  for(const lang of ['hi-IN','hi-Latn-IN','mr-IN','en-IN'])assert.ok(html.includes('lang="'+lang+'"'));
  assert.ok(html.includes('href="/invitations/weddings.html"') && html.includes('href="/invitations/wedding-invitations.html"'));
  assert.doesNotMatch(html,/<form\b|invite=|\?token=/);
  const script=fs.readFileSync(path.join(__dirname,'../frontend/public/wedding-message.js'),'utf8');
  assert.doesNotMatch(script,/innerHTML|fetch\(|localStorage|sessionStorage|XMLHttpRequest/);
});

test('home, shop, digital product and collection link the maker in the initial HTML',()=>{
  const product={_id:'a',name:'Personalised video invitation',category:'Digital Video Invitations',slug:'personalized-video-invitation',price:199,productType:'digital-invitation'};
  const pages=buildManifest([product],[{name:product.category,slug:'digital-video-invitations',products:['a']}]).pages;
  for(const href of ['/','/shop','/product/'+product.slug,'/collection/digital-video-invitations']){
    assert.match(pages.find(p=>p.path===href).body,/href="\/wedding-invitation-message"/);
  }
});
