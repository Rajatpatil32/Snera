'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { createHmac } = require('node:crypto');
const payment = require('../backend/services/payment');
const key = 'fixture-only-secret';
const orderId = '0123456789abcdef01234567';
const fixture = () => ({ _id:orderId, orderNumber:'SNR-FIXTURE', total:299.95,
  status:'pending', payment:{ method:'razorpay', status:'pending', razorpayOrderId:'order_fixture' } });
const provider = () => ({ id:'pay_fixture', order_id:'order_fixture', amount:29995, currency:'INR',
  amount_refunded:0, refund_status:null, status:'captured', captured:true });
function setup(t) {
  const before = { id:process.env.RAZORPAY_KEY_ID, secret:process.env.RAZORPAY_KEY_SECRET };
  process.env.RAZORPAY_KEY_ID='rzp_live_fixture';
  process.env.RAZORPAY_KEY_SECRET=key;
  t.after(() => {
    for (const [n,v] of [['RAZORPAY_KEY_ID',before.id],['RAZORPAY_KEY_SECRET',before.secret]]) {
      if(v === undefined) delete process.env[n]; else process.env[n]=v;
    }
  });
  const state={ remote:provider(), order:fixture(), reads:0, updates:0, emails:0, alerts:0 };
  t.mock.method(global,'fetch',async (url,opts)=>{
    assert.equal(url,'https://api.razorpay.com/v1/payments/pay_fixture');
    assert.equal(opts.method,'GET'); assert.equal(opts.redirect,'error'); assert.ok(opts.signal);
    state.reads++;
    if(state.down) throw Error('simulated timeout');
    return {ok:true,json:async()=>state.remote};
  });
  const proof={ razorpayOrderId:'order_fixture', razorpayPaymentId:'pay_fixture', orderId,
    razorpaySignature:createHmac('sha256',key).update('order_fixture|pay_fixture').digest('hex') };
  const handlers={};
  const router={post:(path,...fn)=>{handlers[path]=fn.at(-1);},get(){},patch(){},delete(){}};
  const models={schema:{path:()=>({enumValues:[]})},findById:async()=>state.order,
    findOne:({orderNumber})=>({select:()=>({lean:async()=>orderNumber===state.order.orderNumber?state.order:null})}),
    findOneAndUpdate:async(query, data)=>{
    assert.equal(query['payment.razorpayOrderId'],'order_fixture');
    assert.equal(query.total,299.95);
    state.updates++;
    state.query=query;
    if(state.race) {state.order=state.race;return null;}
    state.order={...state.order,status:data.status??state.order.status,payment:{...state.order.payment,status:data['payment.status'],
      razorpayPaymentId:data['payment.razorpayPaymentId']}};
    return state.order;
  }};
  const deps={
    'express':{Router:()=>router}, '../models/Order':models,
    'mongoose':{Schema:class { index(){} }, models:{}, model:()=>({})},
    '../services/payment':payment,
    '../services/paymentActivity':require('../backend/services/paymentActivity'),
    '../services/courierTracking':require('../backend/services/courierTracking'),
    '../services/checkoutReminders':{cancel:async()=>{},warn:()=>{}},
    '../services/adminAlerts':{notify:()=>state.alerts++},
    '../services/email':{sendOrderConfirmation:async()=>state.emails++},
    '../middleware/requestLimit':()=>()=>{},
  };
  const context={require:n=>deps[n]??{},module:{exports:{}},console,process};
  vm.runInNewContext(fs.readFileSync(require.resolve('../backend/routes/orders.js'),'utf8'),context);
  const request=async(path,body)=>{
    const res={code:200,headers:{},set(k,v){this.headers[k]=v;return this;},
      status(n){this.code=n;return this;},json(data){this.data=data;return this;}};
    await handlers[path]({body},res);
    return res;
  };
  state.verify=(overrides={})=>request('/payment/verify',{...proof,...overrides});
  state.create=()=>request('/payment/create',{orderId});
  state.track=contact=>request('/track',{orderNumber:state.order.orderNumber,contact});
  return state;
}
test('captured payment must match exact order, amount, currency and live mode; no duplicate fulfillment',async t=>{
  const s=setup(t);
  for(const change of [{amount:1},{currency:'USD'},{order_id:'order_other'},{id:'pay_else'},
    {amount_refunded:1},{refund_status:'partial'},{mode:'test'},{test:true},{livemode:false},{captured:false}]) {
    s.remote={...provider(),...change};
    assert.equal((await s.verify()).code,400);
  }
  assert.equal(s.updates,0);assert.equal(s.emails,0);
  s.remote=provider();
  assert.equal((await s.verify()).code,200);assert.equal(s.updates,1);assert.equal(s.emails,1);assert.equal(s.alerts,1);
  assert.equal((await s.verify()).code,200);assert.equal(s.updates,1);assert.equal(s.emails,1);
});
test('pending authorization, unavailable gateway, bad signature and wrong order never fulfil',async t=>{
  const s=setup(t);
  s.remote={...provider(),status:'authorized',captured:false};
  let result=await s.verify();assert.equal(result.code,409);assert.equal(result.data.code,'PAYMENT_CAPTURE_PENDING');
  s.down=true;result=await s.verify();assert.equal(result.code,503);assert.equal(result.data.code,'PAYMENT_CHECK_UNAVAILABLE');
  const reads=s.reads;
  assert.equal((await s.verify({razorpaySignature:'0'.repeat(64)})).code,400);
  assert.equal((await s.verify({razorpayOrderId:'order_else'})).code,400);
  assert.equal(s.reads,reads);assert.equal(s.updates,0);assert.equal(s.emails,0);
  s.down=false;s.remote=provider();assert.equal((await s.verify()).code,200);assert.equal(s.updates,1);
});

