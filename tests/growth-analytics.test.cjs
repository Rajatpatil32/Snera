'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const db = createRequire(require('node:path').resolve(__dirname, '../backend/package.json'));
const { ObjectId } = db('mongoose').Types;
const Receipt = db('./models/GrowthReceipt');
const Event = db('./models/GrowthEvent');
const Order = db('./models/Order');
const { measure } = db('./services/growth/analytics');

const from = new Date('2026-12-01T00:00:00+05:30');
const to = new Date('2027-01-01T00:00:00+05:30');
const hour = 3600000;
const a = 'a'.repeat(32), b = 'b'.repeat(32), c = 'c'.repeat(32);
const product = new ObjectId(), second = new ObjectId();
const date = hours => new Date(+from + hours * hour);
const sale = (n, email, session, hours = 24) => ({
  orderId: new ObjectId(), paidAt: date(hours), amountPaise: 59900, netPaise: 59900, refundedPaise: 0,
  method: 'razorpay', reference: 'pay_example_' + n,
  order: { total: 599, customer: { email }, createdAt: date(hours - 1), growthSession: session,
    status: 'pending', payment: { status: 'pending', method: 'razorpay' } },
  lines: [{ name: 'Tee', productId: product, price: 250, qty: 2 }],
});
const visit = (id, channel, kinds = []) => ({
  _id: id, firstVisit: date(1), last: date(2), channel, campaign: '', kinds: ['visit', ...kinds], views: [], carts: [],
});

// Exercise real Mongoose models without credentials, a network, or database
// writes. Replace only the native driver cursors at the aggregation boundary.
function mock(t, { sales = [], visits = [], previous = [], placed = [], unverified = 0 } = {}) {
  const receipts = t.mock.method(Receipt.collection, 'aggregate', () => sales);
  const flags = t.mock.method(Order.collection, 'aggregate', () => ({
    toArray: async () => unverified ? [{ total: unverified }] : [],
  }));
  const events = t.mock.method(Event.collection, 'aggregate', stages =>
    stages[0].$match.kind ? previous : visits);
  const orders = t.mock.method(Order.collection, 'distinct', async (field, filter) => {
    assert.equal(field, 'growthSession');
    return placed.filter(session => filter.growthSession.$in.includes(session));
  });
  return { receipts, events, flags, orders };
}

test('no traffic or evidence is unavailable, never a claimed channel conversion or free acquisition', async t => {
  const { events, receipts, flags } = mock(t, { unverified: 4 });
  const result = await measure({ to });
  assert.equal(result.unverifiedOrders, 4);
  assert.equal(result.paidOrders, 0);
  assert.equal(result.revenuePaise, 0);
  for (const field of ['visitors', 'organicVisitors', 'conversionRate', 'abandonedCarts', 'cacPaise', 'trackingStart']) {
    assert.equal(result[field], null, field);
  }
  assert.ok(Object.values(result.pipeline).every(v => v === null));
  assert.deepEqual(result.channels, []);
  assert.deepEqual(result.products, []);
  const [stages, options] = receipts.mock.calls[0].arguments;
  assert.ok(options.maxTimeMS > 0 && options.batchSize > 0);
  assert.deepEqual(stages[0].$match, { paidAt: { $lt: to }, netPaise: { $gt: 0 } });
  assert.equal(stages[1].$lookup.from, Order.collection.name);
  assert.deepEqual(events.mock.calls[0].arguments[0][0], { $match: { createdAt: { $lt: to } } });
  const query = flags.mock.calls[0].arguments[0];
  assert.equal(query[0].$match['payment.status'], 'paid');
  assert.deepEqual(query[0].$match.status, { $ne: 'cancelled' });
  assert.equal(query[1].$lookup.from, Receipt.collection.name);
  assert.deepEqual(query[2].$match['proof.0'], { $exists: false });
});

test('receipt integrity, net revenue and product shares exclude stale, duplicate and reversed sales', async t => {
  const partial = sale(1, 'Name@domain.test');
  partial.netPaise = 29950;
  partial.refundedPaise = 29950;
  partial.lines = [
    { productId: product, name: 'Tee', price: 100, qty: 1 },
    { productId: product, name: 'Tee', price: 100, qty: 2 },
    { productId: second, name: 'Case', price: 200, qty: 1 },
  ];
  const cancelled = sale(2);
  cancelled.order.status = 'cancelled';
  const mismatch = sale(3);
  mismatch.order.payment.method = 'cod';
  const refunded = sale(4);
  refunded.order.payment.status = 'refunded';
  const offline = sale(5, 'name@DOMAIN.test ');
  offline.method = offline.order.payment.method = 'whatsapp';
  mock(t, { sales: [
    partial, cancelled, mismatch, refunded, offline, { ...sale(6), order: null },
    { ...sale(7), netPaise: 0, refundedPaise: 59900 }, { ...sale(8), amountPaise: 1 },
    { ...sale(9), netPaise: 59000 }, { ...sale(10), reference: partial.reference },
    { ...sale(11), orderId: partial.orderId }, { ...sale(12), paidAt: to },
  ] });
  const r = await measure({ from, to });
  assert.equal(r.paidOrders, 2);
  assert.equal(r.payingCustomers, 1);
  assert.equal(r.repeatCustomers, 1);
  assert.equal(r.revenuePaise, 89850);
  assert.deepEqual(r.products, [
    { productId: String(product), name: 'Tee', units: 5, paidOrders: 2, revenuePaise: 65000 },
    { productId: String(second), name: 'Case', units: 1, paidOrders: 1, revenuePaise: 10000 },
  ]);
  assert.deepEqual(r.channels, [{ channel: 'unattributed', visitors: null, paidOrders: 2, revenuePaise: 89850 }]);
  assert.equal(r.conversionRate, null);
  assert.doesNotMatch(JSON.stringify(r), /domain\.test|pay_example_|customer\.phone/i);
});

