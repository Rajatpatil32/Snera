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
  const models={schema:{path:()=>({enumValues:[]})},findById:async()=>state.order,findOneAndUpdate:async(query, data)=>{
    assert.equal(query['payment.razorpayOrderId'],'order_fixture');
    assert.equal(query.total,299.95);
    state.updates++;
    state.order={...state.order,status:data.status,payment:{...state.order.payment,status:data['payment.status'],
      razorpayPaymentId:data['payment.razorpayPaymentId']}};
    return state.order;
  }};
  const deps={
    'express':{Router:()=>router}, '../models/Order':models,
    'mongoose':{Schema:class { index(){} }, models:{}, model:()=>({})},
    '../services/payment':payment,
    '../services/checkoutReminders':{cancel:async()=>{},warn:()=>{}},
    '../services/adminAlerts':{notify:()=>state.alerts++},
    '../services/email':{sendOrderConfirmation:async()=>state.emails++},
    '../middleware/requestLimit':()=>()=>{},
  };
  const context={require:n=>deps[n]??{},module:{exports:{}},console,process};
  vm.runInNewContext(fs.readFileSync(require.resolve('../backend/routes/orders.js'),'utf8'),context);
  state.verify=async(overrides={})=>{
    const res={code:200,status(n){this.code=n;return this;},json(data){this.data=data;return this;}};
    await handlers['/payment/verify']({body:{...proof,...overrides}},res);
    return res;
  };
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
