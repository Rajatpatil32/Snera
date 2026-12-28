const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const roles=require('../frontend/src/data/nfcProfessions.json');
const nfc=require('../frontend/src/data/personalisedNfc.json');
const {shoppingGuide}=require('../frontend/src/data/shoppingGuide');
const {buildManifest}=require('../backend/services/seoRender');

test('each profession has a crawlable use, a real catalogue option, imagery and three local actions',()=>{
 assert.deepEqual(roles,require('../backend/data/nfcProfessions.json'));
 const {pages}=buildManifest([],[]);
 const page=pages.find(p=>p.path===nfc.path);
 assert.equal(roles.length,19);
 assert.equal(new Set(roles.map(r=>r.id)).size,roles.length);
 for(const r of roles){
  assert.ok(nfc.products.some(i=>i.id===r.product));
  assert.ok(page.body.includes('id="nfc-for-'+r.id+'"'));
  assert.ok(page.body.includes(r.goal));
  assert.equal(fs.readFileSync('frontend/public/images/nfc-studio/live/'+r.scene+'.webp').subarray(8,12).toString(),'WEBP');
  assert.equal(r.actions.length,3);
  for(const a of r.actions) assert.ok(a.label && a.detail && !a.url);
 }
 assert.equal(page.indexable,true);
 assert.match(page.head,/rel="canonical" href="https:\/\/snera\.in\/personalised-nfc"/);
 assert.ok(nfc.description.length<=160);
});

test('profession searches open only known demo profiles while specific product searches keep their intent',()=>{
 for(const [q,role] of [['NFC card for dentists','doctor'],['lawyer NFC visiting card','advocate'],['café nfc','cafe'],['NFC for fitness trainer','fitness'],['NFC for shop owner','retailer'],['Real estate agent NFC','real-estate'],['nfc photographer','photographer']]){
  assert.equal(shoppingGuide(q)[0],nfc.path+'#nfc-for-'+role);
  assert.ok(roles.find(r=>r.id===role));
 }
 assert.equal(shoppingGuide('NFC Google review stand for salon')[0],nfc.path+'/google-review-stand');
 assert.equal(shoppingGuide('NFC demo')[0],nfc.path+'#nfc-live');
 assert.equal(shoppingGuide('doctor appointment'),null);
});

test('preview quote keeps intended role, colour, print text and source even for long requests', async()=>{
 const asModule=src=>'data:text/javascript;base64,'+Buffer.from(src).toString('base64');
 const wa=asModule(fs.readFileSync('frontend/src/utils/whatsapp.js','utf8'));
 const {nfcEnquiryUrl}=await import(asModule(fs.readFileSync('frontend/src/utils/nfcEnquiry.js','utf8').replace("'./whatsapp'",JSON.stringify(wa))));
 for(const r of roles){
  const product=nfc.products.find(p=>p.id===r.product);
  const u=new URL(nfcEnquiryUrl(product,{quantity:'25',finish:'Custom colours',destination:product.destination,design:'आर्या & Co',link:'https://example.test/'+ 'x'.repeat(220),details:'d'.repeat(240),demo:{role:r.role,look:'Rose',goal:r.goal}}));
  assert.equal(u.origin+u.pathname,'https://wa.me/918602086006');
  const m=u.searchParams.get('text');
  for(const part of [r.role,r.goal,'Rose','आर्या & Co','Quantity: 25','price and turnaround','personalised-nfc'])assert.ok(m.includes(part));
  assert.ok(!m.includes(r.sample));
 }
});
