'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const deps = require('node:module').createRequire(require('node:path').resolve(__dirname, '../backend/package.json'));
const GrowthEvent = deps('./models/GrowthEvent');
const access = deps('./services/growth/access');
const { checkoutAttribution } = deps('./services/growthTracking');
const event = {
  eventId: 'a'.repeat(32), session: 'b'.repeat(32), consent: true, kind: 'visit',
  path: '/product', channel: 'instagram', campaign: 'gift-reel-1',
};
const origin = 'https://snera.in';
let server;
test.before(async () => {
  const express = deps('express');
  const app = express();
  app.use(express.json());
  app.use('/events', deps('./routes/growthEvents'));
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
});
test.beforeEach(t => {
  t.mock.method(access, 'prepare', async () => {});
  process.env.GROWTH_ENABLED = 'true';
  process.env.GROWTH_TRACKING_ENABLED = 'true';
});
test.after(() => server.close());

async function post(body, headers = {}) {
  const response = await fetch('http://127.0.0.1:' + server.address().port + '/events', {
    method: 'POST', body: JSON.stringify(body),
    headers: { origin, 'content-type': 'application/json', ...headers },
  });
  assert.equal(response.headers.get('cache-control'), 'no-store');
  return response.status;
}

test('events are not inserted when retention and deduplication indexes are unavailable', async t => {
  const insert = t.mock.method(GrowthEvent.collection, 'insertOne', async () => ({}));
  access.prepare.mock.mockImplementation(async () => { throw new Error('Database not ready'); });
  assert.equal(await post(event), 503);
  assert.equal(insert.mock.callCount(), 0);
});

test('no tracking if switched off, cross-site, admin, DNT, GPC or detected crawler', async t => {
  const insert = t.mock.method(GrowthEvent.collection, 'insertOne', async () => ({}));
  for (const headers of [{ origin: 'https://outside.example' }, { 'user-agent': 'Googlebot/2.1' },
    { authorization: 'Bearer test' }, { dnt: '1' }, { 'sec-gpc': '1' }]) {
    assert.equal(await post(event, headers), 204);
  }
  process.env.GROWTH_TRACKING_ENABLED = 'false';
  assert.equal(await post(event), 204);
  process.env.GROWTH_TRACKING_ENABLED = 'true';
  process.env.GROWTH_ENABLED = 'false';
  assert.equal(await post(event), 204);
  assert.equal(insert.mock.callCount(), 0);
});

test('no purchase, identifiers, search details or arbitrary event fields accepted', async t => {
  const insert = t.mock.method(GrowthEvent.collection, 'insertOne', async () => ({}));
  for (const bad of [{ kind: 'purchase' }, { kind: 'paid' }, { consent: 'true' }, { consent: false },
    { channel: 'client-defined' }, { campaign: 'a@example.test' }, { campaign: 'ask-9912345678' },
    { path: '/shop?q=private' }, { path: '/admin' }, { amount: 100 }, { email: 'customer@example.test' },
    { session: 'whatever' }, { session: { $ne: null } }, { kind: 'cart' }, { productId: '0'.repeat(24) },
    { createdAt: '2020-01-01' }]) {
    assert.equal(await post({ ...event, ...bad }), 400);
  }
  assert.equal(insert.mock.callCount(), 0);
});

test('timestamped events are deduplicated, server-limited and have 90-day TTL', async t => {
  const insert = t.mock.method(GrowthEvent.collection, 'insertOne', async () => ({}));
  const productId = '1'.repeat(24);
  assert.equal(await post({ ...event, kind: 'product', productId }), 204);
  const row = insert.mock.calls[0].arguments[0];
  assert.equal(String(row.productId), productId);
  assert.equal(row.consent, undefined);
  assert.equal(row.channel, 'instagram');
  assert.equal(row.createdAt instanceof Date, true);
  assert.equal(GrowthEvent.schema.indexes().some(([k,o]) => k.createdAt && o.expireAfterSeconds === 90 * 86400), true);
  assert.equal(GrowthEvent.schema.indexes().some(([k,o]) => k.eventId && o.unique), true);
  insert.mock.mockImplementation(async () => { throw Object.assign(Error('duplicate'), { code: 11000 }); });
  assert.equal(await post(event), 204);
  insert.mock.mockImplementation(async () => { throw Error('database offline'); });
  assert.equal(await post(event), 503);
});

test('order attribution accepts only recently observed, consented sessions and falls back on lookup failure', async t => {
  const req = { body: { growthSession: event.session }, get: key => key === 'Origin' ? origin : undefined };
  const find = t.mock.method(GrowthEvent.collection, 'findOne', async () => ({ _id: 'hit' }));
  assert.deepEqual(await checkoutAttribution(req), {});
  req.body.growthConsent = true;
  assert.deepEqual(await checkoutAttribution(req), { growthSession: event.session });
  const [filter, options] = find.mock.calls[0].arguments;
  assert.equal(filter.session, event.session);
  assert.ok(Math.abs(Date.now() - filter.createdAt.$gte.getTime() - 1800000) < 5000);
  assert.equal(options.maxTimeMS, 150);
  find.mock.mockImplementation(async () => null);
  assert.deepEqual(await checkoutAttribution(req), {});
  find.mock.mockImplementation(async () => { throw Error('offline'); });
  assert.deepEqual(await checkoutAttribution(req), {});
  req.body.growthSession = ['not', 'a', 'token'];
  assert.deepEqual(await checkoutAttribution(req), {});
  assert.equal(find.mock.callCount(), 3);
});

test('growth session stays on the order for internal joins and never leaks to checkout JSON', () => {
  const Order = deps('./models/Order');
  const record = new Order({ growthSession: event.session });
  assert.equal(record.growthSession, event.session);
  assert.equal(record.toJSON().growthSession, undefined);
  assert.equal(Order.schema.path('growthSession').options.select, false);
});
