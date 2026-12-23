'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildProductSeo } = require('../backend/services/seo');
const frames = require('../backend/data/frameDetails.json');
const studio = require('../backend/services/studio');
const covers = require('../backend/services/studio.json');

test('display answers use only reviewed dimensions and distinguish prints from diecasts', () => {
  for (const [slug, {cover, facts}] of Object.entries(frames)) {
    const product = { slug, name: slug.replaceAll('-', ' '), category: '3D Car Frames',
      price: 1999, images: [cover], sizes: ['Black'] };
    const result = buildProductSeo(product);
    const format = result.faq.find(f => f.q.startsWith('What comes with')).a;
    const space = result.faq.find(f => f.q.startsWith('How much space')).a;
    assert.ok(format.includes(facts.Format || facts.Materials), slug);
    if (facts.Format) assert.doesNotMatch(format, /diecast/i);
    if (facts['Model scale']) assert.ok(format.includes(facts['Model scale']));
    for (const value of [facts.Dimensions, facts.Depth, facts.Mounting].filter(Boolean)) {
      assert.ok(space.includes(value), slug);
    }
    const properties = result.jsonLd.product.additionalProperty;
    assert.ok(properties.some(p => p.name === 'Option' && p.value === 'Black'));
    assert.ok(properties.some(p => p.name !== 'Option'));
    assert.equal(buildProductSeo({...product, images: ['replacement.webp']}).faq
      .some(f => f.q.startsWith('How much space')), false);
  }
});

test('studio preview keeps buyer-facing notice and removes only the exact legacy import summary', () => {
  const slug = 'iphone-15-pro-max-clear-case-with-magsafe';
  const name = 'iPhone 15 Pro Max Clear Case with MagSafe';
  const summary = name + '. Explore the listed device and accessory options.';
  const product = { slug, name, price: 500, category: 'Phone Cases & Accessories',
    images: [covers[slug][0]], description: 'Clear polycarbonate.\n\n' + summary,
    seo: {focusKeyword: name, imageAlt: name, metaDescription: summary + ' Shop online in India.'} };
  const seo = buildProductSeo(studio(product));
  assert.match(seo.longDescription, /Clear polycarbonate\.\n\nIllustrative case preview\./);
  assert.equal(seo.longDescription.includes(summary), false);
  const edited = studio({...product, description: product.description + ' Hand finished.'});
  assert.ok(buildProductSeo(edited).longDescription.includes(summary + ' Hand finished.'));
});
