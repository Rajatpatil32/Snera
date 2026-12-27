'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {buildManifest}=require('../backend/services/seoRender');

test('crawlable NFC snapshots point only to the tech team; ordinary product and pack keep general WhatsApp',()=>{
 const base={category:'Gifts',price:299,isActive:true,description:'Example test product'};
 const products=[
  {...base,_id:'nfc1',slug:'instagram-profile-nfc-keychain',name:'Instagram Profile NFC Keychain'},
  {...base,_id:'nfc2',slug:'custom-tag',name:'Custom tag',tags:['nfc']},
  {...base,_id:'ordinary',slug:'plain-keychain',name:'Plain keychain'}
 ];
 const {pages}=buildManifest(products,[{slug:'gifts',name:'Gifts',isActive:true}]);
 const body=path=>pages.find(p=>p.path===path).body;
 for(const path of ['/personalised-nfc','/build-your-nfc-pack','/product/instagram-profile-nfc-keychain','/product/custom-tag']){
  assert.match(body(path),/wa\.me\/918602086006/);
  assert.doesNotMatch(body(path),/wa\.me\/919009651839/);
  if(path.startsWith('/product/')) assert.ok(body(path).includes('data-snera-nfc-product="'+path+'"'));
 }
 for(const path of ['/build-your-bag-charm-pack','/product/plain-keychain','/stl-files','/contact']){
  assert.match(body(path),/wa\.me\/919009651839/);
  assert.doesNotMatch(body(path),/wa\.me\/918602086006/);
  assert.doesNotMatch(body(path),/data-snera-nfc-product=/);
 }
 const hub=pages.find(p=>p.path==='/personalised-nfc');
 assert.equal(hub.indexable,true);
 assert.match(hub.head,/rel="canonical" href="https:\/\/snera\.in\/personalised-nfc"/);
 assert.doesNotMatch(hub.head,/"@type":"Product"/);
 assert.match(hub.body,/Sample QR codes are illustrative/);
});
