const assert = require('node:assert/strict');
const seo = require('../services/seo');
const { buildBlogPage, renderCollectionBody } = require('../services/seoRender');

test('boolean catalogue flags never appear as sizes', () => {
  for (const size of ['TRUE', ' False ', true, false]) assert.equal(seo.optionLabel(size), '');
  assert.equal(seo.optionLabel('XL'), 'XL');
});

test('article titles include the brand once', () => {
  for (const title of ['Gift ideas', 'Gift ideas | SNERA', 'Gift ideas | SNERA Gifts']) {
    const page = buildBlogPage({ title, slug: 'gift-ideas', content: '<p>Ideas</p>' });
    const expected = title === 'Gift ideas' ? 'Gift ideas | SNERA' : title;
    assert.ok(page.head.includes('<title>' + expected + '</title>'));
  }
});

test('collection HTML includes bounded thumbnails and keeps every product link', () => {
  const products = Array.from({ length: 8 }, (_, i) => ({
    name: 'Photo & name ' + i, slug: 'case-' + i, price: 399, images: ['/images/case-' + i + '.webp'],
  }));
  const html = renderCollectionBody({ h1: 'Cases', breadcrumbs: [] }, products);
  assert.equal((html.match(/<img /g) || []).length, 6);
  assert.ok(html.includes('Photo &amp; name 0'));
  for (const p of products) assert.ok(html.includes('/product/' + p.slug));
});

test('personalisation advice appears only on a populated phone case collection', () => {
  const collection = { name: 'Personalised cases', slug: 'browse-personalised-phone-cases' };
  const empty = seo.buildCollectionSeo(collection, []);
  assert.equal(empty.guide, undefined);
  assert.equal(empty.indexable, false);
  const page = seo.buildCollectionSeo(collection, [{ name: 'Photo case', slug: 'photo-case' }]);
  assert.match(page.guide, /camera cutout/);
  assert.match(page.guide, /Polaroid collage/);
});
