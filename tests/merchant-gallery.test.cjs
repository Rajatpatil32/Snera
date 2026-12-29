'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildGoogleFeed } = require('../backend/services/googleFeed');
const photo = id => 'https://cdn.snera.in/images/snera_import_' + id + '.webp';
const {photo: published} = require('../backend/services/catalogueMedia');
const reviewed = [
  ['barbie-cartoon-charger-cover-20w-18w-iphone-adapter-case-with-cable-protector',
    '71068d170fb0995492420137b58f51f6', '097ee8978d11e0fe905c6b72e32a8945'],
  ['3d-hammer-proof-iphone-screen-protector',
    'd08a989a40726d19c51d9f0666da4a5d', 'd14bb78735ccf19d574f7b42c5b9e66d'],
];

for (const [slug, cover, original] of reviewed) {
  test('Use the reviewed larger gallery photo only on the unchanged single-option listing ' + slug, () => {
    const a = photo(cover), b = photo(original), other = 'https://example.org/new.webp';
    const item = { _id:'123456789012345678901234', name:slug, slug, price:249,
      images:Object.freeze([a,other,b]), sizes:['Standard'] };
    const images = changes => Array.from(buildGoogleFeed([{ ...item, ...changes }]).xml
      .matchAll(/<g:(?:additional_)?image_link>([^<]+)</g), m => m[1]);
    const coverPhoto=published(slug,a);
    assert.deepEqual(images({}), [b,coverPhoto,other]);
    assert.deepEqual(images({ images:[other,a,b] }), [other,coverPhoto,b]);
    assert.deepEqual(images({ images:[a,other] }), [coverPhoto,other]);
    assert.deepEqual(images({ slug:'new-item' }), [a,other,b]);
    assert.equal(images({ sizes:['M','L'] })[0], coverPhoto);
    assert.equal(images({ colorGroups:[{ name:'Black', images:[other] }] })[0], other);
  });
}
