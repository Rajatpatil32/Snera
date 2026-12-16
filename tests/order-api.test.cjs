'use strict';
// Express + Mongoose queries, with only the database/creation calls replaced.
const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { randomBytes } = require('node:crypto');
const deps = require('node:module').createRequire(require('node:path').resolve(__dirname, '../backend/package.json'));
const express = deps('express');
const jwt = deps('jsonwebtoken');
const Order = deps('./models/Order');
const Product = deps('./models/Product');
const Collection = deps('./models/Collection');
const { MAX_ITEMS } = deps('./services/orderPricing');
const secret = randomBytes(32).toString('hex');
const token = jwt.sign({ id: '123456789012345678901234', adminId: 'test' }, secret);
const customer = { name: 'Test', email: 'test@example.com', phone: '9876543210' };
const address = { line1: 'Test', city: 'Mumbai', state: 'Maharashtra', pincode: '400001' };
const productId = '123456789012345678901234';
const items = [{ productId, size: 'XL', colour: 'Red', qty: 2, price: 100 }];
let server;

test.before(async () => {
  process.env.JWT_SECRET = secret;
  process.env.COD_ENABLED = 'false';
  const app = express();
  app.use(express.json());
  app.use('/orders', deps('./routes/orders'));
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
});
test.after(() => server.close());

async function request(path, expected, body) {
  const response = await fetch('http://127.0.0.1:' + server.address().port + '/orders' + path, {
    method: body ? 'POST' : 'GET',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
  });
  const data = await response.json();
  assert.equal(response.status, expected, JSON.stringify(data));
  return data;
}

test('over-limit carts and disabled COD fail before catalogue reads', async t => {
  const find = t.mock.method(Product, 'find', () => { throw Error('Unexpected product lookup'); });
  const tooMany = await request('', 400, { customer, address, items: Array(MAX_ITEMS + 1).fill(items[0]) });
  assert.match(tooMany.error, /at most/);
  const cod = await request('', 400, { customer, address, items, payment: { method: 'cod' } });
  assert.match(cod.error, /Cash on Delivery/);
  assert.equal(find.mock.callCount(), 0);
});

test('checkout keeps sizes, colours, stock, and server pricing when fetching fewer product fields', async t => {
  const product = {
    _id: productId, name: 'Shirt', category: 'T-Shirts', price: 500, sizes: ['XL'],
    sizePricing: [{ size: 'XL', extraPrice: 25 }],
    colorGroups: [{ name: 'Red', hex: '#ff0000', images: ['red.webp'], soldSizes: [] }],
    description: 'Unneeded text',
  };
  t.mock.method(Product.collection, 'find', (_, { projection }) => {
    assert.equal(projection.description, undefined);
    const selected = { _id: productId };
    for (const key in projection) selected[key] = product[key];
    return { toArray: async () => [selected] };
  });
  t.mock.method(Collection.collection, 'find', () => ({ toArray: async () => [{ name: 'T-Shirts', group: 'apparel' }] }));
  const save = t.mock.method(Order, 'create', async data => data);
  const result = await request('', 201, { customer, address, items, total: 200 });
  assert.equal(result.priceAdjusted, true);
  assert.equal(result.order.total, 1050);
  assert.equal(result.order.items[0].image, 'red.webp');
  assert.equal(result.order.items[0].colour, 'Red');
  assert.deepEqual(result.order.payment, { method: 'razorpay', status: 'pending' });
  product.colorGroups[0].soldSizes.push('XL');
  assert.match((await request('', 400, { customer, address, items })).error, /sold out/);
  assert.equal(save.mock.callCount(), 1);
});

test('dashboard uses one summary and one limited recent query, with zero defaults', async t => {
  const stats = { totalOrders: 4, pendingOrders: 2, shippedOrders: 0, deliveredOrders: 1,
    cancelledOrders: 1, totalRevenue: 1250, todayOrders: 1 };
  const rows = [];
  const aggregate = t.mock.method(Order.collection, 'aggregate', pipeline => {
    const group = pipeline[0].$group;
    assert.deepEqual(group.totalRevenue.$sum.$cond, [{ $eq: ['$payment.status', 'paid'] }, '$total', 0]);
    return { toArray: async () => rows };
  });
  const recent = t.mock.method(Order.collection, 'find', (_, { limit, projection }) => {
    assert.equal(limit, 5);
    assert.equal(projection['items.name'], 1);
    assert.equal(projection['customer.email'], 1);
    assert.equal(projection.address, undefined);
    return { toArray: async () => [] };
  });
  const empty = await request('/stats/summary', 200);
  for (const key in stats) assert.equal(empty[key], 0);
  rows.push({ _id: null, ...stats });
  assert.deepEqual(await request('/stats/summary', 200), { ...stats, recentOrders: [] });
  assert.equal(aggregate.mock.callCount(), 2);
  assert.equal(recent.mock.callCount(), 2);
});

test('tracking still requires matching contact and preserves the default courier', async t => {
  const orderNumber = 'SNR01001';
  t.mock.method(Order.collection, 'findOne', async () => ({
    orderNumber, customer, status: 'shipped', trackingId: 'A123', items: [{ name: 'Shirt', qty: 2 }],
  }));
  await request('/track', 404, { orderNumber, contact: 'wrong@example.com' });
  const order = await request('/track', 200, { orderNumber, contact: customer.email });
  assert.deepEqual(order.customer, { name: 'Test' });
  assert.equal(order.courier, 'Blue Dart');
  assert.match(order.courierTrackingUrl, /bluedart.*A123/);
});

test('parallel checkouts seed once, retry order number conflicts only, and pass SNR99999', async t => {
  let highest = 'SNR99998';
  const lookup = t.mock.method(Order.collection, 'findOne', async (_, opts) => {
    assert.equal(opts.collation.numericOrdering, true);
    return { orderNumber: highest };
  });
  const data = { customer, address, items: [], subtotal: 500, total: 599 };
  const insert = t.mock.method(Order.collection, 'insertOne', async doc => ({ insertedId: doc._id }));
  const saved = await Promise.all(Array.from({ length: 10 }, () => Order.createForCheckout(data)));
  assert.equal(lookup.mock.callCount(), 1);
  assert.deepEqual(saved.map(o => o.orderNumber).sort(), Array.from({ length: 10 }, (_, i) => 'SNR' + (99999 + i)).sort());
  highest = 'SNR100102';
  insert.mock.mockImplementationOnce(async () => { throw Object.assign(Error('duplicate'), { code: 11000, keyPattern: { orderNumber: 1 } }); });
  assert.equal((await Order.createForCheckout(data)).orderNumber, 'SNR100103');
  assert.equal(lookup.mock.callCount(), 2);
  insert.mock.mockImplementationOnce(async () => { throw Object.assign(Error('other'), { code: 11000, keyPattern: { _id: 1 } }); });
  await assert.rejects(Order.createForCheckout(data), /other/);
  assert.equal(insert.mock.callCount(), 13);
});
