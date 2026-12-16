'use strict';
// No database or external providers. Keep Mongoose's casting, projections and
// populate behavior, using local fixtures in place of real reads and writes.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const { createRequire } = require('node:module');
const deps = createRequire(require('node:path').resolve(__dirname, '../backend/package.json'));
const express = deps('express');
const { ObjectId } = deps('mongoose').Types;
const Product = deps('./models/Product');
const Collection = deps('./models/Collection');
const Settings = deps('./models/HomepageSettings');
const cursor = rows => ({ toArray: async () => rows });
const print = { _id: new ObjectId(), name: 'Print', slug: 'print', category: 'Cases', price: 499,
  comparePrice: 799, images: ['one', 'two'], colorGroups: [{ name: 'Blue', images: ['three'] }],
  tags: ['case'], sizes: ['S22'], description: 'Details', isActive: true };
const tee = { _id: new ObjectId(), name: 'Tee', slug: 'tee', category: 'Tees', price: 349,
  designColors: [{ image: 'four' }], isActive: true };
const cases = { _id: new ObjectId(), name: 'Cases', slug: 'cases', products: [tee._id, print._id], isActive: true };
const tees = { _id: new ObjectId(), name: 'Tees', slug: 'tees', products: [], isActive: true };
const section = (c, p, image) => ({ collectionId: String(c._id), count: 1, enabled: true,
  featuredProducts: [{ productId: String(p._id), image }] });

async function fixtures(t, sections = []) {
  t.mock.method(Collection.collection, 'find', () => cursor([cases, tees]));
  t.mock.method(Settings.collection, 'findOne', async () => ({ sections }));
  const oldSecret = process.env.JWT_SECRET;
  const key = randomBytes(32).toString('hex');
  process.env.JWT_SECRET = key;
  const authorization = 'Bearer ' + deps('jsonwebtoken').sign({ id: new ObjectId(), adminId: 'test' }, key);
  const app = express();
  app.use(express.json());
  app.use('/homepage', deps('./routes/homepage'));
  app.use('/collections', deps('./routes/collection'));
  app.use('/products', deps('./routes/products'));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => {
    server.close();
    if (oldSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = oldSecret;
  });
  await once(server, 'listening');
  return async (url, admin = false, body, method = body ? 'PUT' : 'GET') => {
    const response = await fetch('http://127.0.0.1:' + server.address().port + url, {
      method,
      headers: { 'content-type': 'application/json', ...(admin ? { authorization } : {}) },
      body: JSON.stringify(body),
    });
    return { status: response.status, data: await response.json() };
  };
}

test('one query for shared picks, preserving each shelf image and omitting galleries only in card view', async t => {
  const get = await fixtures(t, [section(cases, tee, 'four'), section(tees, tee, 'stale')]);
  const find = t.mock.method(Product.collection, 'find', () => cursor([tee]));
  const { data } = await get('/homepage?view=card');
  assert.equal(find.mock.callCount(), 1);
  const [filter, options] = find.mock.calls[0].arguments;
  assert.equal(filter.isActive, true);
  assert.deepEqual(filter._id.$in, [tee._id]);
  assert.equal(options.projection.category, 1);
  assert.equal(options.projection.description, undefined);
  assert.deepEqual(data.shelves.map(s => s.products[0].homepageImage), ['four', undefined]);
  assert.deepEqual(data.shelves[1].products[0].images, ['four']);
  assert.equal(data.shelves[0].products[0].designColors, undefined);
  assert.equal(data.shelves[0].c.products, undefined);
  const full = (await get('/homepage')).data;
  assert.deepEqual(full.shelves[0].products[0].designColors, tee.designColors);
  assert.equal(full.shelves[0].c.products.length, 2);
});

test('skip empty picks, disabled sections and duplicates in ordered fallback products', async t => {
  const disabled = { ...section(tees, tee, ''), enabled: false };
  const get = await fixtures(t, [{ ...section(cases, print, 'three'), count: 2 }, disabled]);
  const find = t.mock.method(Product.collection, 'find', filter => cursor(filter.$or ? [tee] : [print]));
  const { data } = await get('/homepage?view=card');
  assert.deepEqual(data.shelves[0].products.map(p => p.images[0]), ['three', 'four']);
  assert.equal(data.shelves.length, 1);
  assert.equal(find.mock.callCount(), 2);
  const [filter, options] = find.mock.calls[1].arguments;
  assert.deepEqual(filter._id.$nin, [print._id]);
  assert.equal(filter.isActive, true);
  assert.equal(options.limit, 1);
  assert.deepEqual(options.sort, { isFeatured: -1, createdAt: -1, _id: 1 });
  t.mock.method(Settings.collection, 'findOne', async () => ({ sections: [disabled] }));
  await get('/homepage');
  assert.equal(find.mock.callCount(), 3);
});

test('homepage admin rejects wrong-collection picks and stale images, even when the product is valid elsewhere', async t => {
  const get = await fixtures(t);
  const find = t.mock.method(Product.collection, 'find', () => cursor([print]));
  const put = sections => get('/homepage/admin', true, { sections, banner: '/new.webp', bannerAlt: 'Test' });
  const valid = section(cases, print, 'three');
  assert.equal((await get('/homepage/admin')).status, 401);
  assert.equal((await put([valid, section(tees, print, 'three')])).status, 400);
  assert.equal(find.mock.callCount(), 1);
  assert.equal((await put([section(cases, print, 'removed')])).status, 400);
});

