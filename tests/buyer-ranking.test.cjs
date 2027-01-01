'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { giftIdeas } = require('../frontend/src/data/customActions');
const { shoppingGuide } = require('../frontend/src/data/shoppingGuide');
const { buildManifest } = require('../backend/services/seoRender');

function productGraph(fields = {}) {
  const product = {
    slug: 'sample-keyring', name: 'Sample Keyring', category: 'Gifts', price: 315,
    images: ['https://snera.in/images/cover.webp'], seo: { imageAlt: 'Keyring on desk & bag' },
    ...fields,
  };
  const { head } = buildManifest([product], []).pages.find(p => p.path === '/product/' + product.slug);
  const objects = Array.from(head.matchAll(/<script type="application\/ld\+json">(.+?)<\/script>/g), match => JSON.parse(match[1]));
  const get = type => objects.find(obj => obj['@type'] === type);
  return { head, page: get('WebPage'), breadcrumb: get('BreadcrumbList'), item: get('Product') };
}

test('product page dates, image and breadcrumbs describe this record', () => {
  const createdAt = new Date('2026-12-12T07:36:45Z');
  const updatedAt = '2026-12-13T10:05:01.000Z';
  const { head, page, breadcrumb, item } = productGraph({ createdAt, updatedAt });
  assert.equal(page.dateCreated, createdAt.toISOString());
  assert.equal(page.dateModified, updatedAt);
  assert.equal(page.datePublished, undefined);
  assert.equal(page.mainEntity['@id'], item['@id']);
  assert.equal(page.breadcrumb['@id'], page.url + '#breadcrumb');
  assert.equal(breadcrumb['@id'], page.breadcrumb['@id']);
  assert.equal(page.primaryImageOfPage.url, item.image[0]);
  assert.equal(page.primaryImageOfPage.caption, 'Keyring on desk & bag');
  assert.ok(head.includes('property="og:image:alt" content="Keyring on desk &amp; bag"'));
  assert.ok(head.includes('name="twitter:image:alt" content="Keyring on desk &amp; bag"'));
});

test('missing, invalid or reversed record dates are never replaced by the build time', () => {
  const { page } = productGraph({ images: [], createdAt: 'invalid', updatedAt: null });
  assert.equal(page.primaryImageOfPage, undefined);
  assert.equal(page.dateCreated, undefined);
  assert.equal(page.dateModified, undefined);
  assert.equal(productGraph({ createdAt: '2026-09-02', updatedAt: '2026-09-01' }).page.dateModified, undefined);
});

test('gift links use current public prices, work without prices and exclude missing products', () => {
  const page = {slug: 'personalised-gifts-for-women'};
  const slug = 'personalised-spotify-photo-nfc-keychain';
  assert.deepEqual(giftIdeas(page), []);
  const available = new Map([[slug, '₹345–₹425']]);
  const priced = giftIdeas(page, available);
  assert.equal(priced.length, 1);
  assert.equal(priced[0][1], 'Spotify photo keychain · ₹345–₹425');
  assert.equal(giftIdeas(page, new Set([slug]))[0][1], 'Spotify photo keychain');
});

test('a physical keychain search and a printable file search have distinct destinations', () => {
  const slug = '3d-printed-hanuman-chalisa-mini-book-keychain';
  const find = q => shoppingGuide(q, [], [{slug, name: 'Book keychain'}]);
  assert.equal(find('hanuman chalisa key chain')[0], '/product/' + slug);
  assert.equal(find('hanuman chalisa keychain stl')[0], '/stl-files/hanuman-chalisa-mini-book');
  assert.equal(shoppingGuide('hanuman chalisa key chain'), null);
  assert.equal(find('customisation gift online')[0], '/collection/gifts');
});
