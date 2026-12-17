'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const deps = require('node:module').createRequire(require.resolve('../backend/package.json'));
const express = deps('express');
const Product = deps('./models/Product');
const Collection = deps('./models/Collection');
const Settings = deps('./models/HomepageSettings');
const { isStoreSlug, validateProductUrl, validateProductFields } = deps('./services/productUrls');

const old = 'chaos-kitty-cat-oversized-t-shirt';
const current = 'chaos-kitty-oversized-t-shirt';
const source = 'casesafe-old-product-123';
const product = {
  _id: new Product()._id, name: 'Chaos Kitty', category: 'Tees', price: 499, isActive: true,
  slug: current, slugHistory: [source], seo: { canonicalUrl: old },
  designUrl: '/private-artwork.webp', images: ['https://cdn.snera.in/images/tee.webp'],
  sourceUrl: 'https://supplier.example/old',
};
const shelf = { _id: new Collection()._id, name: 'Tees', slug: 'tees', isActive: true, products: [product._id] };

async function routes(t) {
  const secret = require('crypto').randomBytes(32).toString('hex');
  const key = process.env.JWT_SECRET;
  process.env.JWT_SECRET = secret;
  const authorization = 'Bearer ' + deps('jsonwebtoken').sign({ adminId: 'test' }, secret);
  const app = express();
  app.use(express.json());
  app.use('/products', deps('./routes/products'));
  app.use('/homepage', deps('./routes/homepage'));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => {
    server.close();
    if (key === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = key;
  });
  await once(server, 'listening');
  return async (path, method = 'GET', data) => {
    const r = await fetch('http://127.0.0.1:' + server.address().port + path, {
      method, headers: { 'Content-Type': 'application/json', ...(method !== 'GET' || path.includes('/admin/') ? { authorization } : {}) },
      body: JSON.stringify(data),
    });
    return { status: r.status, body: await r.json() };
  };
}

test('public catalogues and old URLs return only storefront data, preserving admin history and canonical targets', async t => {
  const request = await routes(t);
  const cursor = data => ({ toArray: async () => data });
  const read = t.mock.method(Product.collection, 'findOne', async filter => {
    if (filter._id || filter.slug === current || filter.slugHistory === source) return product;
    if (filter.$or?.[0]?.slug === current) return product;
    return null;
  });
  const list = t.mock.method(Product.collection, 'find', filter => cursor(filter.slug?.$nin ? [] : [product]));
  t.mock.method(Product, 'countDocuments', async () => 1);
  t.mock.method(Collection.collection, 'findOne', async () => shelf);
  t.mock.method(Collection.collection, 'find', () => cursor([shelf]));
  t.mock.method(Settings.collection, 'findOne', async () => null);
  for (const path of ['/products', '/products?view=card', '/products?q=kitty', '/homepage', '/homepage?view=card',
    '/products/' + current, '/products/' + source, '/products/' + old]) {
    const { status, body } = await request(path);
    assert.equal(status, 200, path);
    assert.doesNotMatch(JSON.stringify(body), /casesafe|slugHistory|private-artwork|supplier\.example|chaos-kitty-cat/);
    const row = body.shelves?.[0].products[0] || body.products?.[0] || body;
    assert.equal(row.slug, current);
    assert.deepEqual(row.images, product.images);
    if (path.startsWith('/products/')) assert.equal(body.seoMeta.canonical, 'https://snera.in/product/' + current);
  }
  assert.ok(read.mock.calls.every(c => c.arguments[0].isActive === true && c.arguments[1].projection.slugHistory === undefined));
  assert.equal(list.mock.calls[0].arguments[1].projection.slug, 1);
  assert.equal(list.mock.calls[0].arguments[1].projection.slugHistory, undefined);
  assert.equal((await request('/products/unknown')).status, 404);
  const admin = await request('/products/admin/detail/' + product._id);
  assert.deepEqual(admin.body.product.slugHistory, [source]);
  assert.equal(admin.body.product.designUrl, product.designUrl);
});

test('admin creation and edits cannot publish legacy keys, and aliases remain reserved', async t => {
  const request = await routes(t);
  const read = t.mock.method(Product.collection, 'findOne', async () => product);
  t.mock.method(Product, 'exists', async () => false);
  const write = t.mock.method(Product, 'create', async row => ({ ...row, isActive: false }));
  const edit = t.mock.method(Product, 'findByIdAndUpdate', async () => null);
  delete process.env.PRERENDER_REBUILD_HOOK_URL;
  for (const slug of [source, 'carframe-import-123', 'wheels-on-frame-xyz', 'other.example/path', 'https://seller.example']) {
    assert.equal((await request('/products', 'POST', { name: 'Test', slug })).status, 400);
    assert.equal((await request('/products/' + product._id, 'PUT', { slug })).status, 400);
  }
  assert.equal((await request('/products/' + product._id, 'PUT', { slug: old })).status, 409);
  assert.equal((await request('/products/' + product._id, 'PUT', { $set: { slug: old } })).status, 400);
  read.mock.mockImplementationOnce(async () => ({ ...product, slug: source, isActive: false }));
  assert.equal((await request('/products/' + product._id, 'PUT', { isActive: true })).status, 400);
  assert.equal(edit.mock.callCount(), 0);
  const batch = await request('/products/admin/bulk-import', 'POST', { products: [{ name: 'CaseSafe Phone Case' }] });
  assert.equal(batch.body.results[0].status, 'error');
  assert.equal(write.mock.callCount(), 0);
  const created = await request('/products', 'POST', { name: 'Other', slug: old });
  assert.equal(created.status, 201);
  assert.equal(created.body.slug, old + '-1');
});

test('SNERA canonical and production media must stay on trusted hosts', t => {
  const oldEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  t.after(() => {
    if (oldEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = oldEnv;
  });
  assert.ok(isStoreSlug('custom-3d-car-frame'));
  assert.doesNotThrow(() => validateProductUrl('Phone Case 2.0', 'phone-case-20'));
  assert.doesNotThrow(() => validateProductFields({ images: product.images, designUrl: '/uploads/design.webp',
    seo: { canonicalUrl: 'https://snera.in/product/tee' } }));
  assert.throws(() => validateProductFields({ seo: { canonicalUrl: 'https://supplier.example/product/tee' } }));
  for (const value of ['//seller.example/a', 'https://cdn.snera.in.seller.example/a', 'https://snera.in@seller.example/a']) {
    for (const field of [{ images: [value] }, { colorGroups: [{ images: [value] }] }, { designColors: [{ image: value }] }]) {
      assert.throws(() => validateProductFields(field));
    }
  }
});
