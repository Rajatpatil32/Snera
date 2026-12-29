const test = require('node:test');
const assert = require('node:assert/strict');
const {buildManifest} = require('../backend/services/seoRender');
const nfc = require('../backend/data/personalisedNfc.json');
const roles = require('../backend/data/nfcProfessions.json');
const {pages} = buildManifest([],[]);
const studio = nfc.products.filter(p=>p.path);

for (const [id,slug] of [['business','business-card'],['review','google-review-stand']]) {
  const item = studio.find(p=>p.id===id);
  test(slug+' has a separate canonical, matched FAQ and quotation-only service',()=>{
    const path = '/personalised-nfc/'+slug;
    assert.equal(item.path,path);
    const found = pages.filter(p=>p.path===path);
    assert.equal(found.length,1);
    const page = found[0];
    const canonical = 'https://snera.in'+path;
    assert.equal(page.indexable,true);
    assert.deepEqual(page.images,['https://snera.in'+item.image]);
    assert.ok(item.title.length<=60 && item.description.length<=160);
    assert.ok(page.head.includes('rel="canonical" href="'+canonical+'"'));
    assert.equal((page.body.match(/<h1>/g)||[]).length,1);
    assert.ok(page.body.includes(item.h1));
    const schemas = [...page.head.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)].map(m=>JSON.parse(m[1]));
    const service = schemas.find(s=>s['@type']==='Service');
    assert.equal(service.url,canonical);
    assert.equal(service.serviceType,item.serviceType);
    assert.equal(schemas.find(s=>s['@type']==='WebPage').mainEntity['@id'],service['@id']);
    assert.equal(schemas.find(s=>s['@type']==='BreadcrumbList').itemListElement.length,3);
    assert.doesNotMatch(page.head,/"@type":"(?:Product|Offer|AggregateRating)"/);
    assert.deepEqual(schemas.find(s=>s['@type']==='FAQPage').mainEntity.map(q=>[q.name,q.acceptedAnswer.text]),item.questions);
    for (const [q,a] of item.questions) assert.ok(page.body.includes(q) && page.body.includes(a));
    const contacts = [...page.body.matchAll(/href="(https:\/\/wa\.me\/[^"]+)"/g)].map(m=>new URL(m[1]));
    assert.ok(contacts.length);
    for (const link of contacts) {
      assert.equal(link.pathname,'/918602086006');
      assert.ok(link.searchParams.get('text').includes(path));
    }
    assert.doesNotMatch(page.body,/919407104122/);
  });
  test(slug+' is cross-linked and shows only the relevant demo profiles',()=>{
    const body = path=>pages.find(p=>p.path===path).body;
    for (const path of ['/',nfc.path,'/build-your-nfc-pack',...studio.filter(p=>p!==item).map(p=>p.path)])
      assert.ok(body(path).includes('href="'+item.path+'"'),path);
    const page = body(item.path);
    for (const role of roles)
      assert.equal(page.includes('id="nfc-for-'+role.id+'"'),role.product===item.id,role.id);
    for (const [title,details,role] of item.examples) {
      assert.ok(page.includes(title) && page.includes(details));
      assert.ok(roles.some(r=>r.id===role && r.product===item.id));
    }
  });
}
