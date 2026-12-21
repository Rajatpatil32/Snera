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

const bumper = {
  name: 'iPhone 13–17 Pro Series to iPhone 18 Pro Converter with Side Bumper | Camera & Frame Upgrade Kit',
  slug: 'iphone-13-17-pro-series-to-iphone-18-pro-converter-with-side-bumper-camera-frame-upgrade-kit',
  category: phone.category, price: 1699,
  sizes: ['Burgundy / iPhone 13 Pro', 'Silver / iPhone 13 Pro Max', 'Glacier / iPhone 16', 'Black / iPhone 17'],
  soldSizes: ['Glacier / iPhone 16'],
  description: 'Explore Converter at SNERA. Choose the available options that suit your device or accessory needs.\n\n' +
    'Available catalogue options: iPhone 16 Plus. Check the selected option before ordering.\n\n' +
    'Transform Your iPhone into the iPhone 17 Pro Look Instantly. Compatible Models: iPhone 16 Plus.\n\nKeep this seller note.',
};

test('converter design, exact in-stock models, price and finishes agree across search and visible copy', () => {
  const focus = 'iPhone 13–17 Pro Series to 2';
  const oldTitle = focus + ' | SNERA';
  const oldDescription = focus + '. Explore the listed device and accessory options. Options: Burgundy / iPhone 13 Pro, Silver / iPhone 13 Pro Max, Glacier / iPhone';
  const meta = { focusKeyword: focus, keywords: [focus, focus + ' India', 'accessories'], imageAlt: bumper.name,
    metaTitle: oldTitle, ogTitle: oldTitle, metaDescription: oldDescription, ogDescription: oldDescription };
  const seo = buildProductSeo({ ...bumper, seo: meta });
  assert.match(seo.title, /iPhone 18 Pro Style Converter Kit with Side Bumper/);
  assert.match(seo.description, /₹1,699.*3 models.*iPhone 13 Pro and iPhone 13 Pro Max/);
  assert.ok(seo.description.length <= 160);
  assert.equal(seo.og.title, seo.title);
  assert.equal(seo.og.description, seo.description);
  assert.doesNotMatch([seo.focusKeyword, ...seo.keywords].join(' '), /series to 2/i);
  assert.ok(seo.keywords.includes('accessories'));
  assert.match(seo.longDescription, /iPhone 18 Pro Style/);
  assert.match(seo.longDescription, /iPhone 17\./);
  assert.match(seo.longDescription, /Keep this seller note\.$/);
  assert.doesNotMatch(seo.longDescription, /17 Pro Look|iPhone 16|Glacier|iPhone 13[,.]/);
  assert.equal(seo.jsonLd.product.description, seo.longDescription);
  const standardModel = seo.faq.find(({ q }) => q.includes('standard iPhone 13'));
  assert.match(standardModel.a, /no option for the standard iPhone 13.*iPhone 13 Pro and iPhone 13 Pro Max/);
  assert.ok(seo.jsonLd.faq.mainEntity.some(e => e.acceptedAnswer.text === standardModel.a));
  const updated = buildProductSeo({ ...bumper, sizes: [...bumper.sizes, 'Blue / iPhone 13'] });
  assert.ok(!updated.faq.some(({ q }) => q.includes('standard iPhone 13')));
  assert.deepEqual(seo.sizes, bumper.sizes);
  assert.equal(meta.metaTitle, oldTitle);
  const sold = buildProductSeo({ ...bumper, soldSizes: bumper.sizes });
  for (const copy of [sold.description, sold.longDescription]) {
    assert.match(copy, /out of stock/);
    assert.doesNotMatch(copy, /iPhone 13|Available models|Available colours/);
  }
});

test('distinguish the ring case from the bumper while keeping seller overrides and unrelated converters intact', () => {
  const ring = { ...bumper,
    name: 'iPhone 13–17 Pro Series to iPhone 18 Pro Converter Case – Camera Ring Upgrade Adapter',
    slug: 'iphone-13-17-pro-series-to-iphone-18-pro-converter-case-camera-ring-upgrade-adapter',
    description: bumper.description.replace(/Transform Your iPhone.*/, '✨ 𝗖𝗢𝗡𝗩𝗘𝗥𝗧𝗘𝗥 𝗖𝗔𝗦𝗘 𝗙𝗢𝗥 𝗜𝗣𝗛𝗢𝗡𝗘 — legacy copy'),
  };
  const seo = buildProductSeo(ring);
  assert.match(seo.title, /Converter Case with Camera Ring/);
  assert.doesNotMatch(seo.longDescription, /legacy copy|bumper/i);
  assert.match(seo.longDescription, /Keep this seller note/);
  const manual = buildProductSeo({ ...ring, seo: { metaTitle: 'Seller title', metaDescription: 'Seller description' }, description: 'Seller copy' });
  assert.equal(manual.title, 'Seller title');
  assert.equal(manual.description, 'Seller description');
  assert.equal(manual.longDescription, 'Seller copy');
  assert.match(buildProductSeo({ ...ring, slug: 'unrelated' }).longDescription, /legacy copy/);
});

test('each public shell loads the same local WhatsApp helper exactly once', () => {
  for (const file of ['frontend/public/index.html', 'frontend/scripts/wedding-pages.cjs',
    'invitations/public/index.html', 'invitations/public/weddings.html']) {
    const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    assert.equal(source.split('src="/snera-help.js"').length, 2, file);
  }
});