test('a late checkout callback preserves fulfilment progress and never sends a second confirmation',async t=>{
  const s=setup(t);
  s.order.status='shipped';
  const result=await s.verify();
  assert.equal(result.code,200);
  assert.equal(result.data.order.status,'shipped');
  assert.equal(result.data.order.payment.status,'paid');
  assert.equal(s.query.status,'shipped');
  assert.deepEqual(Array.from(s.query['payment.razorpayPaymentId'].$in),[null,'','pay_fixture']);
  assert.equal(s.emails,0);
  assert.equal(s.updates,1);
});

test('a conflicting payment reference, cancellation or refund cannot be overwritten',async t=>{
  const s=setup(t);
  s.order.status='cancelled';
  assert.equal((await s.verify()).code,409);
  s.order=fixture();
  s.order.payment.status='refunded';
  assert.equal((await s.verify()).code,409);
  s.order=fixture();
  s.order.payment.razorpayPaymentId='pay_other';
  assert.equal((await s.verify()).code,409);
  assert.equal(s.reads,0);
  assert.equal(s.updates,0);
});

test('a webhook that wins the checkout race must match the same payment, order and amount',async t=>{
  const s=setup(t);
  const paid={...fixture(),status:'confirmed',payment:{...fixture().payment,status:'paid',razorpayPaymentId:'pay_fixture'}};
  for(const changed of [{total:75},{status:'cancelled'},{payment:{...paid.payment,razorpayOrderId:'order_other'}}]){
    s.order=fixture();
    s.race={...paid,...changed};
    assert.equal((await s.verify()).code,409);
  }
  s.order=fixture();
  s.race=paid;
  assert.equal((await s.verify()).code,200);
  assert.equal(s.emails,0);
  assert.equal(s.alerts,0);
  const result=await s.create();
  assert.equal(result.code,409);
  assert.equal(result.data.code,'PAYMENT_ALREADY_PAID');
});

test('track only shows an online payment state after matching checkout contact, with no provider identifiers',async t=>{
  const s=setup(t);
  s.order.customer={name:'Test',email:'test@example.invalid',phone:'9876543210'};
  s.order.items=[];
  s.order.payment.status='paid';
  s.order.payment.razorpayPaymentId='pay_fixture';
  const denied=await s.track('wrong@example.invalid');
  assert.equal(denied.code,404);
  assert.equal(denied.data.onlinePaymentStatus,undefined);
  assert.equal(denied.data.courierTrackingUrl,undefined);
  const result=await s.track('test@example.invalid');
  assert.equal(result.code,200);
  assert.equal(result.headers['Cache-Control'],'no-store');
  assert.equal(result.data.onlinePaymentStatus,'paid');
  assert.equal(result.data.courierTrackingUrl,null);
  assert.doesNotMatch(JSON.stringify(result.data),/pay_fixture|order_fixture|9876543210|test@example/);
  s.order.payment.method='cod';
  assert.equal((await s.track('+91 98765 43210')).data.onlinePaymentStatus,undefined);
});

test('track returns the courier link only to a matching contact and ignores an unrelated URL',async t=>{
  const s=setup(t);
  Object.assign(s.order,{
    customer:{name:'Test',email:'test@example.invalid',phone:'9876543210'},
    status:'shipped',items:[],courier:'Delhivery',trackingId:'TEST-123',
    trackingUrl:'https://example.invalid/tracking'
  });
  s.order.payment.status='paid';
  const denied=await s.track('wrong@example.invalid');
  assert.equal(denied.code,404);
  assert.equal(denied.data.courierTrackingUrl,undefined);
  const result=await s.track('test@example.invalid');
  assert.equal(result.code,200);
  assert.equal(result.data.courierTrackingUrl,'https://www.delhivery.com/track/package/TEST-123');
  assert.doesNotMatch(JSON.stringify(result.data),/example\.invalid|9876543210|order_fixture/);
  assert.equal(s.emails,0);
  assert.equal(s.alerts,0);
});
