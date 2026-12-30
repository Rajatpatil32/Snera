'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const deps = require('node:module').createRequire(require.resolve('../backend/package.json'));
const minute = 60000;

test('WhatsApp reminder references are bounded and never trust customer-provided content', () => {
  const { enquiryReferences } = deps('./services/checkoutReminderProducts');
  const ref = {productId:'1234567890abcdef01234567', qty:2, size:'12 / Black'};
  for (const value of [undefined, '{', '{}', [ref], 'x'.repeat(25000)]) assert.deepEqual(enquiryReferences(value),[]);
  assert.deepEqual(enquiryReferences(JSON.stringify([null, {...ref,qty:0}, {...ref,qty:51}, {...ref,qty:1.5},
    {...ref, productId:{$gt:0}}, {...ref, colour:[], name:'Unverified', url:'https://fake.invalid', image:'fake.jpg'}])), [ref]);
  assert.equal(enquiryReferences(JSON.stringify(Array(51).fill(ref))).length,50);
});

test('only explicit checkout requests from the storefront enable reminders', () => {
  const { requested } = deps('./services/checkoutReminders');
  const request = (origin, checkoutReminder) => requested({ get: () => origin, body: { checkoutReminder } });
  assert.equal(request('https://snera.in', true), true);
  assert.equal(request('https://www.snera.in', 'true'), true);
  assert.equal(request('https://snera.in'), false);
  assert.equal(request('https://snera.in', 'false'), false);
  assert.equal(request('https://snera.in.example.invalid', true), false);
  assert.equal(request(undefined, true), false);
});

