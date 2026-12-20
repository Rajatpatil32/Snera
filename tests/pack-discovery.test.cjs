const test = require('node:test');
const assert = require('node:assert/strict');
const packs = require('../backend/data/packs.json');
const {buildManifest} = require('../backend/services/seoRender');

test('pack previews and search pages describe the same two builders', () => {
  assert.deepEqual(packs, require('../frontend/src/data/packs.json'));
  assert.deepEqual(packs.map(p => new Set(p.designs).size), [36, 25]);
  const {pages} = buildManifest([], []);
  for (const pack of packs) {
    const page = pages.find(p => p.path === pack.path);
    assert.equal(page.indexable, true);
    assert.ok(page.head.includes('rel="canonical" href="https://snera.in' + pack.path + '"'));
    assert.ok(page.head.includes(pack.title));
    assert.ok(page.head.includes(pack.image));
  }
});

test('every pack offer matches checkout pricing and published shipping and customised return terms', () => {
  const { packProductJsonLd } = require('../backend/services/seo');
  const { packLine } = require('../backend/services/packPricing');
  const packSchema = require('../frontend/src/data/packSchema');
  const {pages} = buildManifest([], []);
  for (const pack of packs) {
    const expected = packProductJsonLd(pack);
    assert.deepEqual(packSchema(pack), expected);
    const page = pages.find(p => p.path === pack.path);
    const schemas = [...page.head.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)]
      .map(match => JSON.parse(match[1]));
    assert.deepEqual(schemas.find(schema => schema['@type'] === 'Product'), expected);
    assert.equal(expected.offers.length, Object.keys(pack.prices).length);
    for (const offer of expected.offers) {
      const count = Number(offer.name.replace('Pack of ', ''));
      const item = packLine(pack, {count, finish:'Keychain', surprise:true, designs:[], later:pack.tags.includes('nfc'), links:[]}, 1);
      assert.equal(offer.price, item.price);
      assert.equal(offer.availability, 'https://schema.org/InStock');
      assert.equal(offer.shippingDetails.shippingRate.value, item.price >= 999 ? 0 : 99);
      assert.equal(offer.hasMerchantReturnPolicy.returnPolicyCategory, 'https://schema.org/MerchantReturnNotPermitted');
      assert.equal(item.isCustomised, true);
    }
    assert.match(page.body, /Customised packs are excluded from standard returns/);
  }
});
