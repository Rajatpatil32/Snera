'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {createHmac} = require('node:crypto');
const payment = require('../backend/services/payment');
const orderId = '1234567890abcdef12345678';
const orderNumber = 'SNR01001';
const providerId = 'order_fixture';
const amount = 19995;
const key = 'rzp_live_fixture';
const contact = 'buyer@example.invalid';
const proof = {orderNumber,contact};

function setup(t) {
  const credentials = {RAZORPAY_KEY_ID:key, RAZORPAY_KEY_SECRET:'fixture-secret'};
  for (const [name,value] of Object.entries(credentials)) {
    const old = process.env[name];
    process.env[name] = value;
    t.after(()=>{if (old === undefined) delete process.env[name]; else process.env[name]=old;});
  }
  const state = {
    reads:0, creates:0, updates:0, order:{
      _id:orderId, orderNumber, total:199.95, status:'pending', createdAt:new Date(), updatedAt:new Date(),
      customer:{name:'Fixture', email:contact, phone:'9876543210'},address:{line1:'Private'}, items:[],
      payment:{method:'razorpay', status:'pending', razorpayOrderId:providerId},
    },
    remote:{id:providerId, receipt:orderNumber, amount, currency:'INR', amount_paid:0, amount_due:amount,
      attempts:0, status:'created'}, list:{count:0,items:[]},
  };
  state.attempt = (status='failed', extra={})=>{
    state.remote.attempts = 1;
    state.remote.status = 'attempted';
    state.list = {count:1,items:[{status, captured:status==='captured', order_id:providerId, id:'pay_example',
      amount, currency:'INR', amount_refunded:0, refund_status:null, ...extra}]};
  };
  t.mock.method(global,'fetch',async(url, options)=>{
    assert.equal(options.method,'GET');
    assert.equal(options.redirect,'error');
    assert.ok(options.signal);
    const path = 'https://api.razorpay.com/v1/orders/'+providerId;
    assert.ok(url===path || url===path+'/payments');
    state.reads++;
    if (state.down) throw Error('fixture timeout');
    const data = url===path ? state.remote : state.list;
    return {ok:true,json:async()=>{state.duringRead?.();return data;}};
  });
  const handlers = {};
  const router={post:(path,...fns)=>{handlers[path]=fns;},get(){},patch(){},delete(){}};
  const Order = {
    schema:{path:()=>({enumValues:[]})},
    findOne:query=>({select:()=>({lean:async()=>query.orderNumber===orderNumber?structuredClone(state.order):null})}),
    findById:async id=>id===orderId?structuredClone(state.order):null,
    findOneAndUpdate:async(query,update)=>{
      state.updates++;
      assert.equal(query.status,'pending');
      assert.deepEqual(Array.from(query['payment.razorpayPaymentId'].$in),[null,'']);
      if (state.race) {state.order.payment.razorpayOrderId=providerId;return null;}
      state.order.payment.razorpayOrderId=update.$set['payment.razorpayOrderId'];
      return structuredClone(state.order);
    },
  };
  const deps={
    express:{Router:()=>router}, mongoose:{Schema:class{index(){}},models:{},model:()=>({})},
    '../models/Order':Order, '../models/GrowthReceipt':{exists:async()=>state.receipt},
    '../services/courierTracking':require('../backend/services/courierTracking'),
    '../services/paymentActivity':require('../backend/services/paymentActivity'),
    '../services/payment':{...payment,createRazorpayOrder:async(value,receipt)=>{
      state.creates++;
      if (state.createDown) throw Error('mock unavailable');
      assert.equal(value,199.95);assert.equal(receipt,orderNumber);
      return {id:'order_fresh', amount, currency:'INR', receipt};
    }},
    '../services/checkoutReminders':{arm:async()=>{}},
    '../middleware/requestLimit':require('../backend/middleware/requestLimit'),
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('../backend/routes/orders'),'utf8'),{
    module:{exports:{}}, require:name=>deps[name]??{}, console, process,
  });
  state.call = async(path,body)=>{
    const res={statusCode:200,headers:{},set(k,v){this.headers[k]=v;return this;},
      status(s){this.statusCode=s;return this;},json(v){this.data=JSON.parse(JSON.stringify(v));return this;}};
    let continuation;
    const run=i=>handlers[path][i]({body,ip:'127.0.0.1'},res,()=>{
      continuation=run(i+1) || continuation;
    });
    run(0);
    await continuation;
    assert.equal(res.headers['Cache-Control'],'no-store');
    return res;
  };
  state.track=()=>state.call('/track',proof);
  state.resume=()=>state.call('/payment/resume',proof);
  state.create=()=>state.call('/payment/create',{orderId,receipt:orderNumber});
  return state;
}

