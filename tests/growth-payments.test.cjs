'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');
const { once } = require('node:events');
const deps = require('node:module').createRequire(require('node:path').resolve(__dirname, '../backend/package.json'));
const express = deps('express');
const Order = deps('./models/Order');
const Receipt = deps('./models/GrowthReceipt');
const { paymentReadiness, webhook, reconcile, verifyOffline, isUnpaidForReminder, inspectRecentPayments } = deps('./services/growth/payments');
const { ObjectId } = deps('mongoose').Types;
const orderId = new ObjectId();
const order = {
  _id: orderId, orderNumber:'SNR01053', createdAt: new Date('2025-10-01T00:00:00Z'), total: 199.95,
  status: 'pending', payment: { method: 'razorpay', status: 'pending', razorpayOrderId: 'order_123' },
};
const payment = {
  id: 'pay_123', order_id: 'order_123', amount: 19995, currency: 'INR', amount_refunded: 0,
  status: 'captured', captured: true, created_at: 1761000000,
};
const config = {
  RAZORPAY_KEY_ID: 'rzp_live_fixture', RAZORPAY_KEY_SECRET: 'fixture-key',
  RAZORPAY_ACCOUNT_ID: 'acc_fixture', RAZORPAY_WEBHOOK_SECRET: 'fixture-secret',
};

function setup(t) {
  const initial = { ...process.env };
  Object.assign(process.env, config);
  t.after(() => {
    for (const name in config) {
      if (initial[name] === undefined) delete process.env[name];
      else process.env[name] = initial[name];
    }
  });
  const state = { payment: { ...payment }, order: structuredClone(order), calls: [] };
  state.order._id = orderId;
  t.mock.method(global, 'fetch', async (url, options) => {
    state.calls.push(url);
    assert.equal(options.redirect, 'error');
    assert.equal(options.method, 'GET');
    assert.ok(options.signal);
    assert.ok(options.headers.Authorization.startsWith('Basic '));
    if (state.failure) throw Error('Private API response');
    if (state.responseStatus) return state.responseBody === undefined
      ? {ok:false,status:state.responseStatus,body:{cancel:async()=>{}}}
      : new Response(typeof state.responseBody === 'string' ? state.responseBody : JSON.stringify(state.responseBody),
        {status:state.responseStatus,headers:{'content-type':'application/json'}});
    return { ok: true, json: async () => url.endsWith('/orders/order_123') ? state.providerOrder : state.payment };
  });
  t.mock.method(Order.collection, 'findOne', async (_, opts) => {
    assert.equal(opts.projection.customer, undefined);
    return state.order;
  });
  t.mock.method(Order.collection, 'updateOne', async (filter, update) => {
    state.orderUpdates = (state.orderUpdates || 0) + 1;
    if (state.orderUpdateFailure) throw Error('DB update interrupted');
    state.beforeOrderUpdate?.();
    assert.equal(String(filter._id), String(state.order._id));
    assert.equal(filter.total, state.order.total);
    if (state.order.status !== filter.status || state.order.payment.method !== filter['payment.method'] ||
        !filter['payment.status'].$in.includes(state.order.payment.status) ||
        state.order.payment.razorpayOrderId !== filter['payment.razorpayOrderId'] ||
        !filter['payment.razorpayPaymentId'].$in.includes(state.order.payment.razorpayPaymentId ?? null)) {
      return { matchedCount: 0, modifiedCount: 0 };
    }
    if (Object.hasOwn(update.$set,'status')) state.order.status = update.$set.status;
    state.order.payment.status = update.$set['payment.status'];
    state.order.payment.razorpayPaymentId = update.$set['payment.razorpayPaymentId'];
    return { matchedCount: 1, modifiedCount: 1 };
  });
  t.mock.method(Receipt, 'createIndexes', async () => {});
  t.mock.method(Receipt.collection, 'findOne', async filter =>
    state.receipt?.lastEventHash === filter.lastEventHash ? { _id: orderId } : null);
  // Keep Mongoose query casting and update/validation logic. Simulate unique
  // collisions and Mongo's atomic min/max operators at the driver boundary.
  t.mock.method(Receipt.collection, 'findOneAndUpdate', async (filter, changes, opts) => {
    const row = state.receipt;
    if (row && Object.keys(filter).some(key => String(row[key]) !== String(filter[key]))) {
      if (!opts.upsert) return null;
      throw Object.assign(Error('duplicate'), { code: 11000 });
    }
    const saved = {
      ...(row || changes.$setOnInsert), ...changes.$set,
      refundedPaise: Math.max(row?.refundedPaise || 0, changes.$max.refundedPaise),
      netPaise: Math.min(row?.netPaise ?? Infinity, changes.$min.netPaise),
    };
    await new Receipt(saved).validate();
    state.receipt = saved;
    return saved;
  });
  return state;
}

