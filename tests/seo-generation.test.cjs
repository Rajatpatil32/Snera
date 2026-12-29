'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createRequire } = require('node:module');
const deps = createRequire(require('node:path').resolve(__dirname, '../backend/package.json'));
const seo = deps('./services/seo');
const { buildManifest } = deps('./services/seoRender');
const { buildGoogleFeed } = deps('./services/googleFeed');
const { shareBuild } = deps('./services/seoGeneration');

const item = (slug, name, extra = {}) => ({
  _id: slug, name, slug, price: 100, category: 'T-Shirts', isActive: true, ...extra,
});

test('related products preserve relevance, repeated terms, slug ties, visibility and legacy rules', () => {
  const products = [
    item('current', 'Rain and blue', { slugHistory: ['before', 'before'] }),
    ...['g','b','c','f','a','e','d'].map(slug => item(slug, 'Rain')),
    item('z', 'BLUE Blue rain'), item('y', 'rain-blue'),
    item('hidden', 'Rain rain rain', { seo: { noIndex: true } }),
    item('other', 'Rain rain rain', { category: 'Frames' }),
    item('alternate', 'Rain rain rain', { seo: { canonicalUrl: seo.absUrl('/product/current') } }),
    item('archived', 'Rain rain rain', { isActive: false }),
  ];
  const { pages, redirects, gone } = buildManifest(products, []);
  const related = pages[0].body.split('<h2>More from SNERA</h2>')[1];
  // Repetitions do not inflate a score. Equal scores rotate from the slug after current.
  assert.deepEqual([...related.matchAll(/href="\/product\/([^"]+)"/g)].map(m => m[1]), ['y','z','d','e','f','g']);
  assert.equal(pages.find(p => p.path === '/product/alternate').indexable, false);
  assert.deepEqual(redirects, [{ from: '/product/before', to: '/product/current' }]);
  assert.deepEqual(gone, ['/product/archived']);
});

test('feed and JSON-LD agree on sizes, sale pricing and stock, with colour-first galleries', () => {
  const product = item('tee', 'Blue & Red T-Shirt', {
    description: 'Blue & red', sizes: ['S', 'L'], comparePrice: 170,
    sizePricing: [{ size: 'L', extraPrice: 10 }, { size: 'L', extraPrice: 20 }],
    colorGroups: [
      { name: 'Blue', images: ['https://example.org/blue.webp'], soldSizes: ['L'] },
      { name: 'Red', images: ['https://example.org/red.webp'] },
    ],
  });
  const feed = buildGoogleFeed([product, item('empty', 'No images')]);
  assert.equal(feed.count, 4);
  assert.deepEqual(feed.skipped, [{ id: 'empty', reason: 'empty: no https image' }]);
  const items = feed.xml.split('<item>').slice(1);
  const variants = seo.buildProductSeo(product).jsonLd.product.hasVariant;
  assert.equal(variants.length, 4);
  for (let i = 0; i < items.length; i++) {
    const xml = items[i];
    assert.ok(xml.includes('<description>Colour: ' + variants[i].color + '. Size: ' +
      variants[i].size + '. Blue &amp; red</description>'));
    assert.ok(xml.includes('<g:image_link>https://example.org/' + (i < 2 ? 'blue' : 'red') + '.webp</g:image_link>'));
    assert.equal(xml.match(/<g:additional_image_link>/g).length, 1);
    assert.ok(xml.includes('<g:id>' + variants[i].sku + '</g:id>'));
    assert.ok(xml.includes('<g:sale_price>' + variants[i].offers.price.toFixed(2) + ' INR</g:sale_price>'));
  }
  assert.match(items[1], /<g:price>180.00 INR<\/g:price>/);
  assert.match(items[1], /<g:availability>out_of_stock<\/g:availability>/);
  assert.match(items[3], /<g:availability>in_stock<\/g:availability>/);
});

test('concurrent builds share work, failures clear and completed data is never reused', async () => {
  let n = 0;
  const build = shareBuild(async () => {
    if (++n === 1) throw Error('temporary failure');
    return n;
  });
  const failed = build();
  assert.equal(build(), failed);
  await assert.rejects(failed, /temporary failure/);
  assert.deepEqual(await Promise.all([build(), build()]), [2, 2]);
  assert.equal(await build(), 3);
});

test('collection sitemap uses two lean projections for active curated and generated pages', async t => {
  const Product = deps('./models/Product');
  const Collection = deps('./models/Collection');
  const { ObjectId } = deps('mongoose').Types;
  const row = (slug, name, category, extras) => item(slug, name, { _id: new ObjectId(), category, ...extras });
  const tee = row('tee', 'Tee', 'Tees');
  const phone = 'Phone Cases & Accessories';
  const products = [
    tee,
    ...[1, 2, 3, 4].map(n => row('phone-' + n, 'iPhone Case ' + n, phone, { updatedAt: '2025-02-0' + n })),
    ...[1, 2, 3].map(n => row('samsung-' + n, 'Samsung Cover ' + n, phone)),
    row('duplicate', 'Samsung Case', phone, { seo: { canonicalUrl: seo.absUrl('/product/samsung-1') } }),
    ...[1, 2, 3, 4].map(n => row('bmw-' + n, 'BMW Frame ' + n, '3D Car Frames')),
    row('alias', 'Old Tee', 'Aliases', { seo: { canonicalUrl: seo.absUrl('/product/tee') } }),
    row('free', 'Free', 'Free', { price: 0 }),
  ];
  const collections = [
    { name: 'Mixed', slug: 'manual', products: [tee._id] },
    { name: 'Tees', slug: 'tees', products: [] },
    { name: 'Missing', slug: 'empty', products: [new ObjectId()] },
    { name: 'Aliases', slug: 'aliases', products: [] },
    { name: 'Free', slug: 'free', products: [] },
    { name: 'Hidden', slug: 'hidden', products: [tee._id], seo: { noIndex: true } },
    { name: 'Reserved', slug: 'browse-bmw-car-frames', products: [tee._id], isActive: false },
  ];
  let reads = 0;
  for (const [model, rows] of [[Product, products], [Collection, collections]]) {
    t.mock.method(model.collection, 'find', (filter, { projection }) => {
      reads++;
      if (model === Product) {
        assert.deepEqual(filter, { isActive: true, 'seo.noIndex': { $ne: true }, price: { $gt: 0 } });
        for (const field of ['name', 'slug', 'category', 'price', 'sizes', 'updatedAt', 'seo.canonicalUrl']) {
          assert.equal(projection[field], 1);
        }
        assert.equal(projection.images, undefined);
      } else {
        assert.deepEqual(filter, {});
        for (const field of ['slug', 'name', 'isActive', 'products', 'seo.noIndex']) {
          assert.equal(projection[field], 1);
        }
      }
      return { toArray: async () => rows };
    });
  }
  const app = deps('express')();
  app.use(deps('./routes/sitemap'));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const res = await fetch('http://127.0.0.1:' + server.address().port + '/collections.xml');
  assert.equal(res.status, 200);
  assert.equal(reads, 2);
  const xml = await res.text();
  assert.deepEqual([...xml.matchAll(/\/collection\/([^<]+)/g)].map(m => m[1]), ['manual', 'tees', 'browse-iphone-cases']);
  assert.match(xml, /browse-iphone-cases<\/loc>\s*<lastmod>2025-02-04<\/lastmod>/);
});
