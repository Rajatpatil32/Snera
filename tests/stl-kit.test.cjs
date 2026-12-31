'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const crypto=require('node:crypto');
const {setup,token,licence,zip}=require('./stl-kit-fixture.cjs');
test('private artefacts, live authentication and explicit current licence gate checkout',async()=>{
  for(const patch of [{noZip:true},{badZip:true},{licence:'other'},{licence:null},{access:false},{env:null}]){
    const s=setup();if(patch.env===null)s.env.RAZORPAY_KEY_ID='rzp_test_fixture';else Object.assign(s,patch);
    assert.equal((await s.run('/status')).body.available,false);
    assert.equal((await s.buy()).code,503);assert.equal(s.created,0);
  }
  const s=setup();assert.equal((await s.run('/status')).body.price,250);
  s.licence='commercial-print';assert.equal((await s.buy()).body.code,'LICENCE_CHANGED');
  assert.equal((await s.run('/order',{token,licence},'https://elsewhere.example')).code,400);
  assert.equal((await s.run('/order',{token,licence,amount:1})).code,400);
  assert.equal((await s.download({token:'abc'})).code,400);assert.equal(s.created,0);
});
test('one reservation survives concurrent callers, refresh and an ambiguous creation error',async()=>{
  const s=setup();const both=await Promise.all([s.buy(),s.buy()]);
  assert.equal(s.created,1);assert.ok(both.some(r=>r.body.orderId==='order_example'));
  const next=await s.buy();assert.equal(next.body.amount,25000);assert.equal(next.body.paid,false);
  assert.equal(s.created,1);assert.ok(!JSON.stringify(s.row).includes(token));
  const failed=setup();failed.failOrder=true;
  assert.equal((await failed.buy()).body.code,'REVIEW');assert.equal((await failed.buy()).body.code,'REVIEW');
  assert.equal(failed.created,1);
});
test('signed checkout must match its bearer key and an exact live, unrefunded capture',async()=>{
  const s=setup();await s.buy();
  const proof={razorpay_order_id:'order_example',razorpay_payment_id:'pay_example',
    razorpay_signature:crypto.createHmac('sha256',s.env.RAZORPAY_KEY_SECRET).update('order_example|pay_example').digest('hex')};
  assert.equal((await s.download({token:'b'.repeat(64)})).code,404);
  assert.equal((await s.download({razorpay_signature:'bad'})).code,400);
  assert.equal((await s.download({...proof,razorpay_order_id:'order_wrong'})).code,400);
  assert.equal((await s.download({...proof,razorpay_signature:'0'.repeat(64)})).code,400);
  for(const patch of [{amount:1},{order_id:'order_other'},{mode:'test'},{currency:'USD'},{id:'pay_other'},{amount_refunded:1},{refund_status:'partial'},{captured:false,status:'authorized'}]){
    const before={...s.payment};Object.assign(s.payment,patch);
    assert.equal((await s.download(proof)).zip,undefined);assert.equal(s.row.status,'pending');for(const k of Object.keys(patch))delete s.payment[k];Object.assign(s.payment,before);
  }
  const ok=await s.download(proof);assert.ok(ok.zip===zip);assert.equal(ok.headers['Content-Type'],'application/zip');
  assert.equal(s.row.status,'paid');assert.equal((await s.buy()).body.paid,true);
  s.payment.amount_refunded=1;assert.equal((await s.download()).code,409);
});
test('token-only recovery rechecks the provider after missed callback and ignores later licence changes',async()=>{
  const s=setup();await s.buy();assert.equal((await s.download()).code,402);
  s.attempts=[s.payment];s.payment.status='authorized';s.payment.captured=false;
  assert.equal((await s.buy()).body.code,'PAYMENT_PENDING');assert.equal(s.created,1);
  s.payment.status='captured';s.payment.captured=true;s.licence=null;
  assert.ok((await s.download()).zip===zip);assert.equal(s.row.licence,licence);
  s.badZip=true;s.stamp++;assert.equal((await s.download()).code,503);
  s.row.createdAt=new Date(Date.now()-8*86400000);assert.equal((await s.download()).code,410);
});

test('a retry requires a matching unpaid order and a complete set of failed attempts',async()=>{
  const s=setup();await s.buy();
  for (const remote of [{attempts:1},{status:'paid',amount_paid:25000,amount_due:0},{amount_due:0}]) {
    s.remote=remote;
    assert.equal((await s.download()).body.code,'PAYMENT_PENDING');
    assert.equal((await s.buy()).body.code,'PAYMENT_PENDING');
  }
  for (const remote of [{id:'order_other'},{mode:'test'},{currency:'USD'},{receipt:'wrong'}]) {
    s.remote=remote;
    assert.equal((await s.buy()).body.code,'REVIEW');
  }
  s.remote={};
  const failed={...s.payment,id:'pay_failed',status:'failed',captured:false};
  s.attempts=[failed];
  assert.equal((await s.download()).body.code,'PAYMENT_REQUIRED');
  assert.equal((await s.buy()).body.orderId,s.row.orderId);
  s.attempts=[failed,failed];
  assert.equal((await s.buy()).body.code,'REVIEW');
  s.attempts=[failed,s.payment];
  assert.equal((await s.download()).zip,zip);
  assert.equal(s.created,1);
});

test('a refund arriving while verifying the ZIP also blocks this download',async()=>{
  const s=setup();await s.buy();s.attempts=[s.payment];
  s.stamp++;
  s.duringRead=()=>{s.row.status='partial_refund';s.row.refunded=100;};
  const response=await s.download();
  assert.equal(response.body.code,'REVIEW');
  assert.equal(response.zip,undefined);
  s.row.status='paid';
  assert.equal((await s.download()).body.code,'REVIEW');
});

test('verified kit webhook filters on exact pending or same payment and cannot reverse a refund',async()=>{
  const updates=[];
  const collection=name=>{assert.equal(name,'stlorders');return {updateOne:(...args)=>updates.push(args)};};
  const scope={module:{exports:{}},require:()=>({connection:{collection}})};
  vm.runInNewContext(fs.readFileSync(require.resolve('../backend/services/stlSettlement.js'),'utf8'),scope);
  const settle=scope.module.exports;
  const payment={...setup().payment,created_at:Math.floor(Date.now()/1000)};
  for (const diff of [{mode:'test'},{id:''},{amount:15001},{captured:false},{amount_refunded:-1},{status:'refunded'},{refund_status:'partial'}])
    await settle({...payment,...diff});
  assert.equal(updates.length,0);
  await settle(payment);
  await settle({...payment,amount_refunded:500});
  await settle({...payment,amount_refunded:25000,status:'refunded'});
  assert.deepEqual(updates.map(row=>row[1].$set.status),['paid','partial_refund','refunded']);
  assert.equal(updates[0][0].orderId,'order_example');
  assert.equal(updates[0][0].$or[1].paymentId,payment.id);
  assert.equal(updates[0][0].$or.length,2);
  for (const [filter] of updates) assert.ok(filter.$or.every(item=>item.status!=='refunded'));
});

test('legacy kit orders retain their own price and cannot unlock a higher priced order',async()=>{
  const old=setup();await old.buy();
  old.row.amount=15000;
  old.payment.amount=15000;
  old.attempts=[old.payment];
  assert.equal((await old.download()).zip,zip);
  assert.equal(old.row.status,'paid');
  assert.equal((await old.buy()).body.amount,15000);
  const current=setup();await current.buy();
  current.payment.amount=15000;
  current.attempts=[current.payment];
  assert.equal((await current.download()).zip,undefined);
  assert.equal(current.row.status,'pending');
});
