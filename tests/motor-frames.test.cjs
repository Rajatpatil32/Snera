const test=require('node:test');
const assert=require('node:assert/strict');
const {products,publish}=require('../backend/services/motorFrames');
const Product=require('../backend/models/Product');
const {priceOrder}=require('../backend/services/orderPricing');
test('six physical frame listings with server-side prices',async()=>{
  assert.equal(new Set(products.map(x=>x.slug)).size,6);
  assert.deepEqual(products.map(x=>x.price),[1999,1999,2499,4999,2499,5999]);
  for(const row of products){
    const doc=new Product(row);
    await doc.validate();
    const result=priceOrder({products:[doc.toObject()],items:[{productId:String(doc._id),size:'Standard',qty:1,price:1}],collections:[{name:row.category,group:'gifts'}]});
    assert.ok(result.ok,result.errors.join(','));
    assert.equal(result.subtotal,row.price);
    assert.equal(result.items[0].image,row.images[0]);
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
  assert.equal(items.length,6);
  assert.equal(ids.size,7);
  assert.equal(items[0].price,2000);
});