test('verified tracking and resume independently validate the unchanged order, including failed and zero attempts',async t=>{
  const s=setup(t);
  const track=await s.track();
  assert.equal(track.data.resumeAmount,amount);
  assert.doesNotMatch(JSON.stringify(track.data),/order_fixture|buyer@|987654|Private|1234567890abcdef/);
  s.attempt('failed');
  const resume=await s.call('/payment/resume',{orderNumber,contact:'+91 98765 43210',amount:1});
  const {diagnosticToken,...resumeData}=resume.data;
  assert.ok(require('../backend/services/paymentActivity').verify(diagnosticToken,'opened'));
  assert.deepEqual(resumeData,{id:providerId,orderId,amount,currency:'INR',key});
  assert.equal(s.reads,4);
  s.order.payment.status='failed';
  const {diagnosticToken:retryToken,...retryData}=(await s.create()).data;
  assert.ok(require('../backend/services/paymentActivity').verify(retryToken,'opened'));
  assert.deepEqual(retryData,{id:providerId,amount,currency:'INR',key});
  assert.equal(s.creates,0);assert.equal(s.updates,0);
});

test('failed identity checks and receipt-only requests never disclose or look up payment information',async t=>{
  const s=setup(t);
  for(const wrong of [null, [contact], 'wrong@example.invalid','1234569876543210','bad9876543210']) {
    assert.equal((await s.call('/payment/resume',{orderNumber,contact:wrong})).statusCode,404);
    assert.equal((await s.call('/track',{orderNumber,contact:wrong})).statusCode,404);
  }
  for(const body of [{receipt:orderNumber},{orderId:[orderId],receipt:orderNumber,contact},{orderId,receipt:'SNR01002'}]) {
    assert.ok((await s.call('/payment/create',body)).statusCode>=400);
  }
  assert.equal(s.reads,0);
  assert.equal(s.creates,0);
  assert.equal((await s.call('/payment/create',{receipt:orderNumber,contact})).data.id,providerId);
});

test('captured, in-flight and unavailable states cannot reopen by any route after a successful lookup',async t=>{
  const s=setup(t);
  assert.equal((await s.track()).data.resumeAmount,amount);
  for(const [status,code] of [['created','PAYMENT_CAPTURE_PENDING'],['authorized','PAYMENT_CAPTURE_PENDING'],
    ['captured','PAYMENT_ALREADY_PAID'],['unknown','PAYMENT_REVIEW_REQUIRED'],['timeout','PAYMENT_CHECK_UNAVAILABLE']]) {
    s.attempt(status);s.down=status==='timeout';
    assert.equal((await s.resume()).data.code,code);
    assert.equal((await s.create()).data.code,code);
    assert.equal((await s.call('/payment/create',{receipt:orderNumber,contact})).data.code,code);
    const track=await s.track();
    assert.equal(track.statusCode,200);assert.equal(track.data.resumeAmount,undefined);
  }
  assert.equal(s.creates,0);assert.equal(s.updates,0);
});

