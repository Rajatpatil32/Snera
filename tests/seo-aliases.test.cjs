'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const deps = require('node:module').createRequire(require.resolve('../backend/package.json'));
const { previousProductSlugs, attachProductAliases } = deps('./services/establishedUrls');

const path = slug => '/product/' + slug;
const old = path('chaos-kitty-cat-oversized-t-shirt');
const slug = 'chaos-kitty-oversized-t-shirt';
const current = path(slug);

test('reviewed product aliases are unique, stable across builds and resolve straight to a live product', () => {
  const pairs = Object.entries(previousProductSlugs);
  assert.equal(pairs.length, 15);
  const pages = pairs.map(([, to]) => ({ path: path(to), indexable: true }));
  const manifest = attachProductAliases({ pages });
  assert.deepEqual(manifest.redirects, pairs.map(([from, to]) => ({ from: path(from), to: path(to) })));
  assert.deepEqual(attachProductAliases(manifest), manifest);
  const target = path('renamed-tee');
  const changed = attachProductAliases({ pages: [{ path: target }], redirects: [{ from: current, to: target }] });
  assert.deepEqual(changed.redirects.find(r => r.from === old), { from: old, to: target });
});

test('a reviewed path cannot override active, gone or redirected addresses or point to a missing or noindex page', () => {
  const pages = [{ path: current }];
  for (const item of [
    { pages: [] }, { pages: [{ path: current, indexable: false }] },
    { pages: [...pages, { path: old }] }, { pages, gone: [old] },
    { pages, redirects: [{ from: old, to: '/product/existing' }] },
  ]) assert.deepEqual(attachProductAliases(item).redirects, item.redirects || []);
});

test('public manifest omits imported names while the build receives complete historical redirects and retirements', async t => {
  const Product = deps('./models/Product');
  const rows = [
    { _id: '1', name: 'Chaos Kitty', category: 'Tees', price: 500, isActive: true, slug,
      slugHistory: ['casesafe-old-case', 'carframe-legacy'], images: ['https://cdn.snera.in/images/tee.webp'] },
    { _id: '2', slug: 'casesafe-gone', isActive: false },
  ];
  for (const Model of [Product, deps('./models/Collection'), deps('./models/Blog')]) {
    t.mock.method(Model, 'find', () => ({
      select() { return this; }, sort() { return this; }, lean: async () => Model === Product ? rows : [],
    }));
  }
  const app = deps('express')();
  app.use('/seo', deps('./routes/seo'));
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/seo/manifest';
  const res = await fetch(url);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('X-Robots-Tag'), 'noindex');
  const data = await res.json();
  assert.doesNotMatch(JSON.stringify(data), /casesafe|carframe/i);
  assert.deepEqual(data.redirects, [{ from: old, to: current }]);
  const full = await (await fetch(url, { headers: { 'X-Snera-Prerender': '1' } })).json();
  assert.equal(full.redirects.length, 3);
  assert.deepEqual(full.gone, ['/product/casesafe-gone']);
  assert.deepEqual(full.pages, data.pages);
});