async function listen(t) {
  const app = express();
  app.post('/hook', express.raw({ type: 'application/json', limit: '128kb' }), webhook);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const send = global.fetch;
  return async (data, signature) => {
    const body = JSON.stringify(data);
    const response = await send('http://127.0.0.1:' + server.address().port + '/hook', {
      method: 'POST', body,
      headers: { 'content-type': 'application/json', 'x-razorpay-signature': signature ||
        createHmac('sha256', config.RAZORPAY_WEBHOOK_SECRET).update(body).digest('hex') },
    });
    return response.status;
  };
}

function event(name = 'payment.captured', snapshot = payment) {
  return { account_id: config.RAZORPAY_ACCOUNT_ID, event: name, payload: {
    payment: { entity: snapshot }, refund: { entity: { payment_id: snapshot.id } },
  } };
}

test('live keys and account-bound raw body signatures are required before a provider lookup', async t => {
  const post = await listen(t);
  const state = setup(t);
  assert.deepEqual(paymentReadiness(), { reconciliation: true, webhook: true });
  assert.equal(await post(event(), '0'.repeat(64)), 401);
  assert.equal(await post({ ...event(), account_id: 'acc_other' }), 403);
  assert.equal(await post({ ...event(), mode: 'test' }), 403);
  assert.equal(await post(event('payment.authorized')), 204);
  assert.equal(await post(event('payment.captured', { ...payment, mode: 'test' })), 400);
  process.env.RAZORPAY_KEY_ID = 'rzp_test_fixture';
  assert.equal(await post(event()), 503);
  assert.equal((await reconcile()).configured, false);
  assert.equal(state.calls.length, 0);
  assert.equal(state.receipt, undefined);
});

test('idempotent payment and refund signals recheck the live payment and never revive refunded revenue', async t => {
  const post = await listen(t);
  const state = setup(t);
  assert.equal(await post(event()), 204);
  assert.equal(await post(event()), 204);
  assert.deepEqual(state.calls, Array(2).fill('https://api.razorpay.com/v1/payments/pay_123'));
  assert.equal(state.orderUpdates, 1);
  assert.equal(state.order.status, 'confirmed');
  assert.equal(state.order.payment.status, 'paid');
  assert.equal(state.order.payment.razorpayPaymentId, payment.id);
  assert.equal(state.receipt.netPaise, 19995);
  assert.equal(state.receipt.paidAt.getTime(), payment.created_at * 1000);
  assert.equal(state.receipt.source, 'webhook');
  assert.equal(state.receipt.customer, undefined);
  state.payment.amount_refunded = 250;
  const partial = event('refund.processed', state.payment);
  assert.equal(await post(partial), 204);
  assert.equal(state.receipt.netPaise, 19745);
  state.payment.amount_refunded = 19995;
  state.payment.status = 'refunded';
  assert.equal(await post(event('refund.processed', state.payment)), 204);
  assert.equal(state.receipt.netPaise, 0);
  state.payment = { ...payment };
  assert.equal(await post(event('order.paid')), 204);
  assert.equal(state.receipt.netPaise, 0);
  assert.equal(state.receipt.refundedPaise, 19995);
  assert.equal(state.order.payment.status, 'paid');
  assert.equal(state.orderUpdates, 1);
});

