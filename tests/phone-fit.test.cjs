const test = require('node:test');
const assert = require('node:assert/strict');
const { buildProductSeo } = require('../backend/services/seo');
const { buildManifest } = require('../backend/services/seoRender');
const item = {slug:'sample-phone-cover', name:'iPhone 18 Pro Style Converter with Side Bumper',
  category:'Phone Cases & Accessories', images:['/case.webp'], price:1200, isActive:true,
  sizes:['Orange / iPhone 13 Pro','Blue / iPhone 13 Plus']};
test('fit advice uses source models and stays visible with or without JS', () => {
  const s = buildProductSeo(item);
  assert.match(s.faq[0].a,/iPhone 13 Pro/);
  assert.doesNotMatch(s.faq[0].a,/13 Plus|18 Pro/);
  const page = buildManifest([item], []).pages.find(x=>x.path===s.path);
  assert.ok(page.body.includes(s.faq[0].anchor));
  assert.ok(JSON.stringify(page.head).includes('FAQPage'));
  assert.ok(s.enquiry.message.endsWith(s.url));
});
test('art names are not phone models and seller metadata wins', () => {
  const s = buildProductSeo({...item,name:'Brother Sister Case', sizes:['Classic / Galaxy Bond'],
    seo:{metaDescription:'Custom design description', ogDescription:'Social description'}});
  assert.equal(s.description,'Custom design description');
  assert.equal(s.og.description,'Social description');
  assert.doesNotMatch(s.longDescription,/Phone models: Galaxy Bond/);
  assert.doesNotMatch(s.faq[0].a,/Galaxy Bond/);
});
