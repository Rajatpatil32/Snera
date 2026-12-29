'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const deps = require('node:module').createRequire(require.resolve('../backend/package.json'));
const express = deps('express');
const Product = deps('./models/Product');
const Collection = deps('./models/Collection');
const { buildManifest } = deps('./services/seoRender');

const item = (slug, name, extras = {}) => ({
  _id: new Product()._id, name, slug, price: 499, category: 'T-Shirts', isActive: true, ...extras,
});
const current = item('indigo', 'Blue rain', { description: 'Indigo cotton tee.' });

// Exercise the actual route and Mongoose projections without connecting to MongoDB.
async function getProduct(t, readPeers) {
  t.mock.method(Product.collection, 'findOne', async () => current);
  const find = t.mock.method(Product.collection, 'find', () => ({ toArray: readPeers }));
  const collection = t.mock.method(Collection.collection, 'findOne', async () => null);
  const app = express();
  app.use('/products', deps('./routes/products'));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const response = await fetch(`http://127.0.0.1:${server.address().port}/products/indigo`);
  assert.equal(response.status, 200);
  return { data: await response.json(), find, collection };
}

test('product details expose six ranked peers matching the static product links, with just one thumbnail', async t => {
  const peers = [
    ...['g', 'b', 'c', 'a', 'f', 'd', 'e'].map(slug => item(slug, 'Rain')),
    item('z', 'Blue rain rain', { images: ['one.webp', 'two.webp'], description: 'Other details' }),
    item('y', 'Rain blue', { colorGroups: [{ images: ['group.webp', 'more.webp'] }] }),
    item('x', 'Rain and blue', { designColors: [{ image: 'mockup.webp' }] }),
  ];
  const { data, find, collection } = await getProduct(t, async () => peers);
  assert.equal(find.mock.callCount(), 1);
  const [filter, options] = find.mock.calls[0].arguments;
  assert.equal(filter.isActive, true);
  assert.equal(filter.category, current.category);
  assert.deepEqual(filter.price, { $gt: 0 });
  assert.ok(filter.slug.$nin.includes(current.slug));
  assert.deepEqual(filter['seo.noIndex'], { $ne: true });
  assert.deepEqual(filter['seo.canonicalUrl'], { $in: [null, ''] });
  assert.deepEqual(collection.mock.calls[0].arguments[0]['seo.noIndex'], { $ne: true });
  assert.equal(options.limit, 400);
  assert.deepEqual(options.projection.images, { $slice: 1 });
  assert.deepEqual(options.projection['colorGroups.images'], { $slice: 1 });
  assert.equal(options.projection.description, undefined);
  const { body } = buildManifest([current, ...peers], []).pages.find(p => p.path === '/product/indigo');
  const links = body.split('<h2>More from SNERA</h2>')[1];
  assert.deepEqual(data.relatedProducts.map(p => p.slug), [...links.matchAll(/href="\/product\/([^"]+)"/g)].map(m => m[1]));
  assert.equal(data.relatedProducts.length, 6);
  // The three two-word matches tie. Repeating a word no longer increases its score.
  assert.deepEqual(data.relatedProducts.map(p => p.slug), ['x','y','z','a','b','c']);
  assert.deepEqual(data.relatedProducts[2], { name: 'Blue rain rain', slug: 'z', price: 499, images: ['one.webp'] });
  assert.deepEqual(data.relatedProducts.map(p => p.images), [['mockup.webp'], ['group.webp'], ['one.webp'], [], [], []]);
  assert.equal(data.description, current.description);
});

test('recommendation timeout leaves the product and its metadata available', async t => {
  const warning = t.mock.method(console, 'warn', () => {});
  const { data } = await getProduct(t, async () => { throw new Error('private connection details'); });
  assert.deepEqual(data.relatedProducts, []);
  assert.equal(data.seoMeta.h1, current.name);
  assert.equal(data.slug, current.slug);
  assert.doesNotMatch(JSON.stringify(warning.mock.calls.map(c => c.arguments)), /private connection details/);
});
