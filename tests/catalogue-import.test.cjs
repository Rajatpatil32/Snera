'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { prepareRows, insertNew } = require('../backend/scripts/import-catalogue');
const Product = require('../backend/models/Product');

const sample = {
  name: 'Blue Frame', slug: 'blue-frame', category: '3D Car Frames', price: 999,
  images: ['https://cdn.snera.in/images/blue.webp'],
};

test('both import commands reject the supplier archive before database setup', () => {
  for (const [script, ...args] of [
    ['import-catalogue.js'], ['migrate-imported-images.js', '--import-missing'],
  ]) {
    const cli = spawnSync(process.execPath, [path.resolve(__dirname, '../backend/scripts', script), ...args, '--apply'], {
      env: { ...process.env, MONGODB_URI: '', CDN_BASE_URL: '' }, encoding: 'utf8', timeout: 10000,
    });
    assert.equal(cli.status, 1);
    assert.match(cli.stderr, /clean SNERA catalogue/);
  }
});

test('check the entire source first and discard private supplier fields', () => {
  for (const change of [
    { slug: 'chaos-kitty-cat-oversized-t-shirt' },
    { slug: 'casesafe-thin-case' }, { slug: 'carframe-sports' },
    { slug: 'wheels-on-frame-chrome' }, { description: 'Sold by CaseSafe.in' },
    { images: ['https://cdn.snera.in.example.org/phone.webp'] },
    { colorGroups: [{ images: ['//vendor.example/a.jpg'] }] },
    { seo: { canonicalUrl: 'https://other.example/product/blue' } },
  ]) {
    assert.throws(() => prepareRows([sample, { ...sample, slug: 'red-frame', ...change }]), /Row 2/);
  }
  assert.throws(() => prepareRows([sample, sample]), /Duplicate/);
  const archived = { ...sample, slugHistory: ['unowned'], sourceOptions: [], sourceVariants: [{ url: 'https://vendor.example' }] };
  assert.deepEqual(prepareRows([archived]), [sample]);
  assert.deepEqual(archived.slugHistory, ['unowned']);
});

test('upsert reserves current and renamed products and cannot modify existing timestamps', async t => {
  const updates = [];
  t.mock.method(Product.collection, 'updateOne', async (filter, update, opts) => {
    updates.push({ filter, update, opts });
    return { matchedCount: 1, upsertedCount: 0 };
  });
  const result = await insertNew(Product, sample);
  assert.equal(result.upsertedCount, 0);
  assert.equal(updates.length, 1);
  const { filter, update, opts } = updates[0];
  assert.deepEqual(filter.$or, [{ slug: sample.slug }, { slugHistory: sample.slug }]);
  assert.equal(opts.upsert, true);
  assert.deepEqual(Object.keys(update), ['$setOnInsert']);
  assert.equal(update.$setOnInsert.slug, sample.slug);
  assert.ok(update.$setOnInsert.updatedAt instanceof Date);
  assert.ok(update.$setOnInsert.createdAt instanceof Date);
});