test('provider mismatch, missing capture, failures and impossible refunds never create a receipt', async t => {
  const post = await listen(t);
  const state = setup(t);
  for (const diff of [{ id: 'pay_else' }, { mode: 'test' }, { order_id: 'order_else' },
    { amount: 19996 }, { currency: 'USD' }, { amount_refunded: -1 }, { amount_refunded: 19996 },
    { captured: false }, { status: 'authorized' }, { status: 'refunded' }]) {
    state.payment = { ...payment, ...diff };
    assert.equal(await post(event()), 503);
  }
  state.payment = { ...payment };
  state.order.payment.razorpayPaymentId = 'pay_different';
  assert.equal(await post(event()), 503);
  state.failure = true;
  assert.equal(await post(event()), 503);
  assert.equal(state.receipt, undefined);
});

test('scheduled reconciliation covers a missed browser callback, repeats and unavailable API', async t => {
  const state = setup(t);
  t.mock.method(Order.db, 'collection', () => ({ findOne: async () => null, updateOne: async () => {} }));
  t.mock.method(Order.collection, 'find', () => ({ toArray: async () => [state.order] }));
  state.payment = { items: [{ ...payment, captured: false }] };
  assert.equal((await reconcile()).pending, 1);
  state.payment = { items: [payment] };
  assert.equal((await reconcile()).verified, 1);
  assert.equal(state.receipt.netPaise, 19995);
  assert.equal(state.receipt.source, 'reconciliation');
  assert.equal(state.order.status, 'confirmed');
  assert.equal(state.order.payment.status, 'paid');
  assert.equal(state.orderUpdates, 1);
  assert.equal(state.calls[0], 'https://api.razorpay.com/v1/orders/order_123/payments');
  state.order.payment.razorpayPaymentId = payment.id;
  state.payment = { ...payment, amount_refunded: 4995 };
  assert.equal((await reconcile()).verified, 1);
  assert.equal(state.receipt.netPaise, 15000);
  state.failure = true;
  const failed = await reconcile();
  assert.equal(failed.errors, 1);
  assert.deepEqual(failed.errorReasons,{verification_unavailable:1});
  assert.equal(state.receipt.netPaise, 15000);
  state.failure=false;
  state.responseStatus=404;
  assert.deepEqual((await reconcile()).errorReasons,{provider_reference_not_found:1});
  state.responseStatus=401;
  assert.deepEqual((await reconcile()).errorReasons,{provider_access_denied:1});
  assert.equal(state.receipt.netPaise, 15000);
});

function reminderFixture(t) {
  const state = setup(t);
  state.order.orderNumber = 'SNR01234';
  state.providerOrder = {
    id: 'order_123', receipt: state.order.orderNumber, currency: 'INR', status: 'created',
    amount: 19995, amount_paid: 0, amount_due: 19995, attempts: 0,
  };
  state.payment = { count: 0, items: [] };
  return state;
}

test('reminders require live unpaid order and matching complete failed attempts, independent of webhooks', async t => {
  const state = reminderFixture(t);
  delete process.env.RAZORPAY_WEBHOOK_SECRET;
  delete process.env.RAZORPAY_ACCOUNT_ID;
  const original = JSON.stringify(state.order);
  assert.equal(await isUnpaidForReminder(state.order), true);
  assert.deepEqual(state.calls, [
    'https://api.razorpay.com/v1/orders/order_123',
    'https://api.razorpay.com/v1/orders/order_123/payments',
  ]);
  assert.equal(JSON.stringify(state.order), original);
  state.order.payment.status = 'failed';
  Object.assign(state.providerOrder, { attempts: 1, status: 'attempted' });
  const failed = { ...payment, captured: false, status: 'failed' };
  state.payment = { count: 1, items: [failed] };
  assert.equal(await isUnpaidForReminder(state.order), true);
  for (const change of [
    { status: 'authorized' }, { status: 'created' }, { status: 'captured', captured: true },
    { status: 'refunded' }, { captured: true }, { amount_refunded: 1 }, { refund_status: 'partial' },
    { order_id: 'order_other' }, { amount: 1 }, { currency: 'USD' }, { id: '' }, { mode: 'test' },
  ]) {
    state.payment.items = [{ ...failed, ...change }];
    assert.equal(await isUnpaidForReminder(state.order), false, JSON.stringify(change));
  }
  state.payment = { count: 0, items: [] };
  assert.equal(await isUnpaidForReminder(state.order), false);
  state.payment = { count: 1, items: [failed, payment] };
  assert.equal(await isUnpaidForReminder(state.order), false);
  state.providerOrder.attempts = 2;
  state.payment = { count: 2, items: [failed, failed] };
  assert.equal(await isUnpaidForReminder(state.order), false);
  assert.equal(state.receipt, undefined);
});

