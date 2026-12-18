const test = require('node:test');
const assert = require('node:assert/strict');
const {buildManifest} = require('../backend/services/seoRender');
const phone = {slug:'phone-cases-accessories',name:'Phone Cases & Accessories'};
const gifts = {slug:'gifts', name:'Gifts', group:'gifts'};
const products = Array.from({length:16},(_,i)=>({
  _id:String(i), category:phone.name, slug:'case-'+i, price:299, isActive:true,
  name:(i<8?'iPhone':'Samsung')+' Case '+i
}));
test('active products cannot re-enable the archived phone menu or iPhone shortcuts',()=>{
  for (const collections of [[gifts],[{...phone,isActive:false},gifts]]) {
    const manifest=buildManifest(products,collections);
    assert.deepEqual(manifest.discovery.menu,[gifts]);
    assert.ok(!manifest.discovery.topics.some(t=>/phone|cases/.test(t.slug)));
    for(const path of ['/','/shop']) assert.doesNotMatch(manifest.pages.find(p=>p.path===path).body,/href="\/collection\/(browse-iphone-cases|phone-cases-accessories)"/);
  }
});
test('a published department keeps its menu position and group',()=>{
  const {discovery}=buildManifest(products,[phone,gifts]);
  assert.deepEqual(discovery.menu.map(c=>c.slug),[phone.slug,gifts.slug]);
  assert.ok(discovery.topics.some(t=>t.slug==='browse-iphone-cases'));
});
