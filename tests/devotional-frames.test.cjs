const test = require('node:test');
const assert = require('node:assert/strict');
const { catalogue, publish } = require('../backend/services/devotionalFrames');
const { buildProductSeo } = require('../backend/services/seo');
const fs = require('node:fs');
test('five distinct made-to-order previews with purchasable offers', () => {
  const rows = catalogue();
  assert.equal(new Set(rows.map(p=>p.slug)).size, 5);
  for (const p of rows) {
    const s = buildProductSeo(p);
    assert.equal(s.price, 1999);
    assert.ok(s.indexable && s.inStock && s.madeToOrder);
    assert.equal(s.jsonLd.product.offers.availability, 'https://schema.org/OnlineOnly');
    assert.ok(s.longDescription.includes('design preview'));
    assert.equal(s.canonical, 'https://snera.in/product/' + p.slug);
    assert.equal(s.image, p.images[0]);
    assert.equal(fs.readFileSync(__dirname+'/../frontend/public'+new URL(s.image).pathname).toString('ascii',8,12),'WEBP');
  }
});
test('skip existing or archived entries, respect later removals',async()=>{
  const markers = new Set(), created = [];
  const migrations = {findOne:({_id})=>markers.has(_id), updateOne:({_id})=>markers.add(_id)};
  const products = {exists:q=>q.$or[0].slug==='ganesha-3d-frame'?{_id:'archived'}:null,
    create:p=>{created.push(p.slug);return {_id:p.slug}}};
  const run=()=>publish(products,{exists:()=>true},migrations);
  await run();
  assert.equal(created.length,4);
  assert.ok(!created.includes('ganesha-3d-frame'));
  created.pop();
  await run();
  assert.equal(created.length,3);
});
test('keep car links and render the new department and five preview pages',()=>{
  const {buildManifest}=require('../backend/services/seoRender');
  const rows=catalogue().map((row,i)=>({...row,_id:String(i)}));
  const {pages}=buildManifest([...rows,{_id:'car',slug:'car-frame',category:'3D Car Frames',name:'Car frame',price:1999}],
    [{slug:'3d-car-frames',name:'3D Car Frames'}]);
  const collection=pages.find(p=>p.path==='/collection/3d-car-frames');
  assert.match(collection.body,/<h1>3D Frame<\/h1>/);
  assert.match(collection.head,/Devotional/);
  assert.match(collection.body,/href="\/product\/car-frame"/);
  for (const row of rows) {
    const page=pages.find(p=>p.path==='/product/'+row.slug);
    assert.ok(page.indexable && collection.body.includes(page.path));
    assert.match(page.body,/Made to order · Design preview/);
    assert.ok(!page.body.includes('3D Car Frames'));
  }
});
test('only the original five previews change, with matching copy and stable URLs',()=>{
  const studio = require('../backend/services/studio');
  const rows = catalogue();
  catalogue(true).forEach((old,i)=>{
    const updated = studio(old);
    assert.deepEqual(updated,rows[i]);
    assert.equal(updated.slug,old.slug);
    assert.notEqual(updated.images[0],old.images[0]);
    assert.deepEqual(studio(updated),updated);
    const edited = {...old,description:'Shop edit',images:['/photo.webp']};
    assert.equal(studio(edited),edited);
    assert.equal(studio({...old,isActive:false}).images[0],old.images[0]);
  });
});
test('update only recorded imports and never touch price, stock or unrelated items',async()=>{
  const ops=[];
  const migrations={findOne:({_id})=>_id.endsWith('-reference-previews')?null:
    _id.endsWith('ganesha-3d-frame')?{skipped:true,product:'existing'}:{product:'saved'},
    updateOne:()=>{}};
  await publish({updateOne:(filter,update)=>ops.push([filter,update])},null,migrations);
  assert.equal(ops.length,12);
  for (const [filter,update] of ops) {
    assert.equal(filter.isActive,true);
    assert.equal(filter._id,'saved');
    assert.ok(filter['images.0']);
    assert.ok(['images.0','description','seo.metaDescription'].includes(Object.keys(update.$set)[0]));
  }
});
