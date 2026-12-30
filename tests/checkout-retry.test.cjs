'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const file = fs.readFileSync(path.resolve(__dirname, '../frontend/src/pages/CheckoutPage.jsx'), 'utf8');
const start = file.indexOf('  const handleRazorpay = async () => {');
const end = file.indexOf('  // Opening a WhatsApp draft', start);
assert.ok(start >= 0 && end > start);
const source = file.slice(start, end) + '\nhandleRazorpay;';

function fixture() {
  const state = { calls: [], options: [], callbacks: [], toast: [], submitting: false, next: 0, status: 'paid',
    payload: { customer:{name:'fixture'}, address:{city:'fixture'}, items:[{productId:'fixture', qty:1}],
      subtotal:250, shippingFee:99, total:349, payment:{method:'razorpay'}, checkoutReminder:false } };
  const ref = value => ({current:value});
  const context = {
    ...vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../frontend/src/utils/onlinePayment.js'), 'utf8')
      .replace(/^export /gm,'') + '\n({rememberPendingOrder,forgetPendingOrder,paymentAdvice})', {}),
    checkoutAttempt:ref(null), openingPayment:ref(false), checkingPayment:ref(false), recheckPayment:ref(null),
    paymentReview:'', loadRazorpay:async()=>!state.scriptFailed,
    setSubmitting:value=>{state.submitting=value}, toast:value=>state.toast.push(value),
    setPaymentReview:value=>{state.review=value;context.paymentReview=value},
    setPaymentFailure:value=>{state.failure=typeof value==='function'?value(state.failure):value},
    buildOrderPayload:()=>structuredClone(state.payload),
    API:{post:async(route,input)=>{
      state.calls.push([route,input]);
      if(route==='/orders'){
        const orderNumber='FIXTURE'+(++state.next);
        return {data:{success:true, order:{_id:'fixture-'+state.next, orderNumber,total:349,payment:{method:'razorpay',status:'pending'}}}};
      }
      if(route==='/orders/payment/create'){
        if(state.createFailure)throw Error('fixture failure');
        return {data:{id:'order_fixture_'+input.orderId,key:'rzp_test_fixture', amount:34900,currency:'INR',...state.providerOrder}};
      }
      if(route==='/orders/payment/verify'){
        if(state.outage){state.outage--;throw {response:{status:502}};}
        if(state.status==='pending')throw {response:{data:{code:'PAYMENT_CAPTURE_PENDING'}}};
        return {data:{success:true,order:{orderNumber:'FIXTURE'+state.next,status:'confirmed',payment:{method:'razorpay',status:'paid'}}}};
      }
      throw Error('Unexpected route');
    }}, form:{}, rememberCheckoutActivity:()=>{}, fmt:n=>String(n),
    window:{Razorpay:class {
      constructor(options){state.options.push(options);this.callbacks={};state.callbacks.push(this.callbacks)}
      on(name,handler){this.callbacks[name]=handler}
      open(){}
    }},
    trackGrowth:()=>{}, clearCheckoutActivity:()=>{}, dispatch:()=>{}, navigate:()=>{state.navigated=true},
    setTimeout:fn=>{fn()}, encodeURIComponent
  };
  const run=vm.runInNewContext(source,context);
  return {state,context,run};
}

test('failed/dismissed modal retries the same known order and locks simultaneous submissions', async()=>{
  const {state,run}=fixture();
  await Promise.all([run(),run()]);
  assert.equal(state.calls.filter(([r])=>r==='/orders').length,1);
  assert.equal(state.options.length,1);
  state.callbacks[0]['payment.failed']({error:{description:'fixture'}});
  assert.equal(state.options[0].retry.enabled,false);
  assert.equal(state.submitting,false);
  await Promise.all([run(),run()]);
  assert.equal(state.options.length,2);
  state.options[0].modal.ondismiss();
  assert.equal(state.submitting,true);
  assert.equal(state.options[0].order_id,state.options[1].order_id);
  assert.equal(state.calls.filter(([r])=>r==='/orders').length,1);
  state.options[1].modal.ondismiss();
  state.payload.items[0].qty=2;
  await run();
  assert.equal(state.calls.filter(([r])=>r==='/orders').length,2);
  assert.notEqual(state.options[1].order_id,state.options[2].order_id);
});

test('payment-order API failure can retry the existing SNERA order; signed capture retries never open another order', async()=>{
  const {state,context,run}=fixture();
  state.createFailure=true;
  await run();
  assert.equal(state.submitting,false);
  state.createFailure=false;
  await run();
  assert.equal(state.next,1);
  state.status='pending';
  const proof={razorpay_order_id:'order_fixture',razorpay_payment_id:'pay_fixture',razorpay_signature:'fixture'};
  await state.options[0].handler(proof);
  assert.equal(state.calls.filter(([r])=>r==='/orders/payment/verify').length,3);
  assert.equal(state.review,'FIXTURE1');
  state.status='paid';
  await context.recheckPayment.current();
  assert.equal(state.next,1);
  assert.equal(state.navigated,true);
  assert.equal(context.checkoutAttempt.current,null);
  assert.equal(state.calls.filter(([r])=>r==='/orders/payment/verify').length,4);
});

