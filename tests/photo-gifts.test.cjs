const test=require('node:test');
const assert=require('node:assert/strict');
const {catalogue,publish}=require('../backend/services/photoGifts');
const {buildProductSeo}=require('../backend/services/seo');
test('three personalised gifts are made to order with matching photos and prices',async()=>{
  const items=[], records=new Map();
  const models=[{findOne:()=>({lean:async()=>null}),exists:async()=>null,create:async p=>{items.push(p);return {_id:p.slug}}},{exists:async()=>true},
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

test('only the two original fold-out previews change, preserving custom artwork and copy',()=>{
  const {preview}=require('../backend/services/photoGifts');
  const old=catalogue(true);
  assert.deepEqual(old.map(preview),catalogue());
  assert.equal(preview(old[0]),old[0]);
  for(const item of old.slice(1)){
    const custom={...item,images:['/admin.webp']};
    assert.equal(preview(custom),custom);
    assert.equal(preview({...item,description:'Custom'}).description,'Custom');
    assert.equal(preview({...item,isActive:false}).images[0],item.images[0]);
  }
});
test('existing release updates only the registered images and matching metadata once',async()=>{
  const old=catalogue(true), patches=[];
  const Product={findOne:q=>({lean:async()=>old.find(p=>p.slug===q.slug)}),updateOne:async(q,u)=>patches.push(u.$set)};
  let done=false;
  const migrations={findOne:async q=>q._id.endsWith('-foldout')?done:{product:1},updateOne:async()=>{done=true}};
  await publish(Product,null,migrations);
  await publish(Product,null,migrations);
  assert.deepEqual(patches.map(p=>p['images.0']),catalogue().slice(1).map(p=>p.images[0]));
  assert.match(patches[0].description,/unfold the strip/);
  assert.deepEqual(Object.keys(patches[1]).sort(),['images.0','seo.imageAlt']);
});
