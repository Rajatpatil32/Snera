'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const deps = require('node:module').createRequire(require('node:path').resolve(__dirname, '../backend/package.json'));

// Opt in explicitly on a test machine. No production connection string is ever read.
test('MongoDB joins receipts, refund amounts, session events and order history for paid-only growth metrics', {
  skip: process.env.SNERA_LOCAL_MONGO_TESTS !== 'true',
}, async t => {
  const mongoose = deps('mongoose');
  const uid = () => randomBytes(16).toString('hex');
  const database = 'snera_test_growth_analytics_' + uid();
  await mongoose.connect('mongodb://127.0.0.1:28947/' + database, {
    directConnection: true, serverSelectionTimeoutMS: 3000, autoIndex: false, autoCreate: false,
  });
  t.after(async () => {
    try {
      if (mongoose.connection.name === database) await mongoose.connection.dropDatabase();
    } finally {
      await mongoose.disconnect();
    }
  });
  assert.equal(mongoose.connection.name, database);
  const Order = deps('./models/Order');
  const Receipt = deps('./models/GrowthReceipt');
  const Event = deps('./models/GrowthEvent');
  const { measure } = deps('./services/growth/analytics');
  await Promise.all([Order, Receipt, Event].map(model => model.createIndexes()));

  const to = new Date();
  const daysAgo = days => new Date(+to - days * 86400000);
  const from = daysAgo(7);
  const productId = new mongoose.Types.ObjectId();
  const organic = uid(), abandoned = uid(), cancelled = uid(), pending = uid(), delayed = uid();
  let counter = 0;
  async function order({ name, session, days, paid, status, method = 'razorpay', refund = 0, flag = 'paid' }) {
    const row = await Order.create({
      orderNumber: 'EXAMPLE-' + (++counter), createdAt: daysAgo(days),
      customer: { name, email: name + '@example.invalid', phone: '0000000000' },
      address: { line1: 'Sample', city: 'Sample', state: 'Sample', pincode: '000000' },
      items: [{ name: 'Test gift', productId, price: 200, qty: 2, customisation: 'private sample text' }],
      subtotal: 400, shippingFee: 99, total: 499, payment: { method, status: flag },
      status, growthSession: session,
    });
    if (paid === undefined) return;
    const gateway = method === 'razorpay';
    return Receipt.create({
      method, reference: 'REF' + counter, paidAt: daysAgo(paid), amountPaise: 49900,
      paidAtBasis: gateway ? 'payment_created' : 'offline_receipt', source: gateway ? 'webhook' : 'offline',
      orderId: row._id, refundedPaise: refund, netPaise: 49900 - refund,
      verifiedAt: to, verifiedBy: 'test-operator',
    });
  }
  const event = (session, channel, days, kind = 'visit') => ({
    session, channel, kind, createdAt: daysAgo(days), eventId: uid(), path: '/product',
    productId: ['cart', 'product'].includes(kind) ? productId : undefined,
    campaign: session === delayed ? 'gift_guide' : '',
  });
  await Event.insertMany([
    event(organic, 'organic_search', 6), event(organic, 'organic_search', 5.99, 'product'),
    event(organic, 'organic_search', 5.982, 'cart'), event(organic, 'organic_search', 5.981, 'checkout'),
    event(abandoned, 'direct', 3), event(abandoned, 'direct', 2.999),
    event(abandoned, 'direct', 2.998, 'cart'), event(cancelled, 'referral', 5),
    event(pending, 'email', 2.01), event(pending, 'email', 2.009, 'cart'),
    event(delayed, 'whatsapp', 8), event(uid(), 'other', 0), event(uid(), 'other', 1, 'cart'),
  ]);
  await order({ name: 'sam', days: 10, paid: 9 });
  const proof = await order({ name: 'SAM', session: organic, days: 5.98, paid: 5.97, refund: 24950 });
  await order({ name: 'cancelled', session: cancelled, days: 4.999, paid: 4, status: 'cancelled' });
  await order({ name: 'refunded', days: 5, paid: 4, refund: 49900 });
  await order({ name: 'pending', session: pending, days: 2, flag: 'pending' });
  await order({ name: 'legacy', days: 2 });
  await order({ name: 'delayed', session: delayed, days: 7.999, paid: 1, method: 'whatsapp', flag: 'pending' });
  await order({ name: 'untracked', days: 1, paid: 0.9 });
  await order({ name: 'boundary', days: 0, paid: 0 });
  const { _id, ...copy } = proof.toObject();
  await assert.rejects(Receipt.create({ ...copy, reference: 'different' }), { code: 11000 });
  await assert.rejects(Receipt.create({ ...copy, orderId: new mongoose.Types.ObjectId() }), { code: 11000 });

  const week = await measure({ from, to, spendPaise: 0 });
  assert.equal(week.paidOrders, 3);
  assert.equal(week.revenuePaise, 124750);
  assert.equal(week.payingCustomers, 3);
  assert.equal(week.firstTimeCustomers, 2);
  assert.equal(week.repeatCustomers, 1);
  assert.equal(week.unverifiedOrders, 1);
  assert.equal(week.cacPaise, null);
  assert.equal(week.visitors, 4);
  assert.equal(week.organicVisitors, 1);
  assert.equal(week.conversionRate, 25);
  assert.equal(week.attributedOrders, 2);
  assert.equal(week.abandonedCarts, 1);
  assert.equal(week.pipeline.cart, 3);
  assert.equal(week.pipeline.paid, 1);
  assert.equal(week.channels.find(c => c.channel === 'organic_search').revenuePaise, 24950);
  assert.equal(week.channels.find(c => c.channel === 'unattributed').paidOrders, 1);
  assert.deepEqual(week.campaigns, [
    { campaign: 'gift_guide', channel: 'whatsapp', visitors: 0, paidOrders: 1, revenuePaise: 49900 },
  ]);
  assert.deepEqual(week.products, [
    { productId: String(productId), name: 'Test gift', paidOrders: 3, units: 6, revenuePaise: 100000 },
  ]);
  assert.deepEqual(week.productFunnel, [
    { productId: String(productId), visitors: 1, carts: 1, conversions: 1 },
  ]);
  assert.doesNotMatch(JSON.stringify(week), /@example.invalid|private sample text|test-operator/);
  assert.ok(!JSON.stringify(week).includes(organic));
  const all = await measure({ to });
  assert.equal(all.paidOrders, 4);
  assert.equal(all.revenuePaise, 174650);
  assert.equal(all.payingCustomers, 3);
  assert.equal(all.repeatCustomers, 1);
  assert.equal(all.linkedPaidSessions, 2);
  assert.equal(all.visitors, 5);
  assert.equal(all.conversionRate, 40);
});