test('gateway script failure does not create an order or leave checkout locked', async()=>{
  const {state,run}=fixture();
  state.scriptFailed=true;
  await run();
  assert.equal(state.calls.length,0);
  assert.equal(state.submitting,false);
  state.scriptFailed=false;
  await run();
  assert.equal(state.next,1);
});

test('bank-account help survives dismissal and retries the same order without exposing provider descriptions', async()=>{
  const {state,context,run}=fixture();
  await run();
  state.callbacks[0]['payment.failed']({error:{reason:'bank_account_invalid',description:'private provider response'}});
  assert.equal(state.failure.orderNumber,'FIXTURE1');
  assert.match(state.failure.advice,/another linked bank account or another available payment method/);
  assert.match(state.failure.advice,/If no money was debited/);
  assert.doesNotMatch(JSON.stringify([state.failure,state.toast]),/private provider response/);
  const failure=state.failure;
  state.options[0].modal.ondismiss();
  assert.equal(state.failure,failure);
  assert.equal(state.submitting,false);
  await run();
  assert.equal(state.failure,null);
  assert.equal(state.next,1);
  assert.equal(state.options[1].order_id,state.options[0].order_id);
  state.callbacks[1]['payment.failed']({error:{reason:'payment_timed_out'}});
  assert.match(state.failure.advice,/complete the approval promptly/);
  await state.options[1].handler({razorpay_order_id:'order_fixture',razorpay_payment_id:'pay_fixture',razorpay_signature:'fixture'});
  assert.equal(state.failure,null);
  assert.equal(state.navigated,true);
  assert.equal(context.checkoutAttempt.current,null);
});

test('signed-payment uncertainty clears failed-attempt advice and keeps the original payment blocked for recheck', async()=>{
  const {state,context,run}=fixture();
  await run();
  state.callbacks[0]['payment.failed']({error:{reason:'payment_timed_out'}});
  state.status='pending';
  await state.options[0].handler({razorpay_order_id:'order_fixture',razorpay_payment_id:'pay_fixture',razorpay_signature:'fixture'});
  assert.equal(state.failure,null);
  assert.equal(state.review,'FIXTURE1');
  state.options[0].modal.ondismiss();
  state.callbacks[0]['payment.failed']({error:{reason:'bank_account_invalid'}});
  assert.equal(state.failure,null);
  await run();
  assert.equal(state.options.length,1);
  assert.equal(state.next,1);
  state.status='paid';
  await context.recheckPayment.current();
  assert.equal(state.navigated,true);
  assert.equal(state.next,1);
});

test('closing without a provider failure leaves persistent order guidance and unknown failures use a neutral message', async()=>{
  const {state,run}=fixture();
  await run();
  state.options[0].modal.ondismiss();
  assert.equal(state.failure.orderNumber,'FIXTURE1');
  assert.match(state.failure.advice,/Check your payment app/);
  await run();
  state.callbacks[1]['payment.failed']({error:{reason:'unrecognised',description:'private raw detail'}});
  assert.match(state.failure.advice,/choose another payment method/);
  assert.doesNotMatch(JSON.stringify([state.failure,state.toast]),/private raw detail|unrecognised/);
});

test('a stale gateway dismissal cannot unlock a newer retry, and repeat success callbacks are ignored',async()=>{
  const {state,run}=fixture();
  await run();
  state.options[0].modal.ondismiss();
  await run();
  state.options[0].modal.ondismiss();
  state.callbacks[0]['payment.failed']({error:{reason:'bank_account_invalid'}});
  assert.equal(state.submitting,true);
  assert.equal(state.failure,null);
  const proof={razorpay_order_id:state.options[1].order_id,razorpay_payment_id:'pay_fixture',razorpay_signature:'fixture'};
  state.outage=1;
  await state.options[1].handler(proof);
  assert.equal(state.navigated,true);
  await state.options[1].handler(proof);
  state.options[1].modal.ondismiss();
  assert.equal(state.failure,null);
  assert.equal(state.calls.filter(([r])=>r==='/orders/payment/verify').length,2);
  assert.equal(state.next,1);
});

test('a mismatched amount or currency cannot open checkout, correct retry reuses the same order',async()=>{
  const {state,run}=fixture();
  for(const response of [{amount:349},{currency:'USD'},{amount:0},{id:''}]){
    state.providerOrder=response;
    await run();
    assert.equal(state.options.length,0);
    assert.equal(state.submitting,false);
    assert.equal(state.failure.orderNumber,'FIXTURE1');
  }
  state.providerOrder={};
  await run();
  assert.equal(state.options.length,1);
  assert.equal(state.next,1);
});
