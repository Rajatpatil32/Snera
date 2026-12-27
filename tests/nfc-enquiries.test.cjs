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

test('NFC Studio uses one search destination, product images and visible answers',()=>{
 const nfc=require('../backend/data/personalisedNfc.json');
 const products=['Instagram','Kitten','Photo','Dog'].map(label=>({_id:label,slug:label.toLowerCase()+'-nfc-keychain',name:label+' NFC Keychain',category:'Gifts',price:299,isActive:true,description:'Example design'}));
 products.push({_id:'other',name:'Ordinary gift',slug:'plain-gift',category:'Gifts',price:299,isActive:true});
 products.push({_id:'more',name:'Gift box',slug:'gift-box',category:'Gifts',price:299,isActive:true});
 const {pages}=buildManifest(products,[{slug:'gifts',name:'Gifts',isActive:true}]);
 const hub=pages.find(p=>p.path===nfc.path);
 assert.ok(nfc.title.length<=60 && nfc.description.length<=160);
 assert.equal((hub.body.match(/<h1>/g)||[]).length,1);
 assert.deepEqual(hub.images,[nfc.image,...nfc.products.map(p=>p.image)].map(img=>'https://snera.in'+img));
 assert.match(hub.body,/href="\/collection\/browse-nfc-keychains"/);
 const collection=pages.find(p=>p.path==='/collection/browse-nfc-keychains');
 assert.ok(collection?.indexable);
 assert.match(collection.body,/href="\/personalised-nfc#nfc-keychain"/);
 assert.match(collection.body,/wa\.me\/918602086006/);
 assert.doesNotMatch(collection.body,/wa\.me\/919009651839/);
 const schemas=[...hub.head.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)].map(m=>JSON.parse(m[1]));
 const faq=schemas.find(s=>s['@type']==='FAQPage');
 assert.equal(faq.mainEntity.length,nfc.questions.length);
 for(const {name,acceptedAnswer} of faq.mainEntity){
   assert.ok(hub.body.includes(name));
   assert.ok(hub.body.includes(acceptedAnswer.text));
 }
});

const fs = require('node:fs');
const vm = require('node:vm');

test('Studio GA4 events require detailed consent and omit customer text and query parameters',()=>{
 const host={document:{createElement:()=>({}),head:{appendChild:()=>{}}}};
 const location={origin:'https://snera.in',pathname:'/personalised-nfc',search:'?name=private',hash:'#nfc-review'};
 const document={createElement:()=>({contentWindow:host,remove:()=>{}}),body:{appendChild:()=>{}}};
 const ctx=vm.createContext({document,window:{location},URL,URLSearchParams});
 vm.runInContext(fs.readFileSync('frontend/src/utils/shopAnalytics.js','utf8').replace(/^export /gm,''),ctx);
 ctx.shopEvent('visit',null,false,false);
 assert.equal(host.dataLayer,undefined);
 ctx.shopEvent('visit',null,false,true);
 ctx.shopEvent('whatsapp','private',false,true);
 const events=Array.from(host.dataLayer).filter(a=>a[0]==='event');
 assert.deepEqual(events.map(a=>a[1]),['page_view','whatsapp_click']);
 for(const event of events) assert.equal(event[2].page_location,'https://snera.in/personalised-nfc');
 assert.doesNotMatch(JSON.stringify(host.dataLayer),/private|nfc-review/);
});

test('studio click and visit honour Google opt-in and withdrawal independently of store counting',async()=>{
 const storage = new Map();
 const host = {document:{createElement:()=>({}),head:{appendChild:()=>{}}}};
 const window = {location:{origin:'https://snera.in',pathname:'/personalised-nfc',search:'?message=private'},dispatchEvent:()=>{}};
 const context=vm.createContext({window,navigator:{},process:{env:{}},Event:class {},URL,URLSearchParams,
   document:{createElement:()=>({contentWindow:host,remove:()=>{}}),body:{appendChild:()=>{}}},
   localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
   API:{get:async()=>({data:{storeTraffic:true}})}});
 for(const name of ['shopAnalytics','growth']) vm.runInContext(fs.readFileSync('frontend/src/utils/'+name+'.js','utf8')
   .replace(/^import .*$/gm,'').replace(/^export /gm,''), context);
 context.startGrowth();
 await new Promise(resolve=>setImmediate(resolve));
 context.trackGrowth('visit');
 context.setGrowthChoice('allow',false);
 context.trackGrowth('whatsapp');
 assert.equal(host.dataLayer,undefined);
 context.setGrowthChoice('allow',true);
 context.trackGrowth('visit');
 context.trackGrowth('whatsapp');
 context.setGrowthChoice('decline');
 context.trackGrowth('whatsapp');
 assert.deepEqual(Array.from(host.dataLayer).filter(a=>a[0]==='event').map(a=>a[1]),['page_view','whatsapp_click']);
 assert.doesNotMatch(JSON.stringify(host.dataLayer),/message|private/);
});

test('four NFC covers match their catalogue, SEO and thumbnail, while newer admin images take precedence',()=>{
 const {publicProduct,card,listingCard,collectionCard}=require('../backend/services/catalogueCards');
 const {getImages}=require('../backend/services/seo');
 const covers=Object.entries(require('../backend/services/studio.json')).filter(([,v])=>v[2]==='nfc');
 assert.equal(covers.length,4);
 for(const [slug,[source,url]] of covers){
  const p={slug,images:[source],description:'Test item',name:'NFC gift',price:299,seo:{ogImage:source},homepageImage:source};
  const bytes=fs.readFileSync('frontend/public'+new URL(url).pathname);
  assert.equal(bytes.subarray(8,12).toString(),'WEBP');
  assert.equal(url,'https://snera.in/studio/'+require('node:crypto').createHash('sha256').update(bytes).digest('hex').slice(0,16)+'.webp');
  for(const project of [publicProduct,card,listingCard,collectionCard]){
   assert.equal(project(p).images[0],url);
   assert.equal(project({...p,images:['changed'],homepageImage:'changed'}).images[0],'changed');
   assert.equal(project({...p,slug:'ordinary'}).images[0],source);
  }
  const item=publicProduct(p);
  assert.match(item.description,/AI-generated design preview/);
  assert.equal(item.seo.ogImage,url);
  assert.equal(getImages(item)[0].url,url);
  assert.deepEqual(p.images,[source]);
 }
});
