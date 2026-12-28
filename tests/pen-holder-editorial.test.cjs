'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildProductSeo } = require('../backend/services/seo');
const { buildManifest, SNAPSHOT_VERSION } = require('../backend/services/seoRender');
const ninjaSlug = 'personalised-3d-printed-name-pen-holder';
const nameSlug = ninjaSlug + '-1';
const legacy = 'A personalised 3D printed name pen holder that adds a creative touch to any desk. Customise it with your name and favourite colours to create a unique and practical gift.';
const imageUrls = ['https://cdn.snera.in/images/snera_1796377974023_977813.webp','https://cdn.snera.in/images/snera_1796377989626_660199.webp'];
const ninja = { _id:'ninja', slug:ninjaSlug, name:'3D Printed Ninja Pen Holder', description:legacy, price:550, comparePrice:1500,
  category:'Gifts', fabric:'3D Printed PLA', isActive:true, images:imageUrls, colorGroups:[{name:'Black',images:imageUrls,isDefault:true}] };
const name = { _id:'name', slug:nameSlug, name:'Personalised 3D Printed Name Pen Holder', description:'Choose your name and confirm colours before ordering.',
  price:450, category:'Gifts', isActive:true, images:['https://cdn.snera.in/images/snera_1796378390217_220437.webp'] };
test('separate pen holder listings have accurate answers, canonical URLs and unchanged offers', () => {
  const n = buildProductSeo(ninja);
  const other = buildProductSeo(name);
  assert.match(n.longDescription,/two kneeling warrior designs/);
  assert.doesNotMatch(n.longDescription,/name pen holder|thick markers/i);
  assert.match(n.description,/Black desk figure/);
  assert.match(n.buyerTip.a,/single pen across their hands/);
  assert.match(other.buyerTip.a,/doctor-themed name stand, a large initial and a full-name design/);
  for (const [p,s] of [[ninja,n],[name,other]]) {
    assert.equal(s.canonical,'https://snera.in/product/'+p.slug);
    assert.equal(s.jsonLd.product.description,s.longDescription);
    assert.equal(s.jsonLd.product.offers.price,p.price);
    assert.equal(s.jsonLd.product.offers.availability,'https://schema.org/InStock');
    const page=buildManifest([ninja,name],[]).pages.find(x=>x.path==='/product/'+p.slug);
    assert.ok(page.indexable);
    assert.ok(page.body.includes('id="'+s.buyerTip.anchor+'"'));
    assert.ok(page.body.includes(s.buyerTip.q));
  }
  assert.ok(SNAPSHOT_VERSION >= 74);
  assert.equal(buildManifest([ninja,name],[]).snapshotVersion,SNAPSHOT_VERSION);
});
test('later seller copy and unrelated products are not overwritten',()=>{
  const edited={...ninja,description:'Seller reviewed details for this figure.',seo:{metaDescription:'New seller description.'}};
  const n=buildProductSeo(edited);
  assert.match(n.longDescription,/Seller reviewed details/);
  assert.equal(n.description,'New seller description.');
  assert.doesNotMatch(n.longDescription,/two kneeling warrior designs/);
  const changed=buildProductSeo({...ninja,images:['/new.webp'],colorGroups:[]});
  assert.doesNotMatch(changed.longDescription,/two kneeling warrior designs/);
  const unrelated=buildProductSeo({...ninja,slug:'different'});
  assert.doesNotMatch(unrelated.longDescription,/two kneeling warrior designs/);
});