test('reminders fail closed on mismatched provider orders, API errors, and ineligible checkouts', async t => {
  const state = reminderFixture(t);
  const remote = state.providerOrder;
  for (const change of [
    { amount_paid: 1 }, { amount_due: 1 }, { amount: 1 }, { status: 'paid' },
    { currency: 'USD' }, { livemode: false }, { id: 'order_other' }, { receipt: 'other' },
  ]) {
    state.providerOrder = { ...remote, ...change };
    assert.equal(await isUnpaidForReminder(state.order), false, JSON.stringify(change));
  }
  state.providerOrder = remote;
  state.failure = true;
  assert.equal(await isUnpaidForReminder(state.order), false);
  state.calls.length = 0;
  for (const status of ['confirmed', 'cancelled', 'shipped', 'delivered']) {
    assert.equal(await isUnpaidForReminder({ ...state.order, status }), false);
  }
  for (const change of [
    { method: 'cod' }, { method: 'whatsapp' }, { status: 'paid' }, { status: 'refunded' },
    { razorpayPaymentId: 'pay_123' }, { razorpayOrderId: '' }, { razorpayOrderId: 'order_bad/other' },
  ]) {
    assert.equal(await isUnpaidForReminder({ ...state.order, payment: { ...state.order.payment, ...change } }), false);
  }
  process.env.RAZORPAY_KEY_ID = 'rzp_test_fixture';
  assert.equal(await isUnpaidForReminder(state.order), false);
  assert.equal(state.calls.length, 0);
});

test('offline receipts need a matching order, exact amount, payment time and admin, with no duplicate credit', async t => {
  const state = setup(t);
  const input = { orderId: String(orderId), amountPaise: 19995, reference: 'UTR-TEST', paidAt: '2025-11-14T01:00:00Z' };
  const submit = diff => verifyOffline({ ...input, ...diff }, 'admin');
  await assert.rejects(submit(), { status: 409 });
  state.order.payment = { method: 'whatsapp', status: 'pending' };
  await assert.rejects(verifyOffline(input), { status: 403 });
  await assert.rejects(submit({ method: 'cod' }), { status: 409 });
  await assert.rejects(submit({ amountPaise: 10 }), { status: 400 });
  await assert.rejects(submit({ paidAt: '2023-01-01T01:00:00Z' }), { status: 400 });
  await assert.rejects(submit({ reference: '' }), { status: 400 });
  assert.equal((await submit()).netPaise, 19995);
  assert.equal((await submit()).verified, true);
  assert.equal(state.receipt.verifiedBy, 'admin');
  await assert.rejects(submit({ reference: 'OTHER' }), { status: 409 });
  state.order.status = 'cancelled';
  await assert.rejects(submit(), { status: 409 });
  assert.equal(state.calls.length, 0);
});



