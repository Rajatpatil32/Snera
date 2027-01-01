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

async function request(path, expected, body, method) {
  const response = await fetch('http://127.0.0.1:' + server.address().port + '/orders' + path, {
    method: method || (body ? 'POST' : 'GET'),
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
  const stats = { totalOrders: 4, pendingOrders: 2, confirmedOrders: 0, processingOrders: 0, shippedOrders: 0, deliveredOrders: 1,
    cancelledOrders: 1, totalRevenue: 1250, todayOrders: 1 };
  const rows = [];
  const aggregate = t.mock.method(Order.collection, 'aggregate', pipeline => {
    const group = pipeline[0].$group;
    assert.equal(group.todayOrders.$sum.$cond[0].$gte[1].toISOString().slice(11), '18:30:00.000Z');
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

test('admin search combines literal customer/product text with payment and status filters', async t => {
  const search = '/admin/search';
  const anonymous = await fetch('http://127.0.0.1:' + server.address().port + '/orders' + search, { method: 'POST' });
  assert.equal(anonymous.status, 401);
  assert.match(anonymous.headers.get('cache-control'), /no-store/);
  await request(search, 400, { q: { name: 'Test' } });
  await request(search, 400, { q: 'a'.repeat(81) });
  await request('?status=unknown', 400);
  await request('?payment=invalid', 400);
  let lookup;
  const expected = { _id: productId, orderNumber: 'SNR01001', customer,
    items: [{ name: 'Shirt', qty: 3, image: '/uploads/blue.webp' }] };
  t.mock.method(Order.collection, 'aggregate', pipeline => {
    const [match, project, union, invites, facet] = pipeline;
    assert.equal(union.$unionWith.coll, 'stlorders');
    assert.deepEqual(union.$unionWith.pipeline.at(-1).$match, match.$match);
    assert.equal(invites.$unionWith.coll, 'invitation_orders');
    assert.deepEqual(invites.$unionWith.pipeline.at(-1).$match, match.$match);
    const steps = facet.$facet.orders;
    lookup = { filter: match.$match, opts: { projection: project.$project, skip: steps[1].$skip, limit: steps[2].$limit } };
    return { toArray: async () => [{ orders: [structuredClone(expected)], counts: [{ total: 31 }] }] };
  });
  const result = await request(search, 200, { q: 'A+B [XL]', status: 'pending', payment: 'paid', page: 2, limit: 15 });
  assert.equal(result.orders[0].items[0].image, 'https://cdn.snera.in/images/blue.webp');
  assert.equal(result.pages, 3);
  const { filter, opts } = lookup;
  assert.equal(opts.skip, 15);
  assert.equal(opts.limit, 15);
  assert.equal(filter.status, 'pending');
  assert.equal(filter['payment.status'], 'paid');
  for (const key of ['items.image','items.colour','items.size','items.productId','items.qty','customer.phone','payment.method']) {
    assert.equal(opts.projection[key], 1, key);
  }
  for (const key of ['address','items.measurements','items.customisation','payment.razorpayPaymentId','notes']) {
    assert.equal(opts.projection[key], undefined, key);
  }
  const terms = Object.assign({}, ...filter.$or);
  for (const key of ['items.name','customer.name','customer.email','trackingId','items.colour','items.size']) {
    assert.ok(terms[key].test('a+b [xl]'));
    assert.ok(!terms[key].test('AB X'));
  }
  await request(search, 200, { q: '#SNR01001' });
  assert.ok(lookup.filter.$or[0].orderNumber.test('SNR01001'));
  await request('?page=1&limit=1', 200);
  assert.deepEqual(lookup.filter, {});
  await request('?today=1', 200);
  assert.equal(lookup.filter.createdAt.$gte.toISOString().slice(11), '18:30:00.000Z');
});

test('order detail recovers older photos without persisting them and rejects stale or unsafe edits', async t => {
  const path = '/' + productId;
  const updatedAt = new Date('2026-12-15T21:00:00Z');
  const record = { _id: productId, status: 'confirmed', updatedAt, trackingId: 'AWB',
    payment: { method: 'razorpay', status: 'paid' },
    items: [{ name: 'Shirt', qty: 1, productId, colour: 'Red' }] };
  t.mock.method(Order.collection, 'findOne', async () => structuredClone(record));
  t.mock.method(Product.collection, 'find', () => ({
    toArray: async () => [{ _id: productId, colorGroups: [{ name: 'Red', images: ['red.webp'] }] }],
  }));
  const write = t.mock.method(Order.collection, 'findOneAndUpdate', async (filter, update) => {
    if (+filter.updatedAt !== +updatedAt || filter.status !== record.status) return null;
    return { ...record, ...update.$set };
  });
  await request('/invalid-id', 400);
  const detail = await request(path, 200);
  assert.equal(detail.items[0].image, 'https://cdn.snera.in/images/red.webp');
  assert.equal(detail.items[0].imageSource, 'catalogue');
  const patch = (body, status) => request(path, status, body, 'PATCH');
  await patch({ status: 'wrong' }, 400);
  await patch({ payment: { status: 'paid' } }, 400);
  await patch({ notes: { value: 'x' } }, 400);
  await patch({ trackingId: 'A', expectedUpdatedAt: 'not a timestamp' }, 400);
  assert.equal(write.mock.callCount(), 0);
  await patch({ status: 'delivered', expectedUpdatedAt: '2020-01-01T00:00:00.000Z' }, 409);
  const saved = await patch({ trackingId: '', notes: 'Keep this', expectedUpdatedAt: detail.updatedAt }, 200);
  assert.equal(saved.trackingId, '');
  assert.equal(saved.notes, 'Keep this');
  assert.equal(saved.items[0].imageSource, 'catalogue');
  assert.equal(saved.payment.status, 'paid');
  const changes = write.mock.calls[1].arguments[1].$set;
  assert.deepEqual(Object.keys(changes).sort(), ['notes', 'trackingId', 'updatedAt']);
});

test('old WhatsApp checkout clients cannot create an order, even with a claimed confirmation', async t => {
  const save = t.mock.method(Order, 'createForCheckout', async () => { throw Error('unexpected order'); });
  const lookup = t.mock.method(Product, 'find', () => { throw Error('unexpected catalogue request'); });
  const response = await request('', 409, { customer, address, items, status:'confirmed',
    payment: { method:'whatsapp', status:'paid' } });
  assert.match(response.error, /No order was placed/);
  assert.equal(save.mock.callCount(), 0);
  assert.equal(lookup.mock.callCount(), 0);
});

function mockShipment(t, initial = {}) {
  const record = { _id: productId, orderNumber:'SNR01001', customer, status:'processing', items:[],
    payment:{ method:'razorpay',status:'paid' }, courier:'Delhivery', updatedAt:new Date('2026-12-01T00:00:00Z'), ...initial };
  const sent = [];
  const env = { BREVO_API_KEY:'', EMAIL_USER:'store@example.invalid', EMAIL_PASS:'dummy', EMAIL_FROM:'store@example.invalid' };
  for (const [key, val] of Object.entries(env)) {
    const old = process.env[key];
    process.env[key] = val;
    t.after(() => { if (old == null) delete process.env[key]; else process.env[key] = old; });
  }
  const transport = { async sendMail(mail) { sent.push(mail); return { accepted: [mail.to,mail.cc].filter(Boolean), rejected: [] }; } };
  t.mock.method(deps('nodemailer'), 'createTransport', () => transport);
  t.mock.method(Order.collection, 'findOne', async () => structuredClone(record));
  const apply = update => {
    Object.assign(record,update.$set);
    for (const k of Object.keys(update.$unset || {})) delete record[k];
  };
  t.mock.method(Order.collection, 'findOneAndUpdate', async (filter, update) => {
    if (+filter.updatedAt !== +record.updatedAt || filter.status !== record.status ||
        ('trackingEmailStatus' in filter && filter.trackingEmailStatus !== (record.trackingEmailStatus ?? null))) return null;
    apply(update);
    return structuredClone(record);
  });
  t.mock.method(Order.collection, 'updateOne', async (filter, update) => {
    assert.ok(filter.trackingEmailAttempt && filter.trackingEmailAttempt === record.trackingEmailAttempt);
    assert.equal(update.$set.updatedAt,undefined);
    apply(update);
    return { matchedCount:1 };
  });
  const edit = (patch, expected = 200) => request('/'+productId,expected,{expectedUpdatedAt:record.updatedAt.toISOString(),...patch},'PATCH');
  return {record,sent,transport,edit};
}

test('saving an ID, editing tracking later and opening Track Order use the same link and single CC', async t => {
  const {record,sent,edit} = mockShipment(t);
  await edit({trackingId:'A123', expectedUpdatedAt:'2020-01-01T00:00:00Z'},409);
  await edit({notes:'Pack carefully'});
  assert.equal(sent.length,0);
  const saved = await edit({trackingId:' A123 '});
  assert.equal(saved.trackingEmailStatus,'sent');
  assert.equal(saved.trackingEmailAttempt,undefined);
  assert.equal(record.trackingEmailStatus,'sent');
  assert.equal(sent.length,1);
  assert.equal(sent[0].to,customer.email);
  assert.equal(sent[0].cc,'snera.store@gmail.com');
  assert.match(sent[0].text,/package\/A123/);
  await edit({status:'shipped'});
  await edit({trackingId:' A123 ', notes:'Checked'});
  assert.equal(sent.length,1);
  const trackingUrl='https://www.delhivery.com/tracking?waybill=A123';
  await edit({trackingUrl});
  assert.equal(sent.length,2);
  assert.ok(sent[1].html.includes(trackingUrl));
  const tracked = await request('/track',200,{orderNumber:record.orderNumber,contact:customer.email});
  assert.equal(tracked.courierTrackingUrl,trackingUrl);
  assert.equal(tracked.trackingEmailStatus,undefined);
  await edit({trackingUrl});
  await edit({trackingId:'B456'});
  assert.equal(record.trackingUrl,'');
  assert.equal(sent.length,3);
  assert.match(sent[2].html,/package\/B456/);
  assert.doesNotMatch(sent[2].html,/A123/);
  await edit({courier:'Blue Dart'});
  assert.equal(sent.length,4);
  assert.match(sent[3].html,/bluedart.com.*B456/);
  await edit({trackingId:''});
  assert.equal(sent.length,4);
  await edit({trackingId:'LATE'});
  assert.equal(sent.length,5);
  await edit({status:'delivered',trackingId:'archived'});
  assert.equal(sent.length,5);
});

test('shipping with legacy tracking, late tracking and failed submissions can be handled without duplicate sends', async t => {
  const {record,sent,transport,edit} = mockShipment(t,{trackingId:'EXISTING'});
  await edit({status:'shipped'});
  assert.equal(sent.length,1);
  await edit({status:'shipped'});
  await edit({retryTrackingEmail:true},400);
  assert.equal(sent.length,1);
  for (const trackingUrl of ['javascript:alert(1)','https://delhivery.com.example.org/a','https://user@delhivery.com/a','http://delhivery.com/a']) {
    await edit({trackingId:'NO',trackingUrl},400);
  }
  assert.equal(record.trackingId,'EXISTING');
  const original=transport.sendMail;
  transport.sendMail=async message=>{ sent.push(message);return {rejected:['snera.store@gmail.com']}; };
  const res=await edit({trackingId:'NEW',status:'shipped'});
  assert.equal(res.trackingEmailStatus,'unconfirmed');
  assert.equal(record.trackingId,'NEW');
  await edit({notes:'saved'});
  assert.equal(sent.length,2);
  transport.sendMail=original;
  await edit({retryTrackingEmail:true});
  assert.equal(record.trackingEmailStatus,'sent');
  assert.equal(sent.length,3);
  await edit({retryTrackingEmail:true},400);
});

test('two competing admin saves lead to one shipment notice and a stale-edit conflict', async t => {
  const {record,sent} = mockShipment(t);
  const body = {trackingId:'SAME',status:'shipped',expectedUpdatedAt:record.updatedAt.toISOString()};
  const send = async () => fetch('http://127.0.0.1:'+server.address().port+'/orders/'+productId, {
    method:'PATCH',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify(body)
  }).then(res=>res.status);
  assert.deepEqual((await Promise.all([send(),send()])).sort(),[200,409]);
  assert.equal(sent.length,1);
});

test('the fixed tracking preview is authenticated, rate limited and independent of any order', async t => {
  const {sent,record} = mockShipment(t);
  const before = structuredClone(record);
  const path = '/admin/tracking-email-test';
  const anon = await fetch('http://127.0.0.1:'+server.address().port+'/orders'+path,{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({sendTest:true}),
  });
  assert.equal(anon.status,401);
  await request(path,400,{sendTest:true,to:customer.email});
  assert.deepEqual(await request(path,200,{sendTest:true}),{accepted:true,provider:'SMTP'});
  await request(path,429,{sendTest:true});
  assert.equal(sent.length,1);
  assert.deepEqual(record,before);
  const [mail] = sent;
  assert.equal(mail.to,'snera.store@gmail.com');
  assert.equal(mail.cc,undefined);
  assert.equal(mail.bcc,undefined);
  assert.ok(mail.subject.startsWith('[TEST] '));
  for (const part of [mail.text,mail.html]) {
    assert.ok(part.includes('https://www.delhivery.com/track/package/SNERA-DEMO-12345'));
    assert.ok(part.includes('track-order?order=SNERA-TEST-01'));
    assert.ok(!part.includes(record.orderNumber) && !part.includes(customer.email));
  }
});

test('a saved ID with no email record can be sent once without editing fulfilment', async t => {
  const {record,sent,edit} = mockShipment(t,{status:'confirmed',trackingId:'LEGACY'});
  await edit({notes:'only notes'});
  assert.equal(sent.length,0);
  await edit({retryTrackingEmail:true});
  assert.equal(record.status,'confirmed');
  assert.equal(record.trackingId,'LEGACY');
  assert.equal(record.trackingEmailProvider,'SMTP');
  assert.ok(record.trackingEmailAt);
  assert.equal(record.trackingEmailStatus,'sent');
  await edit({retryTrackingEmail:true},400);
  await edit({status:'shipped'});
  assert.equal(sent.length,1);
});

test('first pasted link for unnotified ID sends even if equal to the generated URL', async t => {
  const {sent,edit} = mockShipment(t,{trackingId:'LEGACY'});
  const trackingUrl='https://www.delhivery.com/track/package/LEGACY';
  await edit({trackingUrl});
  await edit({trackingUrl});
  assert.equal(sent.length,1);
});
