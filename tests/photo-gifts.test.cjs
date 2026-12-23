const test=require('node:test');
const assert=require('node:assert/strict');
const {catalogue,publish}=require('../backend/services/photoGifts');
const {buildProductSeo}=require('../backend/services/seo');
test('three personalised gifts are made to order with matching photos and prices',async()=>{
  const items=[], records=new Map();
  const models=[{exists:async()=>null,create:async p=>{items.push(p);return {_id:p.slug}}},{exists:async()=>true},
    {findOne:async q=>records.get(q._id),updateOne:async(q,v)=>records.set(q._id,v.$setOnInsert)}];
  await publish(...models);
  await publish(...models);
  assert.deepEqual(items,catalogue());
  assert.deepEqual(items.map(p=>p.price),[299,399,799]);
  assert.equal(items.filter(p=>p.tags.includes('keychains')).length,2);
  for(const p of items){
    const s=buildProductSeo(p);
    assert.ok(s.indexable && s.customisable && s.photoGift && s.madeToOrder);
    assert.equal(s.jsonLd.product.offers.availability,'https://schema.org/OnlineOnly');
    assert.match(s.buyerTip.a,/order ID/);
    assert.ok(s.title.length<=60);
    assert.equal(s.image,p.images[0]);
    assert.ok(!s.faq.some(x=>x.q.includes('frame ready')));
  }
});