test('operator payment incident check classifies existing references without updating any order or receipt', async t => {
  const state = setup(t);
  t.mock.method(Order.collection,'find', () => ({toArray: async () => [state.order]}));
  t.mock.method(Order.collection,'findOneAndUpdate', () => { throw Error('Unexpected order update'); });
  t.mock.method(Order.db,'collection', () => { throw Error('Unexpected checkpoint access'); });
  const cases = [
    [[], 'no_payment_attempt'],
    [[{...payment, captured:false, status:'failed'}], 'failed_attempts_only'],
    [[{...payment, captured:false, status:'authorized'}], 'authorized_not_captured'],
    [[{...payment, captured:false, status:'created'}], 'uncompleted_attempts'],
    [[payment], 'matched_capture_order_not_paid'],
    [[{...payment, amount_refunded:19995, status:'refunded'}], 'matched_fully_refunded'],
    [[{...payment, amount_refunded:10}], 'matched_partially_refunded'],
    [[{...payment, mode:'test'}], 'payment_or_receipt_mismatch'],
    [[{...payment, amount:100}], 'payment_or_receipt_mismatch'],
    [[{...payment, status:'captured', captured:false}], 'payment_or_receipt_mismatch'],
    [[payment, {...payment,id:'pay_other'}], 'payment_or_receipt_mismatch'],
  ];
  for (const [items,outcome] of cases) {
    state.payment = {count:items.length, items};
    const result=await inspectRecentPayments();
    assert.deepEqual(result.outcomes,{[outcome]:1});
    assert.equal(result.checked,1);
    assert.equal(result.webhook,true);
    assert.ok(!JSON.stringify(result).includes('order_123'));
    assert.ok(!JSON.stringify(result).includes('pay_123'));
  }
  state.order.payment.status='paid';
  state.order.payment.razorpayPaymentId=payment.id;
  state.payment={...payment};
  assert.deepEqual((await inspectRecentPayments()).outcomes,{matched_capture_order_paid:1});
  for (const [status,reason] of [[400,'provider_reference_rejected'],[404,'provider_reference_not_found'],
    [401,'provider_access_denied'],[429,'provider_rate_limited'],[503,'provider_unavailable']]) {
    state.responseStatus=status;
    assert.deepEqual((await inspectRecentPayments()).outcomes,{[reason]:1});
  }
  assert.equal(state.receipt,undefined);
  process.env.RAZORPAY_KEY_ID='rzp_test_fixture';
  const count=state.calls.length;
  const disabled=await inspectRecentPayments();
  assert.equal(disabled.reconciliation,false);
  assert.equal(disabled.checked,0);
  assert.equal(state.calls.length,count);
});


test('replayed webhook repairs a receipt saved before an interrupted order update', async t => {
  const post = await listen(t);
  const state = setup(t);
  state.orderUpdateFailure = true;
  assert.equal(await post(event()), 503);
  assert.equal(state.receipt.netPaise, 19995);
  assert.equal(state.order.payment.status, 'pending');
  state.orderUpdateFailure = false;
  assert.equal(await post(event()), 204);
  assert.equal(state.order.payment.status, 'paid');
  assert.equal(state.order.status, 'confirmed');
  assert.equal(state.orderUpdates, 2);
  assert.equal(await post(event()), 204);
  assert.equal(state.orderUpdates, 2);
});

test('recovery does not confirm cancelled or refunded orders', async t => {
  const post = await listen(t);
  const state = setup(t);
  for (const status of ['cancelled']) {
    state.order.status = status;
    assert.equal(await post(event()), 204);
    assert.equal(state.order.status, status);
    assert.equal(state.order.payment.status, 'pending');
  }
  state.order.status = 'pending';
  state.payment = { ...payment, amount_refunded: 1 };
  assert.equal(await post(event('refund.processed', state.payment)), 204);
  assert.equal(state.receipt.refundedPaise, 1);
  assert.equal(state.order.payment.status, 'pending');
  state.payment = { ...payment };
  assert.equal(await post(event()), 204);
  assert.equal(state.order.payment.status, 'pending');
  assert.equal(state.orderUpdates, undefined);
});