test('any provider amount, receipt, currency, identity, refund, mode or completeness conflict blocks a retry',async t=>{
  const s=setup(t);
  for(const change of [{id:'order_other'},{receipt:'OTHER'},{currency:'USD'},{amount:1},{amount_paid:1},
    {amount_due:0},{livemode:false},{test:true},{status:'paid'},{attempts:1}]) {
    const previous=s.remote;s.remote={...previous,...change};
    assert.equal((await s.resume()).data.code,'PAYMENT_REVIEW_REQUIRED');
    s.remote=previous;
  }
  for(const change of [{amount:1},{id:'bad'},{order_id:'order_other'},{captured:true},{currency:'USD'},
    {amount_refunded:1},{refund_status:'partial'},{mode:'test'}]) {
    s.attempt('failed',change);
    assert.equal((await s.create()).data.code,'PAYMENT_REVIEW_REQUIRED');
  }
  s.attempt();s.list.count=0;
  assert.equal((await s.resume()).data.code,'PAYMENT_REVIEW_REQUIRED');
  s.list.items.push({...s.list.items[0]});s.list.count=s.remote.attempts=2;
  assert.equal((await s.resume()).data.code,'PAYMENT_REVIEW_REQUIRED');
  assert.equal(s.creates,0);
});

test('expiry, local receipt, stale state, cancellation or a webhook during lookup blocks reuse',async t=>{
  const s=setup(t);
  const initial=structuredClone(s.order);
  for (const change of [{createdAt:new Date(Date.now()-7*86400000)},{createdAt:new Date(Date.now()+50000)},
    {status:'cancelled'},{status:'confirmed'},{payment:{...initial.payment,status:'refunded'}},
    {payment:{...initial.payment,razorpayPaymentId:'pay_other'}},{payment:{...initial.payment,method:'cod'}}]) {
    s.order={...initial,...change};
    assert.equal((await s.resume()).statusCode,409);
    assert.equal((await s.create()).statusCode,409);
  }
  assert.equal(s.reads,0);
  s.order=structuredClone(initial);s.receipt=true;
  assert.equal((await s.resume()).statusCode,409);
  s.receipt=false;
  s.duringRead=()=>{s.order.total=10;};
  assert.equal((await s.resume()).statusCode,409);
  s.order=structuredClone(initial);
  s.duringRead=()=>{s.order.payment.status='paid';};
  assert.equal((await s.create()).data.code,'PAYMENT_ALREADY_PAID');
  assert.equal(s.creates,0);
});

test('only the ordinary checkout creates a new provider reference and concurrent starts recheck the winner',async t=>{
  const s=setup(t);
  delete s.order.payment.razorpayOrderId;
  assert.equal((await s.resume()).statusCode,409);
  assert.equal((await s.call('/payment/create',{receipt:orderNumber,contact})).statusCode,409);
  assert.equal(s.creates,0);
  s.createDown=true;
  assert.equal((await s.create()).data.code,'PAYMENT_START_UNAVAILABLE');
  assert.equal(s.updates,0);
  s.createDown=false;
  const {diagnosticToken:createdToken,...createdData}=(await s.create()).data;
  assert.equal(require('../backend/services/paymentActivity').verify(createdToken,'opened').provider,'order_fresh');
  assert.deepEqual(createdData,{id:'order_fresh',amount,currency:'INR',key});
  assert.equal(s.creates,2);assert.equal(s.updates,1);
  delete s.order.payment.razorpayOrderId;
  s.race=true;s.attempt('authorized');
  assert.equal((await s.create()).data.code,'PAYMENT_CAPTURE_PENDING');
  assert.equal(s.reads,2);
});

test('verification replay exposes only a confirmation and no delivery or customer details',async t=>{
  const s=setup(t);
  s.order.status='confirmed';s.order.payment.status='paid';s.order.payment.razorpayPaymentId='pay_example';
  const result=await s.call('/payment/verify',{orderId,razorpayOrderId:providerId,razorpayPaymentId:'pay_example',
    razorpaySignature:createHmac('sha256','fixture-secret').update(providerId+'|pay_example').digest('hex')});
  assert.deepEqual(result.data,{success:true,order:{orderNumber,status:'confirmed',payment:{method:'razorpay',status:'paid'}}});
});

test('the same rate limiter protects both identity checks and the legacy payment entry point',async t=>{
  const s=setup(t);
  for (let i=0;i<24;i++) await s.call(i%2===0?'/track':'/payment/resume',{});
  const result=await s.create();
  assert.equal(result.statusCode,429);assert.ok(result.headers['Retry-After']);
  assert.equal(s.reads,0);assert.equal(s.creates,0);
});
