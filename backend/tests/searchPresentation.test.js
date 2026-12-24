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

test('Instagram NFC guidance points to a reachable, unique answer', () => {
  const p = { name: 'Instagram Profile NFC Keychain', slug: 'instagram-profile-nfc-keychain', category: 'Gifts', price: 299, isActive: true };
  const s = seo.buildProductSeo(p);
  assert.match(s.buyerTip.a, /Instagram profile link/);
  const html = require('../services/seoRender').renderProductBody(p, s);
  assert.equal(html.split('id="' + s.buyerTip.anchor + '"').length, 2);
  assert.ok(s.faq.some(row => row.anchor === s.buyerTip.anchor));
  assert.ok(!html.includes('Have your exact spelling'));
});

test('size advice uses declared fabric weight only', () => {
  const p = { name: 'Cotton Oversized T-Shirt', slug: 'cotton-oversized-t-shirt', category: 'Outerwear', price: 899, sizes: ['M'], isActive:true };
  assert.ok(!seo.buildProductSeo(p).faq.some(f=>/GSM mean/.test(f.q)));
  const s = seo.buildProductSeo({...p, fabric:'100% Cotton 240 GSM'});
  assert.ok(s.faq.some(f=>f.q.includes('240 GSM') && f.a.includes('240 grams')));
});

test('the store and API publish the same STL guide', () => {
  assert.deepEqual(require('../data/stl.json'), require('../../frontend/src/data/stl.json'));
});

test('spoken English, Hindi and Hinglish find the matching published answer', () => {
  const {matchingAnswers} = require('../../frontend/src/data/answerSearch');
  const rows = ['How much does the keychain cost?', 'How much is one item with standard shipping in India?', 'What link should I use for an Instagram NFC keychain?', 'What does 240 GSM mean for this T-shirt?', 'How long does delivery take?'].map(q=>({q,a:''}));
  for (const [phrase,i] of [['NFC kaise use karu?',2],['डिलीवरी चार्ज क्या है',1],['How much is shipping?',1],['कितने दिन लगेंगे',4],['G S M kya hai',3],['kitne ka hai?',0]]) {
    assert.ok(matchingAnswers(rows,phrase).includes(rows[i]),phrase);
  }
  assert.deepEqual(matchingAnswers(rows,'does it have Bluetooth?'),[]);
});

test('boolean import flags never become purchase URLs or invented one-size offers', () => {
  const p = {slug:'test-tee', name:'Test tee', price: 599, sizes:['TRUE','M','L','false']};
  assert.deepEqual(seo.getVariants(p).map(v=>v.size), ['M','L']);
  assert.deepEqual(seo.getVariants({...p,sizes:['TRUE']}), []);
  assert.equal(seo.getVariants({...p,sizes:[]}).length, 1);
});

test('frame and gift comparisons link only to visible members', () => {
  for (const [slug, item, label] of [['3d-car-frames','fortuner-3d-car-frame-design-1','Compare 3D frames'],['gifts','instagram-profile-nfc-keychain','Choose a personalised gift']]) {
    const collection = {slug, name:slug};
    const p = {slug:item, name:item, price:999};
    const result = seo.buildCollectionSeo(collection,[p]);
    assert.equal(result.shoppingLinks[0].path,'/product/'+item);
    assert.ok(renderCollectionBody(result,[p]).includes(label));
    assert.ok(!seo.buildCollectionSeo(collection,[{...p,seo:{noIndex:true}}]).shoppingLinks);
    assert.ok(!seo.buildCollectionSeo(collection,[{...p,isActive:false}]).shoppingLinks);
  }
});
