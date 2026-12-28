'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { publicProduct, projectProduct, withBuyerDescription } = require('../backend/services/catalogueCards');
const { buildProductSeo, productDetails, POLICY } = require('../backend/services/seo');
const { buildGoogleFeed } = require('../backend/services/googleFeed');
const { buildManifest } = require('../backend/services/seoRender');

const phone = {
  _id: 'testcase', slug: 'flower-clear-case', name: 'Flower Clear Case', price: 450,
  isActive: true, category: 'Phone Cases & Accessories', images: ['https://cdn.snera.in/images/sample.webp'],
};
const lead = 'Explore Flower Clear Case at SNERA. Choose the available personalisation options for your design.\n\n';
for (const badge of [' | 🚚 Free Shipping', ' 🚚 Free Delivery | 💎 Glass', ' 🚚 Free Shipping | 🎁 Print']) {
  test('shipping policy takes precedence over imported badge ' + badge, () => {
    const p = { ...phone, description: lead + 'Seller notes.' + badge + '\n\nDesign preview.' };
    const s = buildProductSeo(p), projected = projectProduct(p);
    const { xml, count } = buildGoogleFeed([p]);
    const { body } = buildManifest([p], []).pages.find(row => row.path === '/product/' + phone.slug);
    assert.equal(count, 1);
    assert.equal(projected.description, p.description);
    assert.ok(p.description.includes(badge));
    for (const text of [s.longDescription, s.jsonLd.product.description, body, xml,
      publicProduct(p).description, withBuyerDescription(projected).description]) {
      assert.doesNotMatch(text, /🚚 Free (Shipping|Delivery)/);
      assert.match(text, /Seller notes\./);
      assert.match(text, /Design preview/);
      if (badge.includes('Print')) assert.match(text, /Print/);
    }
    assert.equal(s.jsonLd.product.offers.shippingDetails.shippingRate.value, POLICY.standardShippingFee);
  });
}
test('retains qualified shipping terms, non-imported descriptions and other categories', () => {
  for (const p of [
    { ...phone, description: lead + 'Checkout | 🚚 Free Shipping from ₹999' },
    { ...phone, description: 'Custom offer | 🚚 Free Shipping' },
    { ...phone, category: 'Gifts', description: lead + 'Seller notes | 🚚 Free Shipping' },
  ]) {
    assert.equal(publicProduct(p).description, p.description);
    assert.equal(productDetails(p).original, p.description);
  }
});
test('feed and schema agree on explicit finishes without classifying phones as garment sizes', () => {
  const p = { ...phone, sizes: ['Red / iPhone 14', 'iPhone 15 / pink rainbow', 'iPhone 16', 'other'] };
  const s = buildProductSeo(p);
  const { xml } = buildGoogleFeed([p]);
  const items = xml.split('<item>').slice(1);
  const variants = s.jsonLd.product.hasVariant;
  assert.equal(items.length, 4);
  assert.match(s.imageNotice, /shared across colours/);
  assert.deepEqual(variants.map(v => v.color), ['Red', 'pink rainbow', undefined, undefined]);
  variants.forEach((v, i) => {
    assert.equal(items[i].match(/<g:color>(.*?)<\/g:color>/)?.[1], v.color);
    assert.ok(items[i].includes('<g:id>' + v.sku + '</g:id>'));
    assert.ok(items[i].includes('<link>' + v.offers.url + '</link>'));
    assert.doesNotMatch(items[i], /<g:size>/);
  });
  assert.equal(s.jsonLd.product.variesBy, undefined);
  assert.deepEqual(buildProductSeo({...p, sizes:p.sizes.slice(0,2)}).jsonLd.product.variesBy, ['https://schema.org/color']);
  assert.equal(buildProductSeo({...p, sizes:['iPhone 13', 'iPhone 14']}).imageNotice, undefined);
  assert.equal(buildProductSeo({...p, sizes:[], colorGroups:[
    {name:'Red', images:['https://cdn.snera.in/images/red.webp']},
    {name:'Blue', images:['https://cdn.snera.in/images/blue.webp']},
  ]}).imageNotice, undefined);
});
test('Xmart retains the product type and both compatible phones while respecting manual metadata', () => {
  const p = { ...phone, slug: 'xmart-8k-borderless-tempered-glass-for-iphone-18-pro-18-pro-max',
    name: 'Xmart 8K Borderless Tempered Glass for iPhone 18 Pro & 18 Pro Max',
    sizes: ['iPhone 18 Pro', 'iPhone 18 Pro Max'] };
  const s=buildProductSeo(p);
  assert.match(s.title, /^Xmart 8K Tempered Glass for iPhone 18 Pro & Pro Max/);
  assert.equal(s.title, s.og.title);
  assert.ok(s.title.length <= 60);
  assert.equal(buildProductSeo({...p,seo:{metaTitle:'Seller title'}}).title, 'Seller title');
});