test('operator failure details expose safe tokens and order dates without payment identifiers or customer data', async t => {
  const state = setup(t);
  t.mock.method(Order.collection, 'find', (_, options) => {
    assert.equal(options.projection.customer, undefined);
    assert.equal(options.projection.orderNumber, 1);
    return {toArray: async () => [state.order]};
  });
  t.mock.method(Order.collection,'findOneAndUpdate', () => { throw Error('Unexpected order update'); });
  t.mock.method(Order.db,'collection', () => { throw Error('Unexpected checkpoint access'); });
  const failed = {...payment, captured:false,status:'failed',method:'upi',
    error_code:'BAD_REQUEST_ERROR', error_reason:'payment_timed_out',
    error_source:'customer',error_step:'payment_authentication',
    error_description:'private-buyer@example.com +919999999999 sensitive description',
    email:'private-buyer@example.com', contact:'+919999999999', vpa:'private@bank',
    notes:{secret:'fixture-secret'}, card_id:'card_private', wallet:'private-wallet'};
  state.payment = {count:5, items:Array.from({length:5},(_,i)=>({...failed,id:'pay_'+i,created_at:1761000000+i}))};
  let result = await inspectRecentPayments();
  assert.deepEqual(result.outcomes,{failed_attempts_only:1});
  assert.equal(result.orderOutcomes[0].orderNumber,'SNR01053');
  assert.equal(result.orderOutcomes[0].outcome,'failed_attempts_only');
  assert.equal(result.failedAttemptsPerOrder,3);
  assert.equal(result.failedAttempts.length,3);
  assert.equal(result.referenceErrors.length,0);
  assert.deepEqual(result.failedAttempts.map(a=>a.createdAt),[4,3,2].map(i=>new Date((1761000000+i)*1000).toISOString()));
  const row=result.failedAttempts[0];
  assert.equal(row.orderNumber,'SNR01053');
  assert.equal(row.orderCreatedAt,'2025-10-01T00:00:00.000Z');
  assert.ok(row.orderAgeDays>=0);
  assert.equal(row.code,'BAD_REQUEST_ERROR');
  assert.equal(row.reason,'payment_timed_out');
  assert.equal(row.source,'customer');
  assert.equal(row.step,'payment_authentication');
  assert.equal(row.method,'upi');
  assert.doesNotMatch(JSON.stringify(result),/private|999999|fixture-secret|pay_|order_123|sensitive/);
  assert.equal(state.calls.length,1);
  assert.equal(state.receipt,undefined);assert.equal(state.orderUpdates,undefined);

  state.order.orderNumber='private-buyer@example.com';
  state.order.createdAt='invalid';
  state.payment = {count:1,items:[{...failed,error_code:'private-buyer@example.com',error_reason:'private',
    error_source:'private',error_step:'private',method:'private',created_at:'not-a-time'}]};
  result=await inspectRecentPayments();
  assert.deepEqual(result.failedAttempts[0],{orderNumber:null,orderCreatedAt:null,orderAgeDays:null,
    code:'other',reason:'other',source:'other',step:'other',method:'other',createdAt:null});
  assert.doesNotMatch(JSON.stringify(result),/private|999999|fixture-secret|pay_|order_123|sensitive/);
});

test('rejected reference details read a bounded provider error and never return raw descriptions or metadata', async t => {
  const state=setup(t);
  t.mock.method(Order.collection,'find',()=>({toArray:async()=>[state.order]}));
  t.mock.method(Order.collection,'findOneAndUpdate',()=>{throw Error('Unexpected order update');});
  t.mock.method(Order.db,'collection',()=>{throw Error('Unexpected checkpoint access');});
  state.responseStatus=400;
  state.responseBody={error:{code:'BAD_REQUEST_ERROR',reason:'input_validation_failed',source:'business',
    step:'payment_initiation',description:'private-buyer@example.com',metadata:{order_id:'order_123',key:'fixture-secret'}}};
  let result=await inspectRecentPayments();
  assert.deepEqual(result.outcomes,{provider_reference_rejected:1});
  assert.equal(result.failedAttempts.length,0);
  assert.equal(result.referenceErrors.length,1);
  assert.deepEqual(result.referenceErrors[0],{
    orderNumber:'SNR01053',orderCreatedAt:'2025-10-01T00:00:00.000Z',
    orderAgeDays:Math.floor((Date.now()-Date.parse('2025-10-01T00:00:00Z'))/86400000),
    outcome:'provider_reference_rejected',code:'BAD_REQUEST_ERROR',reason:'input_validation_failed',
    source:'business',step:'payment_initiation',
  });
  assert.doesNotMatch(JSON.stringify(result),/private|fixture-secret|pay_|order_123/);
  assert.equal(state.calls.length,1);assert.equal(state.receipt,undefined);assert.equal(state.orderUpdates,undefined);
  state.responseBody={error:{code:'BAD_REQUEST_ERROR',description:'x'.repeat(9000)}};
  result=await inspectRecentPayments();
  assert.equal(result.referenceErrors[0].code,'unknown');
  state.responseBody='{broken';
  result=await inspectRecentPayments();
  assert.equal(result.referenceErrors[0].code,'unknown');
});


