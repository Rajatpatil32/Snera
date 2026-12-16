'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const deps = require('node:module').createRequire(require.resolve('../backend/package.json'));
const Blog = deps('./models/Blog');
deps('./models/Product'); // Registered by the products route before blog population in the API.

async function api(t) {
  const app = deps('express')();
  app.use('/blog', deps('./routes/blog'));
  const server = app.listen(0, '127.0.0.1');
  await require('node:events').once(server, 'listening');
  t.after(() => server.close());
  return path => fetch('http://127.0.0.1:' + server.address().port + '/blog/' + path);
}

test('blog categories are counted together for published articles only', async t => {
  const get = await api(t);
  const rows = [{ name: 'Guides', count: 2 }];
  const aggregate = t.mock.method(Blog.collection, 'aggregate', () => ({ toArray: async () => rows }));
  assert.deepEqual(await (await get('categories/list')).json(), rows);
  assert.equal(aggregate.mock.callCount(), 1);
  const [pipeline] = aggregate.mock.calls[0].arguments;
  assert.equal(pipeline[0].$match.isPublished, true);
  assert.equal(pipeline[1].$group._id, '$category');
});

test('reading a published article increments views without changing the edit timestamp', async t => {
  const get = await api(t);
  const update = t.mock.method(Blog.collection, 'findOneAndUpdate', async query =>
    query.slug === 'article' ? { title: 'News', slug: 'article', views: 3 } : null);
  const response = await get('slug/article');
  assert.equal(response.status, 200, await response.clone().text());
  assert.equal((await response.json()).views, 3);
  assert.equal(update.mock.callCount(), 1);
  const [filter, changes] = update.mock.calls[0].arguments;
  assert.deepEqual(filter, { isPublished: true, slug: 'article' });
  assert.deepEqual(changes, { $inc: { views: 1 } });
  assert.equal((await get('slug/missing')).status, 404);
});
