'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const vm = require('node:vm');
const code = fs.readFileSync(require.resolve('../backend/services/growth/payments.js'),'utf8');
const env = { RAZORPAY_KEY_ID:'rzp_live_fixture', RAZORPAY_KEY_SECRET:'example-only',
  RAZORPAY_ACCOUNT_ID:'acc_example', RAZORPAY_WEBHOOK_SECRET:'fixture-hook' };
const read = promise => ({ select(){return this;}, lean:async()=>promise });
function setup() {
  const state = {
    order:{_id:'id',orderNumber:'SNR00042',status:'pending',createdAt:new Date(Date.now()-60000),
      customer:{email:'trusted@example.com'},total:500,items:[{qty:1,price:500}],address:{city:'Fixture'},
      payment:{method:'razorpay',status:'pending',razorpayOrderId:'order_checkout'}},
    p:{id:'pay_checkout',order_id:'order_checkout',currency:'INR',amount:50000,amount_refunded:0,
      status:'captured',captured:true,created_at:Math.floor(Date.now()/1000)-10,email:'gateway@example.org'},
    reminders:[],alerts:[],mail:[],logs:[],updates:0,customerReads:0
  };
  const Order={
    findOne(filter){
      if(!filter._id)return read(structuredClone(state.order));
      state.customerReads++;
      const o=state.order;
      return read(!state.cancelAfter && filter.status===o.status && filter.total===o.total &&
        filter['payment.status']===o.payment.status && filter['payment.razorpayPaymentId']===o.payment.razorpayPaymentId &&
        filter['payment.razorpayOrderId']===o.payment.razorpayOrderId ? structuredClone(o) : null);
    },
    async updateOne(filter,changes) {
      const o=state.order;
      if(state.lost || o.status!==filter.status || !filter['payment.status'].$in.includes(o.payment.status)) return {modifiedCount:0};
      if(changes.$set.status)o.status=changes.$set.status;
      o.payment.status=changes.$set['payment.status'];
      o.payment.razorpayPaymentId=changes.$set['payment.razorpayPaymentId'];
      state.updates++;
      return {modifiedCount:1};
    },
    db:{collection:()=>({findOne:async()=>null,updateOne:async()=>{}})},
    find(){return {sort(){return this;},select(){return this;},limit(){return this;},maxTimeMS(){return this;},lean:async()=>[structuredClone(state.order)]};},
  };
  const Receipt={
    createIndexes:async()=>{},
    exists:async query => !state.refundAfter && query.reference===state.p.id && query.netPaise===state.p.amount &&
      query.verifiedBy==='razorpay-live' && query.refundedPaise===0,
    findOneAndUpdate(_filter,change) {
      state.proof={...(state.proof||change.$setOnInsert),netPaise:Math.min(state.proof?.netPaise??Infinity,change.$min.netPaise),
        refundedPaise:Math.max(state.proof?.refundedPaise||0,change.$max.refundedPaise)};
      return read(state.proof);
    }
  };
  const deps={
    'node:crypto':crypto,'../../models/Order':Order,'../../models/GrowthReceipt':Receipt,
    '../checkoutReminders':{validRecipient:email=>email==='trusted@example.com',cancel:async c=>state.reminders.push(c.email)},
    '../adminAlerts':{notify:async topic=>state.alerts.push(topic)},
    '../email':{sendOrderConfirmation:async o=>{state.mail.push(o);if(state.mailFailure)throw Error('private buyer');}}
  };
  const context={require:key=>deps[key],module:{exports:{}},process:{env},console:{warn:m=>state.logs.push(m)},Buffer,AbortSignal,
    fetch:async url=>({ok:true,json:async()=>url.endsWith('/payments')?{items:[state.p]}:state.p})};
  vm.runInNewContext(code,context);
  state.reconcile=context.module.exports.reconcile;
  state.post=async(name='payment.captured',signature)=>{
    const body=Buffer.from(JSON.stringify({event:name,account_id:env.RAZORPAY_ACCOUNT_ID,payload:{
      payment:{entity:state.p},refund:{entity:{payment_id:state.p.id}}}}));
    const sig=crypto.createHmac('sha256',env.RAZORPAY_WEBHOOK_SECRET).update(body).digest('hex');
    return context.module.exports.webhook({body,get:()=>signature||sig},{sendStatus:status=>status});
  };
  return state;
}
test('concurrent signed captured/paid hooks and replay issue one transactional confirmation to the stored address',async()=>{
  const s=setup();
  assert.deepEqual(await Promise.all([s.post(),s.post('order.paid')]),[204,204]);
  assert.equal(await s.post(),204);
  assert.equal(s.updates,1);
  assert.equal(s.customerReads,1);
  assert.deepEqual(s.alerts,['paid']);
  assert.deepEqual(s.reminders,['trusted@example.com']);
  assert.equal(s.mail.length,1);
  assert.equal(s.mail[0].customer.email,'trusted@example.com');
  assert.equal(s.mail[0].payment.status,'paid');
  assert.equal(s.mail[0].status,'confirmed');
});
test('lost callback race, refunds, changes after update, stale orders and advanced fulfilment remain silent',async()=>{
  for(const change of [
    s=>{s.lost=true;},s=>{s.order.status='cancelled';},s=>{s.order.payment.status='refunded';},
    s=>{s.p.amount_refunded=1;},s=>{s.p.amount_refunded=50000;s.p.status='refunded';},
    s=>{s.refundAfter=true;},s=>{s.cancelAfter=true;},s=>{s.order.status='shipped';},
    s=>{s.order.createdAt=new Date(Date.now()-7200000);},s=>{s.p.refund_status='partial';}
  ]){
    const s=setup();change(s);assert.equal(await s.post(),204);
    assert.deepEqual([s.mail,s.alerts,s.reminders],[[],[],[]]);
  }
});
test('same-day scheduled reconciliation repairs an order silently even when a webhook follows',async()=>{
  const s=setup();
  assert.equal((await s.reconcile()).verified,1);
  assert.equal(s.order.payment.status,'paid');
  assert.equal(await s.post(),204);
  assert.equal(s.mail.length+s.alerts.length+s.reminders.length,0);
});
test('bad signatures, non-live or mismatched captures do not confirm orders',async()=>{
  const s=setup();
  assert.equal(await s.post('payment.captured','0'.repeat(64)),401);
  s.p.amount=1;assert.equal(await s.post(),503);
  s.p.mode='test';assert.equal(await s.post(),400);
  assert.equal(s.mail.length+s.alerts.length+s.reminders.length+s.updates,0);
});
test('invalid recipients and email failures cannot reverse or duplicate the paid transition',async()=>{
  const s=setup();s.mailFailure=true;
  assert.equal(await s.post(),204);
  assert.equal(await s.post(),204);
  assert.equal(s.mail.length,1);assert.equal(s.logs.length,1);
  assert.doesNotMatch(s.logs.join(' '),/private buyer/);
  const other=setup();other.order.customer.email='bad';
  assert.equal(await other.post(),204);
  assert.equal(other.mail.length,0);
  assert.deepEqual(other.alerts,['paid']);
});
test('the signed webhook is independently routable with valid config and analytics off, before global JSON decoding',()=>{
  const server=fs.readFileSync(require.resolve('../backend/server.js'),'utf8');
  for(const [growth,ready] of [[false,true],[false,false],[true,true],[true,false]]){
    const calls=[];
    const app={post:(...args)=>calls.push(args),use:(...args)=>calls.push(args),get(){},set(){},listen(){}};
    const express=Object.assign(()=>app,{raw:opts=>({raw:opts}),json:()=> 'json',urlencoded:()=>{},static:()=>{}});
    const handler=()=>{};
    const deps={'./routes/stlKit':{forGravity:()=>()=>{},forPocket5:()=>()=>{}},express,cors:()=>{},path:require('node:path'),mongoose:{connect:()=>new Promise(()=>{})},
      './services/runtime':{isVps:true},'./services/growth/access':{enabled:()=>growth},
      './services/growth/payments':{paymentReadiness:()=>({webhook:ready}),webhook:handler},
      './middleware/requestLimit':opts=>opts};
    vm.runInNewContext(server,{require:key=>deps[key]||(()=>{}),process:{env:{GROWTH_TRACKING_ENABLED:'true'}},__dirname:'/fixture',console});
    const hooks=calls.filter(row=>row[0]==='/api/growth/razorpay');
    assert.equal(hooks.length,Number(growth||ready));
    assert.equal(calls.some(row=>row[0]==='/api/growth/events'),growth);
    assert.equal(calls.some(row=>row[0]==='/api/growth/research-import'),growth);
    if(!hooks.length)continue;
    const hook=hooks[0];
    assert.equal(hook[1].limit,180);assert.equal(hook[2].raw.inflate,false);
    assert.equal(hook[2].raw.type,'application/json');assert.equal(hook.at(-1),handler);
    assert.ok(calls.indexOf(hook)<calls.findIndex(args=>args[0]==='json'));
  }
});