test('checkout reminders with isolated MongoDB and mocked delivery', {
  skip: process.env.SNERA_LOCAL_MONGO_TESTS !== 'true',
}, async t => {
  const db = deps('mongoose');
  const name = 'snera_test_reminders_' + randomBytes(8).toString('hex');
  await db.connect('mongodb://127.0.0.1:28947/' + name, { directConnection: true });
  t.after(async () => {
    try { await db.connection.dropDatabase(); } finally { await db.disconnect(); }
  });
  const original = process.env.CHECKOUT_REMINDERS_ENABLED;
  process.env.CHECKOUT_REMINDERS_ENABLED = 'true';
  t.after(() => {
    if (original === undefined) delete process.env.CHECKOUT_REMINDERS_ENABLED;
    else process.env.CHECKOUT_REMINDERS_ENABLED = original;
  });

  const send = t.mock.method(deps('./services/email'), 'sendCheckoutReminder', async () => true);
  const unpaid = t.mock.method(deps('./services/growth/payments'), 'isUnpaidForReminder', async () => true);
  const { prepare, drain, schedule, arm, touch } = deps('./services/checkoutReminders');
  const jobs = db.connection.collection('checkoutreminders');
  const leads = db.connection.collection('growthleads');
  const orders = deps('./models/Order').collection;
  const receipts = deps('./models/GrowthReceipt').collection;
  await prepare();

  let number = 10000;
  const customer = { name: 'Sample', phone: '9000000000', email: 'sample@example.invalid' };
  const started = new Date(Date.now() - 31 * minute);
  const chat = { kind: 'whatsapp', customer, requested: true, started };
  async function reset() {
    await Promise.all([jobs, leads, orders, receipts].map(c => c.deleteMany({})));
    send.mock.resetCalls();
    unpaid.mock.resetCalls();
  }
  async function checkout(overrides = {}) {
    const order = {
      _id: new db.Types.ObjectId(), orderNumber: 'SNR' + (++number), total: 625, customer,
      status: 'pending', createdAt: started, updatedAt: started,
      payment: { method: 'razorpay', status: 'pending', razorpayOrderId: 'order_' + number },
      ...overrides,
    };
    await orders.insertOne(order);
    return order;
  }
  // Bring an already-armed row to its deadline without changing the system clock.
  async function makeDue() {
    const result = await jobs.updateOne({ state: 'pending' }, { $set: { due: new Date(Date.now() - 1000) } });
    assert.equal(result.matchedCount, 1);
  }
  async function armedCheckout() {
    const order = await checkout();
    const token = await schedule({ ...chat, kind: 'razorpay', order });
    await arm(order);
    await makeDue();
    return { order, token };
  }

  await t.test('no historical scan, implicit consent, invalid address, or COD enrolment', async () => {
    const order = await checkout();
    await arm(order);
    for (const requested of [undefined, false, 'true']) {
      await schedule({ ...chat, requested });
      await schedule({ ...chat, kind: 'razorpay', order, requested });
    }
    await schedule({ ...chat, kind: 'cod' });
    await schedule({ ...chat, customer: { ...customer, email: 'invalid' } });
    await drain();
    assert.equal(await jobs.countDocuments(), 0);
    assert.equal(send.mock.callCount(), 0);
    assert.equal(unpaid.mock.callCount(), 0);
  });

  await t.test('no delivery before 30 minutes idle, valid activity restarts the wait', async () => {
    await reset();
    const recent = new Date(Date.now() - 10 * minute);
    const token = await schedule({ ...chat, started: recent });
    const row = await jobs.findOne({});
    assert.equal(+row.due, +recent + 30 * minute);
    assert.equal(await touch('a'.repeat(64)), false);
    assert.equal(+(await jobs.findOne({})).due, +row.due);
    const before = Date.now();
    assert.equal(await touch(token), true);
    const later = await jobs.findOne({});
    assert.ok(+later.due >= before + 30 * minute && +later.due <= Date.now() + 30 * minute);
    await drain();
    assert.equal(send.mock.callCount(), 0);
    await makeDue();
    await Promise.all([drain(), drain(), drain()]);
    assert.equal(send.mock.callCount(), 1);
    assert.equal(send.mock.calls[0].arguments[0].email, customer.email);
    assert.equal(send.mock.calls[0].arguments[0].kind, 'whatsapp');
    assert.equal(unpaid.mock.callCount(), 0);
    assert.equal(await touch(token), false);
    await schedule({ ...chat, started: new Date() });
    await drain();
    assert.equal(await jobs.countDocuments({ state: 'pending' }), 0);
    assert.equal(send.mock.callCount(), 1);
  });

  await t.test('a Razorpay checkout waits for a provider ID, then sends only once', async () => {
    await reset();
    const order = await checkout();
    const unarmed = { ...order, payment: { method: 'razorpay', status: 'pending' } };
    await schedule({ ...chat, kind: 'razorpay', order: unarmed });
    await arm(unarmed);
    await drain();
    assert.equal(send.mock.callCount(), 0);
    assert.equal(unpaid.mock.callCount(), 0);
    await arm(order);
    await drain();
    assert.equal(send.mock.callCount(), 0);
    await makeDue();
    await Promise.all([drain(), drain()]);
    await drain();
    assert.equal(send.mock.callCount(), 1);
    assert.equal(send.mock.calls[0].arguments[0].kind, 'razorpay');
    assert.equal(unpaid.mock.calls[0].arguments[0].orderNumber, order.orderNumber);
    const row = await jobs.findOne({});
    assert.equal(row.email, undefined);
    assert.equal(row.phone, undefined);
    assert.equal(row.tokenHash, undefined);
  });

  await t.test('payment, refund, order cancellation, admin edit or separate receipt suppresses a reminder', async () => {
    for (const change of [
      { 'payment.status': 'paid' }, { 'payment.status': 'refunded' },
      { status: 'cancelled' }, { updatedAt: new Date(), notes: 'staff replied' },
    ]) {
      await reset();
      const { order } = await armedCheckout();
      await orders.updateOne({ _id: order._id }, { $set: change });
      await drain();
      assert.equal(send.mock.callCount(), 0, JSON.stringify(change));
    }
    await reset();
    const { order } = await armedCheckout();
    await receipts.insertOne({ orderId: order._id, verifiedAt: new Date(), netPaise: 0 });
    await drain();
    assert.equal(send.mock.callCount(), 0);
    assert.equal(unpaid.mock.callCount(), 0);
  });

  await t.test('uncertain provider result and changes during verification cannot trigger mail', async () => {
    await reset();
    await armedCheckout();
    unpaid.mock.mockImplementationOnce(async () => false);
    await drain();
    assert.equal(unpaid.mock.callCount(), 1);
    assert.equal(send.mock.callCount(), 0);
    for (const action of ['payment', 'activity']) {
      await reset();
      const { order, token } = await armedCheckout();
      unpaid.mock.mockImplementationOnce(async () => {
        if (action === 'payment') await receipts.insertOne({ orderId: order._id, verifiedAt: new Date() });
        else await touch(token);
        return true;
      });
      await drain();
      assert.equal(unpaid.mock.callCount(), 1);
      assert.equal(send.mock.callCount(), 0, action);
    }
  });

  await t.test('a staff reply, do-not-contact flag or more recent checkout cancels a WhatsApp follow-up', async () => {
    for (const lead of [
      { phone: customer.phone, stage: 'New', updated: new Date() },
      { email: customer.email, stage: 'Do not contact', updated: new Date(+started - minute) },
      { phone: customer.phone, stage: 'New', callOnly: true },
    ]) {
      await reset();
      await schedule(chat);
      await leads.insertOne(lead);
      await drain();
      assert.equal(send.mock.callCount(), 0);
    }
    for (const method of ['cod', 'razorpay']) {
      await reset();
      await schedule(chat);
      const sameBuyer = method === 'cod'
        ? { ...customer, email: 'different@example.invalid' }
        : { ...customer, phone: '9000000001', email: customer.email.toUpperCase() };
      await checkout({ customer: sameBuyer, createdAt: new Date(), updatedAt: new Date(),
        status: method === 'cod' ? 'confirmed' : 'pending', payment: { method, status: 'pending' } });
      await drain();
      assert.equal(send.mock.callCount(), 0, method);
    }
  });

  await t.test('withdrawn consent and ambiguous provider responses never cause a retry', async () => {
    await reset();
    const token = await schedule(chat);
    assert.equal(await touch(token, true), true);
    assert.equal(await touch(token), false);
    await drain();
    assert.equal(send.mock.callCount(), 0);
    await schedule(chat);
    await schedule({ ...chat, requested: false, started: new Date() });
    await drain();
    assert.equal(send.mock.callCount(), 0);
    for (const failure of [async () => false, async () => { throw Error('Timeout'); }]) {
      await reset();
      await schedule(chat);
      send.mock.mockImplementationOnce(failure);
      await drain();
      await drain();
      assert.equal(send.mock.callCount(), 1);
      const row = await jobs.findOne({});
      assert.equal(row.state, 'uncertain');
      assert.equal(row.email, undefined);
      assert.equal(row.phone, undefined);
    }
  });
});

