const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {buildManifest} = require('../backend/services/seoRender');
const {shoppingGuide} = require('../frontend/src/data/shoppingGuide');
const studio = require('../backend/data/personalisedNfc.json');
const card = studio.products.find(p=>p.id==='multi-link');
const link = 'https://snera.in'+card.path;

test('the quoted multi-link card has one crawlable page, a visible FAQ and no invented offer',()=>{
  const {pages}=buildManifest([],[]);
  const found=pages.filter(p=>p.path===card.path);
  assert.equal(found.length,1);
  const page=found[0];
  assert.equal(page.indexable,true);
  assert.deepEqual(page.images,['https://snera.in'+card.image]);
  assert.equal((page.body.match(/<h1>/g)||[]).length,1);
  assert.ok(page.head.includes('rel="canonical" href="'+link+'"'));
  assert.ok(card.title.length<=60 && card.description.length<=160);
  assert.doesNotMatch(page.head,/"@type":"(?:Product|Offer|AggregateRating)"/);
  for(const route of ['/',studio.path]) assert.ok(pages.find(p=>p.path===route).body.includes('href="'+card.path+'"'));
  assert.deepEqual(card.actions.map(([label])=>label),['WhatsApp','Instagram','Google Reviews','Website']);
  for(const [label,title,text] of card.actions) for(const part of [label,title,text]) assert.ok(page.body.includes(part));
  const data=[...page.head.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)].map(m=>JSON.parse(m[1]));
  assert.equal(data.find(s=>s['@type']==='Service').url,link);
  assert.equal(data.find(s=>s['@type']==='BreadcrumbList').itemListElement.length,3);
  assert.deepEqual(data.find(s=>s['@type']==='FAQPage').mainEntity.map(q=>[q.name,q.acceptedAnswer.text]),card.questions);
  for(const [q,a] of card.questions) assert.ok(page.body.includes(q)&&page.body.includes(a));
  const phones=[...page.body.matchAll(/wa\.me\/(\d+)/g)].map(match=>match[1]);
  assert.deepEqual([...new Set(phones)],['918602086006']);
  const sitemap = require('../backend/routes/sitemap');
  const pagesRoute = sitemap.stack.find(layer=>layer.route?.path==='/pages.xml').route;
  let xml;
  pagesRoute.stack[0].handle({}, {set(){}, send(body){xml=body;}});
  for (const product of studio.products.filter(p=>p.path)) {
    assert.equal(xml.split(product.path+'</loc>').length,2,product.path);
  }
  for(const f of ['frontend/scripts/prerender.js','frontend/src/App.jsx','frontend/public/llms.txt'])
    assert.ok(fs.readFileSync(f,'utf8').includes(card.path),f);
});

test('search distinguishes a multi-link card from single destinations and keychains',()=>{
  for (const q of ['multi-link social card','multi link NFC','multi link qr card','social media NFC card','Instagram WhatsApp NFC','all in one nfc card'])
    assert.equal(shoppingGuide(q)?.[0],card.path,q);
  assert.equal(shoppingGuide('instagram NFC')?.[0],studio.path+'#nfc-social');
  assert.equal(shoppingGuide('Google review card')?.[0],studio.path+'/google-review-stand');
  assert.equal(shoppingGuide('social nfc keychain')?.[0],'/build-your-nfc-pack');
});

test('card quote routes to SNERA Tech and preserves selected links and the public source',async()=>{
  const source=key=>fs.readFileSync('frontend/src/utils/'+key+'.js','utf8');
  const moduleUrl=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
  const {nfcEnquiryUrl}=await import(moduleUrl(source('nfcEnquiry').replace("'./whatsapp'",JSON.stringify(moduleUrl(source('whatsapp'))))));
  const details='Buttons: WhatsApp, Website\nLinks / notes: https://example.test/a?a=x&b=y';
  const url=new URL(nfcEnquiryUrl(card,{quantity:'4',design:'Café & Co',destination:card.destination,finish:'Cobalt blue',link:'',details}));
  assert.equal(url.origin+url.pathname,'https://wa.me/918602086006');
  const m=url.searchParams.get('text');
  for(const part of [card.name,card.path,card.destination,'Café & Co','Cobalt blue',details,'Quantity: 4'])assert.ok(m.includes(part));
  assert.doesNotMatch(m,/Instagram|Google Reviews/);
});
