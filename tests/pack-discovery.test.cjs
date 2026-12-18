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