test('HTTP checkout enrols only on a new request, arms after Razorpay creation, handles activity and cancellation', {
  skip:process.env.SNERA_LOCAL_MONGO_TESTS !== 'true',
}, async t => {
  const db = deps('mongoose');
  await db.connect('mongodb://127.0.0.1:28947/snera_test_followup_' + require('node:crypto').randomBytes(8).toString('hex'), {directConnection:true});
  t.after(async () => { await db.connection.dropDatabase(); await db.disconnect(); });
  const jobs = db.connection.collection('checkoutreminders');
  const api = deps('express');
  const app = api();
  const reminders = deps('./services/checkoutReminders');
  const payment = deps('./services/payment');
  t.mock.method(deps('./services/adminAlerts'), 'notify', () => {});
  t.mock.method(payment,'createRazorpayOrder',async amount => ({ id:'order_Mock12345', amount:amount*100, currency:'INR' }));
  const unpaid = t.mock.method(deps('./services/growth/payments'),'isUnpaidForReminder',async () => true);
  const mail = t.mock.method(deps('./services/email'),'sendCheckoutReminder',async () => true);
  app.use(api.json(),deps('./routes/orders'));
  const server = app.listen(0,'127.0.0.1');
  await require('node:events').once(server,'listening');
  t.after(() => server.close());
  const url = 'http://127.0.0.1:'+server.address().port;
  const post = async (path, body) => {
    const res = await fetch(url+path,{method:'POST', headers:{Origin:'https://snera.in','Content-Type':'application/json'},body:JSON.stringify(body)});
    const data = await res.json();
    assert.ok(res.ok, data.error);
    return data;
  };
  const productId = new db.Types.ObjectId();
  await deps('./models/Product').collection.insertOne({
    _id:productId, name:'Test tee', slug:'test-tee', category:'T-Shirts', isActive:true, sizes:['XL'], price:500, images:['shirt.webp'],
  });
  const customer = {name:'Test buyer',email:'buyer@example.invalid',phone:'9898989898'};
  const payload = {customer, address:{line1:'Test', city:'Indore', state:'MP',pincode:'452001'},
    items:[{productId:String(productId),size:'XL',qty:1}], payment:{method:'razorpay'},checkoutReminder:true};
  const {order,reminderToken:token} = await post('/',payload);
  assert.match(token,/^[a-f0-9]{64}$/);
  assert.equal((await jobs.findOne({})).state,'waiting');
  await post('/payment/create',{orderId:order._id});
  assert.equal((await jobs.findOne({})).state,'pending');
  await jobs.updateMany({},{$set:{due:new Date(0)}});
  assert.equal((await post('/checkout-activity',{token})).expired,false);
  await reminders.drain();
  assert.equal(mail.mock.callCount(),0);
  await post('/checkout-activity',{token,stop:true});
  assert.equal((await post('/checkout-activity',{token})).expired,true);
  assert.equal((await jobs.findOne({})).state,'cancelled');
  payload.customer = {...customer,phone:'9898989888',email:'next@example.invalid'};
  const next = await post('/',payload);
  await post('/payment/create',{orderId:next.order._id});
  await jobs.updateMany({state:'pending'},{$set:{due:new Date(0)}});
  await reminders.drain();
  assert.equal(unpaid.mock.callCount(),1);
  assert.equal(mail.mock.callCount(),1);
  assert.deepEqual(mail.mock.calls[0].arguments[0],{
    email:payload.customer.email,kind:'razorpay',name:customer.name,orderNumber:next.order.orderNumber,products:[
      {name:'Test tee',qty:1,url:'https://snera.in/product/test-tee',image:'https://cdn.snera.in/images/shirt.webp'},
    ],
  });
});
