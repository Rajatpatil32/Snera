'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {buildProductSeo}=require('../backend/services/seo');
const renderer=require('../backend/services/seoRender');
const imported=require('../backend/data/imported-catalogue.json');
const source=imported.find(p=>p.slug==='carframe-bmw-m4-sao-paulo-yellow-3d-car-frame-15487780258019');
const name='BMW M4 São Paulo Yellow 3D Car Frame – Design 2';
const cover="https://cdn.snera.in/images/snera_import_3d89db01f28de9bb5a35c9ffe1ad4058.webp";
const fixture={
  name, slug:'bmw-m4-sao-paulo-yellow-3d-car-frame-design-2', category:'3D Car Frames',
  isActive:true, sizes:['Standard'], images:[cover,'https://snera.in/studio/alternate.webp'],
  price:1999, comparePrice:2399,
  description:'Discover '+name.replace(' – ', ', ')+' in the SNERA automotive decor collection. Explore this design as a gift for a car enthusiast.\n\n'+source.description,
  seo:{ imageAlt:name }
};
test('reviewed cover and exact legacy description receive new buyer copy without changing the offer',()=>{
  const result=buildProductSeo(fixture);
  assert.match(result.longDescription,/white backing that includes a yellow car illustration/);
  assert.match(result.buyerTip.q,/illustration/);
  assert.match(result.images[0].alt,/Yellow M4/);
  assert.doesNotMatch(result.images[1].alt,/printed illustration/);
  assert.equal(result.price,1999);
  assert.equal(result.comparePrice,2399);
  assert.equal(result.inStock,true);
  assert.equal(result.canonical,'https://snera.in/product/'+fixture.slug);
  assert.equal(result.jsonLd.product.offers.price,1999);
  const page=renderer.buildManifest([fixture],[]).pages.find(x=>x.path==='/product/'+fixture.slug);
  assert.ok(page.body.includes('white backing that includes a yellow car illustration'));
  assert.ok(page.head.includes('yellow car illustration'));
});
test('editorial guard preserves seller changes and unavailable-item advice',()=>{
  const changed=buildProductSeo({...fixture,description:'Updated seller description.'});
  assert.equal(changed.longDescription,'Updated seller description.');
  const replacement=buildProductSeo({...fixture,images:['https://snera.in/new.webp']});
  assert.doesNotMatch(replacement.longDescription,/white backing that includes a yellow car illustration/);
  const custom=buildProductSeo({...fixture,seo:{...fixture.seo,metaDescription:'Seller metadata',ogDescription:'Seller social copy',imageAlt:'Seller photo caption'}});
  assert.equal(custom.description,'Seller metadata');
  assert.equal(custom.og.description,'Seller social copy');
  assert.equal(custom.imageAlt,'Seller photo caption');
  const unavailable=buildProductSeo({...fixture,soldSizes:['Standard']});
  assert.equal(unavailable.inStock,false);
  assert.match(unavailable.buyerTip.a,/out of stock/i);
});
test('Hanuman Chalisa buyer advice leads with verified opening and interior question',()=>{
  const result=buildProductSeo({name:'3D Printed Hanuman Chalisa Mini Book Keychain',slug:'3d-printed-hanuman-chalisa-mini-book-keychain',category:'Gifts',price:250,sizes:['Standard'],images:['https://snera.in/book.webp']});
  assert.match(result.buyerTip.q,/Does the Hanuman Chalisa book keychain open/);
  assert.match(result.buyerTip.a,/confirm the interior/);
  assert.ok(result.faq.some(row=>row.q.includes('STL file')&&row.a.includes('physical keychain')));
  assert.equal(result.price,250);
});