test('exact unrefunded capture confirms payment without resetting advanced fulfilment, once only', async t => {
  const post=await listen(t);
  const state=setup(t);
  let writes=0;
  for (const status of ['confirmed','processing','shipped','delivered']) {
    for (const paymentStatus of ['pending','failed']) {
      state.order.status=status;
      state.order.payment.status=paymentStatus;
      state.order.payment.razorpayPaymentId=undefined;
      state.receipt=undefined;
      assert.equal(await post(event()),204);
      assert.equal(state.order.status,status);
      assert.equal(state.order.payment.status,'paid');
      assert.equal(state.order.payment.razorpayPaymentId,payment.id);
      assert.equal(state.orderUpdates,++writes);
      assert.equal(await post(event()),204);
      assert.equal(state.orderUpdates,writes);
      assert.equal(state.order.status,status);
    }
  }
});

test('concurrent fulfilment change cannot be overwritten and replay recovers only active unpaid orders', async t => {
  const post=await listen(t);
  const state=setup(t);
  for (const target of ['confirmed','processing','shipped','delivered','cancelled']) {
    state.order.status='pending';
    state.order.payment.status='pending';
    state.order.payment.razorpayPaymentId=undefined;
    state.receipt=undefined;
    state.beforeOrderUpdate=()=>{state.order.status=target;state.beforeOrderUpdate=undefined;};
    assert.equal(await post(event()),204);
    assert.equal(state.order.status,target);
    assert.equal(state.order.payment.status,'pending');
    assert.equal(await post(event()),204);
    assert.equal(state.order.status,target);
    assert.equal(state.order.payment.status,target==='cancelled'?'pending':'paid');
  }
  state.order.status='shipped';
  state.order.payment.status='pending';
  state.order.payment.razorpayPaymentId=undefined;
  state.receipt=undefined;
  state.beforeOrderUpdate=()=>{state.order.payment.status='refunded';state.beforeOrderUpdate=undefined;};
  assert.equal(await post(event()),204);
  assert.equal(state.order.status,'shipped');
  assert.equal(state.order.payment.status,'refunded');
  assert.equal(await post(event()),204);
  assert.equal(state.order.status,'shipped');
  assert.equal(state.order.payment.status,'refunded');
});


test('advanced fulfilment still rejects mismatched or refunded captures', async t => {
  const post=await listen(t);
  const state=setup(t);
  state.order.status='shipped';
  for (const patch of [{amount:1},{currency:'USD'},{order_id:'order_other'},
    {id:'pay_other'},{captured:false},{mode:'test'}]) {
    state.payment={...payment,...patch};
    assert.equal(await post(event()),503);
    assert.equal(state.order.payment.status,'pending');
    assert.equal(state.order.status,'shipped');
  }
  assert.equal(state.receipt,undefined);
  state.payment={...payment,amount_refunded:1};
  assert.equal(await post(event('refund.processed',state.payment)),204);
  assert.equal(state.receipt.refundedPaise,1);
  assert.equal(state.order.payment.status,'pending');
  state.payment={...payment};
  assert.equal(await post(event()),204);
  assert.equal(state.order.payment.status,'pending');
  assert.equal(state.order.status,'shipped');
  assert.equal(state.orderUpdates,undefined);
});
