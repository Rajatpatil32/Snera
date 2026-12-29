const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {buildProductSeo} = require('../backend/services/seo');
const {frameDetails} = require('../backend/services/frameDetails');
const catalogue = require('../backend/data/frameDetails.json');
const rows = [...require('../backend/services/motorFrames').products,
  ...require('../backend/services/motorCollection').products];

test('published frames have matching specs, variant links and distinct preview files', () => {
  const photos = new Set();
  let groups = 0, offers = 0;
  assert.equal(Object.keys(catalogue).length, 38);
  for (const row of rows) {
    if (!row.isActive) {
      assert.equal(catalogue[row.slug], undefined);
      continue;
    }
    const entry = frameDetails(row);
    assert.ok(entry, row.slug);
    assert.equal(frameDetails({...row, images:['other.webp']}), null);
    const meta = buildProductSeo({...row, _id:row.slug});
    assert.ok(meta.indexable);
    for (const [label,value] of Object.entries(entry.facts))
      assert.ok(meta.facts.some(f => f.label === label && f.value === value));
    const schema = meta.jsonLd.product;
    if (row.sizes.length === 1) {
      assert.equal(schema['@type'], 'Product');
      assert.equal(schema.offers.price, row.price);
      offers++;
      continue;
    }
    groups++;
    assert.equal(schema['@type'], 'ProductGroup');
    assert.ok(schema.variesBy?.length);
    assert.equal(schema.hasVariant.length, row.sizes.length);
    for (const axis of schema.variesBy) {
      const values = schema.hasVariant.map(v=>v[axis.split('/').pop()]);
      assert.ok(values.every(Boolean) && new Set(values).size > 1);
    }
    for (const v of schema.hasVariant) {
      const option = new URL(v.offers.url).searchParams.get('size');
      assert.ok(row.sizes.includes(option));
      assert.equal(v.offers.price, row.price);
      assert.equal(v.image, meta.optionImages[option]);
      const original = entry.options[option].image;
      assert.equal(v.image,require('../backend/services/catalogueMedia').photo(row.slug,original));
      const bytes = fs.readFileSync(path.join(__dirname,'../frontend/public',new URL(original).pathname));
      assert.equal(bytes.toString('ascii',8,12),'WEBP');
      photos.add(bytes.toString('base64'));
      offers++;
    }
  }
  assert.deepEqual([groups, offers, photos.size], [14,82,58]);
});