test('single collection product query preserves curated order, filter fields and SEO in card mode', async t => {
  const get = await fixtures(t);
  t.mock.method(Collection.collection, 'findOne', async () => cases);
  const find = t.mock.method(Product.collection, 'find', () => cursor([print, tee]));
  const { data } = await get('/collections/slug/cases?view=card');
  assert.equal(find.mock.callCount(), 1);
  const [filter, options] = find.mock.calls[0].arguments;
  assert.equal(filter.isActive, true);
  assert.deepEqual(filter.$or, [{ category: 'Cases' }, { _id: { $in: cases.products } }]);
  for (const key of ['sizes', 'tags', 'colorGroups.name', 'sourceVariants.option1', 'sourceOptions.values']) {
    assert.equal(options.projection[key], 1);
  }
  assert.deepEqual(data.products.map(p => p.name), ['Tee', 'Print']);
  const card = data.products[1];
  assert.deepEqual(card.images, ['one']);
  assert.deepEqual(card.colorGroups, [{ name: 'Blue' }]);
  assert.deepEqual(card.sizes, ['S22']);
  assert.equal(card.comparePrice, 799);
  const full = (await get('/collections/slug/cases')).data;
  assert.deepEqual(full.products[1].images, print.images);
  assert.deepEqual(data.seoMeta, full.seoMeta);
});

test('dashboard counts remain protected and return zeros for empty catalogues in one aggregation', async t => {
  const get = await fixtures(t);
  const aggregate = t.mock.method(Product.collection, 'aggregate', () => cursor([]));
  assert.equal((await get('/products/admin/counts')).status, 401);
  assert.deepEqual((await get('/products/admin/counts', true)).data, { total: 0, active: 0, featured: 0 });
  assert.equal(aggregate.mock.callCount(), 1);
});

test('public featured lists exclude archived products when populating curated links', async t => {
  const get = await fixtures(t);
  const find = t.mock.method(Product.collection, 'find', () => cursor([print]));
  const result = await get('/collections/featured/list');
  assert.equal(result.status, 200);
  assert.equal(find.mock.calls[0].arguments[0].isActive, true);
});

test('design creation batches repeated mockup references and tolerates deleted mockups', async t => {
  const get = await fixtures(t);
  const Mockup = deps('./models/TshirtMockup');
  const a = new ObjectId(), b = new ObjectId();
  const product = { ...tee, designUrl: 'pattern.webp', designMode: true, placement: {}, isActive: false,
    designColors: [a, b, a].map(mockup => ({ mockup })), save: t.mock.fn() };
  t.mock.method(Product, 'exists', async () => false);
  t.mock.method(Product, 'create', async () => product);
  const find = t.mock.method(Mockup.collection, 'find', () => cursor([]));
  const oldHook = process.env.PRERENDER_REBUILD_HOOK_URL;
  delete process.env.PRERENDER_REBUILD_HOOK_URL;
  t.after(() => { if (oldHook !== undefined) process.env.PRERENDER_REBUILD_HOOK_URL = oldHook; });
  const result = await get('/products', true, { name: 'Tee' }, 'POST');
  assert.equal(result.status, 201);
  assert.equal(find.mock.callCount(), 1);
  assert.deepEqual(find.mock.calls[0].arguments[0]._id.$in, [a, b]);
  assert.equal(product.save.mock.callCount(), 1);
});

test('image picker requests product, colour, artwork and design references without fetching full records', async t => {
  const get = await fixtures(t);
  const find = t.mock.method(Product.collection, 'find', () => cursor([tee]));
  assert.equal((await get('/products/admin/image-usage')).status, 401);
  assert.equal((await get('/products/admin/image-usage', true)).status, 200);
  assert.equal(find.mock.callCount(), 1);
  const { projection } = find.mock.calls[0].arguments[1];
  for (const key of ['isActive', 'images', 'colorGroups.name', 'colorGroups.images', 'designMode', 'designUrl', 'designColors.name', 'designColors.image', 'seo.ogImage']) {
    assert.equal(projection[key], 1, key);
  }
  assert.equal(projection.description, undefined);
});

test('navigation fetches just names, slugs and checkout groups for active collections', async t => {
  const get = await fixtures(t);
  const find = Collection.collection.find;
  assert.equal((await get('/collections?view=nav')).status, 200);
  const [filter, options] = find.mock.calls[0].arguments;
  assert.equal(filter.isActive, true);
  assert.deepEqual(options.projection, { name: 1, slug: 1, group: 1 });
  assert.equal((await get('/collections')).status, 200);
  assert.equal(find.mock.calls[1].arguments[1].projection, undefined);
});

test('admin collection list skips product galleries, while the editor keeps its previews', async t => {
  const get = await fixtures(t);
  const find = t.mock.method(Product.collection, 'find', () => cursor([tee, print]));
  assert.equal((await get('/collections/admin/all?view=summary')).status, 401);
  const summary = await get('/collections/admin/all?view=summary', true);
  assert.equal(summary.status, 200);
  assert.equal(summary.data.collections[0].products.length, 2);
  assert.equal(find.mock.callCount(), 0);
  const editor = await get('/collections/admin/all', true);
  assert.equal(editor.status, 200);
  assert.equal(editor.data.collections[0].products[0].name, 'Tee');
  assert.equal(find.mock.callCount(), 1);
});
