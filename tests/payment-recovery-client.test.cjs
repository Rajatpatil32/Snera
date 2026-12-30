'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require.resolve('../frontend/src/utils/onlinePayment.js'),'utf8')
  .replace(/^export /gm,'') + '\n({readPendingOrder, rememberPendingOrder, forgetPendingOrder, recoveryAttempt, canResume})';
function fixture() {
  const values = new Map();
  const calls = [], states = [], windows = [];
  const storage = {setItem:(key,value)=>values.set(key,value),getItem:key=>values.get(key),removeItem:key=>values.delete(key)};
  const window = {sessionStorage:storage, Razorpay:class {
    constructor(options) {this.options=options;}
    on(kind,fn){this[kind]=fn;}
    open(){windows.push(this);}
  }};
  const lib = vm.runInNewContext(source,{window,setTimeout:fn=>fn()});
  const order = {orderNumber:'SNR01234',reviewContact:'fixture@example.invalid',resumeAmount:25025,status:'pending',onlinePaymentStatus:'pending'};
  const provider = {id:'order_fixture', key:'rzp_test_fixture', orderId:'0123456789abcdef01234567',amount:25025,currency:'INR'};
  const proof = {razorpay_order_id:provider.id,razorpay_payment_id:'pay_fixture',razorpay_signature:'signed'};
  const verified = {success:true,order:{orderNumber:order.orderNumber,payment:{method:'razorpay',status:'paid'},status:'confirmed'}};
  const state = {active:true, values, storage, lib, order, provider, verified, proof, calls, states, windows};
  const api = { post:async (url, body) => {
    calls.push({url,body:JSON.parse(JSON.stringify(body))});
    if(url.endsWith('verify') && state.delayed) {
      state.delayed--;
      throw {response:{status:409,data:{code:'PAYMENT_CAPTURE_PENDING'}}};
    }
    if(state.fail || !['/orders/payment/verify','/orders/payment/resume'].includes(url)) throw Error('Uncertain');
    return {data:url.endsWith('verify')?verified:provider};
  }};
  state.start = lib.recoveryAttempt(order,api,s=>states.push(s),()=>state.active);
  return state;
}
test('returning checkout stores only a short-lived order reference and clears only the matching one',()=>{
  const {lib,values,order}=fixture();
  lib.rememberPendingOrder(order.orderNumber);
  const [key,value]=[...values.entries()][0];
  assert.deepEqual(Object.keys(JSON.parse(value)).sort(),['at','number']);
  lib.forgetPendingOrder('SNR01002');
  assert.equal(lib.readPendingOrder(),order.orderNumber);
  lib.forgetPendingOrder(order.orderNumber);
  assert.equal(lib.readPendingOrder(),'');
  for (const stale of ['not-json',JSON.stringify({number:order.orderNumber,at:Date.now()-7*86400000}),
    JSON.stringify({number:'?private',at:Date.now()})]) {
    values.set(key,stale);
    assert.equal(lib.readPendingOrder(),'');
  }
});
test('no outstanding eligibility or no debit confirmation means no API call',async()=>{
  for (const change of [{status:'confirmed'},{onlinePaymentStatus:'paid'},{resumeAmount:0},
    {resumeAmount:null},{reviewContact:''},{status:'cancelled'}]) {
    const f=fixture();
    await f.start(false);
    Object.assign(f.order,change);
    await f.start(true);
    assert.equal(f.calls.length,0);
  }
});
test('one verified recovery uses the previous order and verifies once, including a late callback',async()=>{
  const f=fixture();
  await Promise.all([f.start(true),f.start(true)]);
  assert.deepEqual(f.calls,[{url:'/orders/payment/resume',body:{orderNumber:f.order.orderNumber,contact:f.order.reviewContact}}]);
  assert.equal(f.windows.length,1);
  const modal=f.windows[0];
  assert.equal(modal.options.retry.enabled,false);
  assert.equal(modal.options.order_id,f.provider.id);
  assert.equal(modal.options.amount,25025);
  modal['payment.failed']({error:{reason:'bank_account_invalid',description:'private'}});
  assert.equal(f.states.at(-1).phase,'review');
  modal.options.modal.ondismiss();
  assert.match(f.states.at(-1).message,/another linked bank account/);
  assert.doesNotMatch(f.states.at(-1).message,/private/);
  await Promise.all([modal.options.handler(f.proof),modal.options.handler(f.proof)]);
  assert.equal(f.calls.length,2);
  assert.equal(f.calls[1].url,'/orders/payment/verify');
  assert.equal(f.calls[1].body.orderId,f.provider.orderId);
  assert.equal(f.states.at(-1).phase,'paid');
  assert.equal(f.lib.readPendingOrder(),'');
});
test('changed quote, network failure and abandoned lookup cannot open payment',async()=>{
  for(const change of [{amount:1},{currency:'USD'},{key:''},{id:'bad'},{orderId:''}]) {
    const f=fixture();
    Object.assign(f.provider,change);
    await f.start(true);
    assert.equal(f.windows.length,0);
    assert.equal(f.states.at(-1).phase,'review');
  }
  for(const flag of ['active','fail']) {
    const f=fixture();
    f[flag]=!f[flag]; await f.start(true);
    assert.equal(f.windows.length,0);
  }
});
test('a different proof or an unconfirmed response must never claim payment or retry',async()=>{
  for (const mode of ['different','wrongOrder','pending','network']) {
    const f=fixture();
    await f.start(true);
    if(mode==='different') f.proof.razorpay_order_id='order_other';
    if(mode==='wrongOrder') f.verified.order.orderNumber='SNR99999';
    if(mode==='pending') f.verified.order.payment.status='pending';
    if(mode==='network') f.fail=true;
    await f.windows[0].options.handler(f.proof);
    await f.start(true);
    f.windows[0].options.modal.ondismiss();
    assert.equal(f.states.at(-1).phase,'review');
    assert.equal(f.windows.length,1);
    assert.equal(f.lib.readPendingOrder(),f.order.orderNumber);
    if (mode==='different') assert.equal(f.calls.length,1);
  }
});
test('a delayed capture retries only the identical signed proof',async()=>{
  const f=fixture();
  f.delayed=2;
  await f.start(true);
  await f.windows[0].options.handler(f.proof);
  assert.equal(f.windows.length,1);
  assert.equal(f.states.at(-1).phase,'paid');
  assert.equal(f.calls.length,4);
  assert.equal(f.calls[1].url,'/orders/payment/verify');
  assert.deepEqual(f.calls[1],f.calls[2]);
  assert.deepEqual(f.calls[2],f.calls[3]);
});
