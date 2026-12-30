'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.resolve(__dirname,'../frontend/src',file), 'utf8');
const page = read('pages/CheckoutPage.jsx');
function between(begin, end) {
  const start = page.indexOf(begin);
  const stop = page.indexOf(end, start);
  assert.ok(start >= 0 && stop > start);
  return page.slice(start, stop);
}

test('the no-form chat is above checkout and includes only public item labels and quantities', () => {
  const context = {};
  const chat = vm.runInNewContext(read('utils/whatsapp.js').replace(/^export /gm,'') + '\n' +
    between('function directCartChat(', '// ─── Razorpay script loader') + '\ndirectCartChat', context);
  const link = between('<a href={directCartChat(items, nfcBag)}', '<form onSubmit={handleSubmit}');
  assert.match(link, /trackGrowth\('whatsapp'\)/);
  assert.doesNotMatch(link, /submitEnquiry|API\.post|trackGrowth\('enquiry'\)/);
  const item = {name:'Sample frame', qty:2, phone:'9876543210', email:'private@example.invalid',
    line1:'Home', customisation:'private', measurements:{chest:95}, pack:{links:['private']}};
  for (const [nfc, number] of [[false,'919407104122'],[true,'919826992021']]) {
    const url = new URL(chat([item], nfc));
    assert.equal(url.origin,'https://wa.me');
    assert.equal(url.pathname,'/'+number);
    assert.match(url.searchParams.get('text'), /Sample frame × 2/);
    assert.doesNotMatch(url.searchParams.get('text'), /9876543210|private|Home|chest|example/);
  }
  const many = Array(50).fill({...item,name:'💡'.repeat(100)+'\ud800'});
  assert.ok(chat(many,false).length < 1600);
});

// Exercise the source handlers without a DOM, a payment account, or network I/O.
function fixture() {
  const calls = [], events = [], opened = [];
  const state = { valid:true, checkoutTotal:500, savedTotal:500 };
  const ref = value => ({current:value});
  const context = {
    ...vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../frontend/src/utils/onlinePayment.js'), 'utf8')
      .replace(/^export /gm,'') + '\n({rememberPendingOrder,forgetPendingOrder,paymentAdvice})', {}),
    checkoutAttempt:ref(null), openingPayment:ref(false), checkingPayment:ref(false), recheckPayment:ref(null),
    paymentReview:'', paymentFailure:null, quotedTotal:undefined, payMethod:'razorpay',
    submitting:false, needsReview:false, validate:()=>state.valid, loadRazorpay:async()=>true,
    setSubmitting:value=>{context.submitting=value},
    setPaymentReview:value=>{context.paymentReview=value},
    setPaymentFailure:value=>{
      context.paymentFailure=typeof value==='function'?value(context.paymentFailure):value;
      context.quotedTotal=context.paymentFailure?.quotedTotal;
    },
    buildOrderPayload:()=>({customer:{name:'private'},items:[{qty:1}],total:state.checkoutTotal}),
    API:{post:async (url,body)=>{
      calls.push(url);
      if(url==='/orders'){
        if(state.error)throw state.error;
        return {data:{success:true,order:{_id:'fixture',orderNumber:'SNR01001',total:state.savedTotal,
          payment:{method:'razorpay',status:'pending'}}}};
      }
      if(url==='/orders/payment/create') return {data:{id:'order_fixture',currency:'INR',amount:state.savedTotal*100}};
      if(url==='/orders/payment/verify')return {data:{success:false}};
      throw Error('Unexpected request');
    }},
    window:{Razorpay:class {constructor(options){this.options=options} on(){} open(){opened.push(this.options)} }},
    trackGrowth:(...args)=>events.push(args), toast:()=>{}, rememberCheckoutActivity:()=>{},
  };
  const submit = vm.runInNewContext(between('  const handleRazorpay = async () => {','  // Opening a WhatsApp draft') +
    between('  const handleSubmit = async (e) => {','  if (previousOrder) return') + '\nhandleSubmit',context);
  return {calls,events,opened,state,context,submit:()=>submit({preventDefault(){}, currentTarget:{}})};
}

test('invalid form and server rejection keep the bag and emit only distinct event names', async () => {
  const {state,events,calls,opened,context,submit}=fixture();
  state.valid=false;
  await submit();
  assert.deepEqual(calls,[]);
  state.valid=true;
  state.error={response:{status:400,data:{error:'private database error',errors:['Select a different size.']}}};
  await submit();
  assert.equal(context.paymentFailure.advice,'Select a different size.');
  state.error={response:{status:503,data:{error:'private database error'}}};
  await submit();
  assert.doesNotMatch(context.paymentFailure.advice,/private/);
  assert.equal(context.submitting,false);
  assert.deepEqual(opened,[]);
  assert.deepEqual(events,[['checkout_validation_failed'],['order_create_failed'],['order_create_failed']]);
});

test('a changed price requires confirmation, then reuses the saved order on dismissal and retry', async () => {
  const {state,calls,context,opened,submit,events}=fixture();
  state.savedTotal=529.75;
  await submit();
  assert.deepEqual(calls,['/orders']);
  assert.deepEqual(events,[]);
  assert.equal(context.paymentFailure.stage,'price');
  assert.equal(context.quotedTotal,529.75);
  assert.match(page,/Accept total and pay .*fmt\(quotedTotal\)/);
  await submit();
  assert.equal(opened[0].amount,52975);
  assert.deepEqual(events,[['payment_attempt']]);
  opened[0].modal.ondismiss();
  assert.equal(context.quotedTotal,529.75);
  await submit();
  assert.equal(opened[1].amount,52975);
  assert.equal(opened[0].order_id,opened[1].order_id);
  assert.equal(calls.filter(url=>url==='/orders').length,1);
  assert.deepEqual(events,[['payment_attempt'],['payment_closed'],['payment_retry'],['payment_attempt']]);
});

test('a cart change invalidates a stale displayed amount, and uncertain signed payment is counted once',async()=>{
  const {state,context,opened,events,submit}=fixture();
  state.savedTotal=549;
  await submit();
  state.savedTotal=state.checkoutTotal=700;
  await submit();
  assert.equal(context.quotedTotal,700);
  assert.equal(opened.length,0);
  await submit();
  await opened[0].handler({});
  await context.recheckPayment.current();
  await submit();
  assert.equal(opened.length,1);
  assert.deepEqual(events,[['payment_attempt'],['payment_review']]);
});
