const test=require('node:test');
const assert=require('node:assert/strict');
const {products,publish}=require('../backend/services/motorCollection');
const Product=require('../backend/models/Product');
const {priceOrder}=require('../backend/services/orderPricing');
test('motor collection visibility, options and totals',async()=>{
  assert.equal(new Set(products.map(p=>p.slug)).size,44);
  assert.equal(products.filter(p=>p.isActive).length,32);
  for(const row of products){
    const doc=new Product(row);
    await doc.validate();
    assert.equal(row.seo.noIndex,!row.isActive);
    assert.equal(row.images.length,Number(row.isActive));
    for(const size of row.sizes){
      const result=priceOrder({products:[doc.toObject()],items:[{productId:String(doc._id),size,qty:1,price:1}],collections:[{name:row.category,group:'gifts'}]});
      assert.equal(result.ok,row.isActive,row.name+result.errors.join(','));
      if(row.isActive){
        assert.equal(result.subtotal,row.price);
        const listing=require('../backend/data/frameDetails.json')[row.slug];
        assert.equal(result.items[0].image,listing.options[size]?.image || row.images[0]);
      }
    }
  }
});
test('restart preserves edits and avoids duplicates',async()=>{
  const items=[],ids=new Set(['existing']);
  let done=false;
  const P={findOne:q=>items.find(x=>x.slug===q.slug),create:p=>{const item={...p,_id:p.slug};items.push(item);return item}};
  const C={findOne:()=>({_id:1}),updateOne:(q,u)=>{u.$addToSet.products.$each.forEach(x=>ids.add(x));return {matchedCount:1}}};
  const H={findOne:()=>done,insertOne:()=>{done=true}};
  await publish(P,C,H);
  items[0].price=2000;
  await publish(P,C,H);
  assert.equal(items.length,44);
  assert.equal(ids.size,33);
  assert.equal(items[0].price,2000);
});
