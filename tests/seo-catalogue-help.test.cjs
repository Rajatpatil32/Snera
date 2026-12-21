'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildProductSeo } = require('../backend/services/seo');
const phone = {
  name: 'Case', slug: 'case', price: 499, category: 'Phone Cases & Accessories',
  colorGroups: [{ name: 'Default', isDefault: true }],
  sizes: ['Blue / iPhone 15', 'iPhone 16 / Gold', 'Black / iPhone 17'],
  soldSizes: ['Black / iPhone 17'],
};

test('use explicit finishes without changing selectors or treating models as sizes', () => {
  const { jsonLd, longDescription } = buildProductSeo({ ...phone,
    description: 'Explore Case at SNERA. Choose the available options that suit your device or accessory needs. Available catalogue options: A, B. Check the selected option before ordering. Soft touch.',
  });
  const g = jsonLd.product;
  assert.deepEqual(g.variesBy, ['https://schema.org/color']);
  assert.deepEqual(g.hasVariant.map(v => v.color), ['Blue', 'Gold', 'Black']);
  assert.ok(g.hasVariant.every(v => !v.size && !v.name.includes('Default')));
  assert.deepEqual(g.hasVariant.map(v => new URL(v.offers.url).searchParams.get('size')), phone.sizes);
  assert.match(longDescription, /Soft touch\.$/);
  assert.doesNotMatch(longDescription, /Explore Case|catalogue options|Default/);
  const modelOnly = buildProductSeo({ ...phone, sizes: ['iPhone 15', 'iPhone 16'], description: 'Custom seller notes.' });
  assert.equal(modelOnly.longDescription, 'Custom seller notes.');
  assert.equal(modelOnly.jsonLd.product.variesBy, undefined);
  assert.ok(modelOnly.jsonLd.product.hasVariant.every(v => !v.size && !v.color));
});

test('only measured accessory options are marked as physical sizes', () => {
  const group = buildProductSeo({ ...phone, sizes: ['38-41 mm', '42-49 mm'] }).jsonLd.product;
  assert.deepEqual(group.variesBy, ['https://schema.org/size']);
  assert.deepEqual(group.hasVariant.map(v => v.size), ['38-41 mm', '42-49 mm']);
});

test('each public shell loads the same local WhatsApp helper exactly once', () => {
  for (const file of ['frontend/public/index.html', 'frontend/scripts/wedding-pages.cjs',
    'invitations/public/index.html', 'invitations/public/weddings.html']) {
    const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    assert.equal(source.split('src="/snera-help.js"').length, 2, file);
  }
});
