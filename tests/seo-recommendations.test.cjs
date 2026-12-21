'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { relatedProducts, buildManifest } = require('../backend/services/seoRender');

const item = (slug, name, category = 'Gifts') => ({ _id: slug, slug, category, name, price: 449 });
const slugs = rows => rows.map(p => p.slug);

test('every peer gets a link, even with many identical scores and a different API order', () => {
  const rows = Array.from('abcdefghijkl', id => item(id, 'Personalised Keychain'));
  const solo = item('solo', 'Personalised Keychain', 'Other');
  const lookup = relatedProducts([...rows, solo]);
  assert.deepEqual(lookup(solo), []);
  assert.deepEqual(relatedProducts([])(solo), []);
  for (const [i, current] of rows.entries()) {
    const recommendations = lookup(current);
    const apiPeers = [solo, ...rows].filter(p => p.slug !== current.slug).reverse();
    assert.deepEqual(slugs(relatedProducts(apiPeers)(current)), slugs(recommendations));
    assert.equal(recommendations.length, 6);
    assert.equal(new Set(slugs(recommendations)).size, 6);
    assert.ok(recommendations.every(p => p.category === current.category && p !== current));
    assert.equal(recommendations[0], rows[(i + 1) % rows.length]);
  }
});

test('a less similar neighbouring item takes at most one place behind the strongest model matches', () => {
  const frame = (slug, name) => item(slug, name, '3D Car Frames');
  const first = frame('a', 'BMW M4 3D Car Frame');
  const neighbour = frame('b', 'Sports Car Print');
  const matches = Array.from('cdefghij', id => frame(id, 'BMW M4 3D Car Frame Design ' + id));
  const peers = [neighbour, ...matches];
  const expected = [...matches.slice(0, 5), neighbour];
  assert.deepEqual(relatedProducts([first, ...peers])(first), expected);
  assert.deepEqual(relatedProducts(peers)(first), expected);
  assert.deepEqual(relatedProducts([first, neighbour])(first), [neighbour]);
});

test('public topic discovery is distinct from archived navigation and excludes unpublished products', () => {
  const category = 'Phone Cases & Accessories';
  const phone = { slug: 'phone-cases-accessories', name: category, isActive: false };
  const phones = Array.from({ length: 16 }, (_, i) =>
    item('case-' + i, (i < 8 ? 'iPhone' : 'Samsung') + ' Case ' + i, category));
  const hidden = [
    { ...item('archived', 'iPhone Case', category), isActive: false },
    { ...item('draft', 'iPhone Case', category), seo: { noIndex: true } },
    { ...item('duplicate', 'iPhone Case', category), seo: { canonicalUrl: 'https://snera.in/product/case-0' } },
  ];
  const { pages, discovery } = buildManifest([...phones, ...hidden], [phone]);
  assert.deepEqual(discovery.menu, []);
  assert.deepEqual(discovery.topics, []);
  assert.deepEqual(slugs(discovery.allTopics).sort(), ['browse-iphone-cases', 'browse-samsung-cases', phone.slug].sort());
  for (const topic of discovery.allTopics) {
    assert.ok(pages.some(page => page.path === '/collection/' + topic.slug && page.indexable));
  }
  const inbound = new Set();
  for (const page of pages.filter(p => p.indexable && p.path.startsWith('/product/'))) {
    for (const [, slug] of page.body.matchAll(/href="\/product\/([^"]+)"/g)) inbound.add(slug);
  }
  assert.deepEqual([...inbound].sort(), slugs(phones).sort());
});