test('periods distinguish repeat guests from first purchases and require actual spend to calculate CAC', async t => {
  const history = sale(1, null, null, -50);
  history.order.customer.phone = '+91 90000-00000';
  const active = sale(2, null, null, 0);
  active.order.customer.phone = '09000000000';
  const rows = [active, sale(3, 'new@buyer.test'), sale(4, 'Two@buyer.test'), history];
  mock(t, { sales: rows });
  const report = await measure({ from, to, spendPaise: 10000 });
  assert.equal(report.paidOrders, 3);
  assert.equal(report.payingCustomers, 3);
  assert.equal(report.firstTimeCustomers, 2);
  assert.equal(report.repeatCustomers, 1);
  assert.equal(report.returningCustomers, 1);
  assert.equal(report.cacPaise, 5000);
  assert.equal((await measure({ from, to })).cacPaise, null);
  assert.equal((await measure({ from, to, spendPaise: 0 })).cacPaise, 0);
  rows.push(sale(5));
  const incomplete = await measure({ from, to, spendPaise: 10000 });
  assert.equal(incomplete.paidOrders, 4);
  assert.equal(incomplete.unidentifiedOrders, 1);
  assert.equal(incomplete.cacPaise, null);
  assert.doesNotMatch(JSON.stringify(incomplete), /9000000000|90000-00000|buyer.test/);
});

test('link conversions to measured sessions only, credit delayed payments and cap session conversion at one', async t => {
  const visits = [
    { ...visit(a, 'organic_search', ['product', 'cart', 'checkout', 'payment_attempt']), views: [product, second], carts: [product] },
    { ...visit(b, 'instagram', ['whatsapp', 'enquiry']), campaign: 'custom_case' },
    { ...visit('d'.repeat(32), 'direct'), firstVisit: null },
  ];
  const old = { ...visit(c, 'whatsapp'), campaign: 'gift_guide', firstVisit: date(-5) };
  const { events } = mock(t, { visits, previous: [old], sales: [
    sale(1, 'a@example.test', a), sale(2, 'a@example.test', a), sale(3, 'c@example.test', c, 0),
    sale(4, 'd@example.test', b, 1), // visit after order placement
  ] });
  const r = await measure({ from, to });
  assert.equal(r.paidOrders, 4);
  assert.equal(r.visitors, 2);
  assert.equal(r.organicVisitors, 1);
  assert.equal(r.conversionRate, 50);
  assert.equal(r.attributedOrders, 3);
  assert.equal(r.linkedPaidSessions, 1);
  assert.equal(r.abandonedCarts, 0);
  assert.deepEqual(r.pipeline, { visits: 2, product: 1, cart: 1, checkout: 1, payment_attempt: 1, whatsapp: 1, enquiry: 1, paid: 1 });
  assert.equal(r.channels.find(v => v.channel === 'organic_search').paidOrders, 2);
  assert.equal(r.channels.find(v => v.channel === 'unattributed').paidOrders, 1);
  assert.equal(r.campaigns[0].campaign, 'gift_guide');
  assert.equal(r.campaigns[0].paidOrders, 1);
  assert.equal(r.campaigns[0].visitors, 0);
  assert.equal(r.channels.reduce((s, v) => s + v.revenuePaise, 0), r.revenuePaise);
  assert.deepEqual(r.productFunnel, [
    { productId: String(product), visitors: 1, carts: 1, conversions: 1 },
    { productId: String(second), visitors: 1, carts: 0, conversions: 0 },
  ]);
  assert.deepEqual(events.mock.calls[0].arguments[0][0].$match.createdAt, { $gte: from, $lt: to });
  assert.deepEqual(events.mock.calls[1].arguments[0][0].$match.createdAt, { $lt: from });
  assert.ok(!JSON.stringify(r).includes(a));
});

test('cart inactivity requires 24 hours, excludes placed orders and avoids per-cart lookups', async t => {
  const { orders } = mock(t, { placed: [b], visits: [
    { ...visit(a, 'direct', ['cart']), last: new Date(+to - 24 * hour) },
    visit(b, 'instagram', ['cart', 'checkout']),
    { ...visit(c, 'other', ['cart']), last: new Date(+to - 23 * hour) },
  ] });
  const r = await measure({ from, to });
  assert.equal(r.abandonedCarts, 1);
  assert.equal(r.pipeline.cart, 3);
  assert.equal(r.conversionRate, 0);
  assert.equal(r.organicVisitors, 0);
  assert.equal(orders.mock.callCount(), 1);
  assert.deepEqual(orders.mock.calls[0].arguments[1].growthSession.$in, [a, b]);
});

test('invalid report boundaries, invalid costs and database failures never produce invented results', async t => {
  for (const input of [{ from: to, to }, { to: '2026-01-01' }, { from: new Date(NaN) }, { spendPaise: -1 }, { spendPaise: 0.2 }]) {
    await assert.rejects(measure(input), RangeError);
  }
  const { receipts } = mock(t);
  receipts.mock.mockImplementation(() => { throw new Error('data unavailable'); });
  await assert.rejects(measure({ from, to }), /data unavailable/);
});
