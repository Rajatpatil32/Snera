const test=require('node:test');
const assert=require('node:assert/strict');
const {buildManifest}=require('../backend/services/seoRender');
const {catalogue}=require('../backend/services/keychainDrafts');
test('STL content matches crawlable HTML and every keychain has an indexable canonical page',()=>{
  const stl=require('../backend/data/stl.json');
  assert.deepEqual(stl,require('../frontend/src/data/stl.json'));
  const items=catalogue().map(({product})=>({...product,isActive:true}));
  const {pages}=buildManifest(items,[{slug:'gifts',name:'Gifts',isActive:true,products:[]}]);
  const page=pages.find(p=>p.path===stl.path);
  assert.ok(page.indexable);
  assert.match(page.head,/rel="canonical" href="https:\/\/snera.in\/stl-files"/);
  const data=Array.from(page.head.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g),m=>JSON.parse(m[1]));
  assert.ok(data.some(s=>s['@type']==='Service'));
  assert.equal(data.find(s=>s['@type']==='FAQPage').mainEntity.length,stl.questions.length);
  for(const [q] of stl.questions) assert.ok(page.body.includes(q));
  const gifts=pages.find(p=>p.path==='/collection/gifts');
  assert.ok(gifts.indexable);
  assert.ok(gifts.head.includes('<title>Personalised Gifts &amp; Keychains Online in India | SNERA</title>'));
  assert.ok(gifts.body.includes('<h1>Personalised gifts and keychains</h1>'));
  for(const item of items){
    const p=pages.find(p=>p.path==='/product/'+item.slug);
    assert.ok(p.indexable && p.head.includes('href="https://snera.in'+p.path+'"'));
    assert.ok(p.images.length && p.body.includes('href="/stl-files"'));
  }
});
