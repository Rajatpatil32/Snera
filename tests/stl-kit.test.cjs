'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const crypto=require('node:crypto');
const code=fs.readFileSync(require.resolve('../backend/routes/stlKit.js'),'utf8');
const payCode=fs.readFileSync(require.resolve('../backend/services/payment.js'),'utf8');
const token='a'.repeat(64), licence='personal', digest='30d62819214ebf1ca5f457d8c21f867a42552fe17730543dbd5d8e2150ebe2f2';
const fixture=process.env.SNERA_TEST_KIT?fs.readFileSync(process.env.SNERA_TEST_KIT):null;
if(fixture) assert.equal(crypto.createHash('sha256').update(fixture).digest('hex'),digest);
const zip=fixture||Buffer.alloc(16755579);
function setup(){
  const env={RAZORPAY_KEY_ID:'rzp_live_fixture',RAZORPAY_KEY_SECRET:'mock-secret'};
  const s={env,licence,stamp:0,created:0,access:true,attempts:[],downloads:0};
  const match=q=>s.row&&Object.entries(q).every(([k,v])=>s.row[k]===v);
  const db={createIndexes:async()=>{},findOne:async q=>match(q)?structuredClone(s.row):null,
    insertOne:async row=>{if(s.row)throw Object.assign(Error(),{code:11000});s.row=structuredClone(row);},
    updateOne:async(q,u)=>{const ok=match(q);if(ok)Object.assign(s.row,u.$set);return {modifiedCount:ok?1:0};}};
  const file={constants:fs.constants,promises:{open:async p=>{
    const isZip=p.endsWith('.zip');
    if(isZip&&s.noZip||!isZip&&s.licence==null)throw Error('missing');
    return {stat:async()=>({size:isZip?zip.length:s.licence.length,isFile:()=>true,ctimeMs:s.stamp}),
      readFile:async()=>{
        if (isZip) s.duringRead?.();
        return isZip?(s.badZip?Buffer.alloc(zip.length,1):zip):Buffer.from(s.licence);
      },close:async()=>{}};
  }}};
  const payment={id:'pay_example',order_id:'order_example',amount:15000,currency:'INR',amount_refunded:0,status:'captured',captured:true};
  s.payment=payment;
  const fetch=async(url,o)=>{
    assert.equal(o.method,'GET');assert.equal(o.redirect,'error');assert.match(url,/^https:\/\/api\.razorpay\.com\/v1\//);
    if(!s.access)return {ok:false};
    if(url.endsWith('/orders/order_example')) return {ok:true,json:async()=>({
      id:'order_example',receipt:s.row.reference,amount:15000,currency:'INR',attempts:s.attempts.length,
      amount_paid:0,amount_due:15000,status:s.attempts.length?'attempted':'created',...s.remote
    })};
    return {ok:true,json:async()=>url.endsWith('/payments')?{items:s.attempts,count:s.attempts.length}:payment};
  };
  const base={Date,Buffer,AbortSignal,fetch,process:{env}};
  const pay={...base,module:{exports:{}},require:key=>{assert.equal(key,'crypto');return crypto;}};
  vm.runInNewContext(payCode,pay);
  pay.module.exports.createRazorpayOrder=async(price,receipt)=>{
    s.created++;assert.equal(price,150);assert.match(receipt,/^STL-[A-F0-9]{24}$/);
    if(s.failOrder)throw Error('private');
    return {id:'order_example',currency:'INR',amount:15000,amount_due:15000,amount_paid:0,status:'created',receipt};
  };
  const routes={},router={get:(name,...f)=>routes[name]=f,post:(name,...f)=>routes[name]=f,use:()=>{}};
  const pass=(_req,_res,next)=>next();
  const modules={'node:crypto':fixture?crypto:{...crypto,createHash:()=>({update:data=>data===zip?{digest:()=>digest}:crypto.createHash('sha256').update(data)})},
    'node:fs':file,express:{Router:()=>router,json:opts=>{assert.equal(opts.limit,'1kb');return pass;}},
    mongoose:{connection:{readyState:1,collection:name=>{assert.equal(name,'stlorders');return db;}}},
    '../middleware/requestLimit':()=>pass,'../services/payment':pay.module.exports};
  vm.runInNewContext(code,{...base,module:{exports:{}},require:key=>modules[key]});
  s.run=async(path,body,origin='https://snera.in')=>{
    const req={body,get:()=>origin,is:()=>true};
    const res={status(n){this.code=n;return this;},code:200,json(data){this.body=data;},set(v){this.headers=v;},end(buf){this.zip=buf;}};
    const f=[...routes[path]];
    const next=()=>f.shift()(req,res,next);
    await next();return res;
  };
  s.buy=()=>s.run('/order',{token,licence});
  s.download=extra=>s.run('/download',{token,...extra});
  return s;
}
test('private artefacts, live authentication and explicit current licence gate checkout',async()=>{
  for(const patch of [{noZip:true},{badZip:true},{licence:'other'},{licence:null},{access:false},{env:null}]){
    const s=setup();if(patch.env===null)s.env.RAZORPAY_KEY_ID='rzp_test_fixture';else Object.assign(s,patch);
    assert.equal((await s.run('/status')).body.available,false);
    assert.equal((await s.buy()).code,503);assert.equal(s.created,0);
  }
  const s=setup();assert.equal((await s.run('/status')).body.price,150);
  s.licence='commercial-print';assert.equal((await s.buy()).body.code,'LICENCE_CHANGED');
  assert.equal((await s.run('/order',{token,licence},'https://elsewhere.example')).code,400);
  assert.equal((await s.run('/order',{token,licence,amount:1})).code,400);
  assert.equal((await s.download({token:'abc'})).code,400);assert.equal(s.created,0);
});
test('one reservation survives concurrent callers, refresh and an ambiguous creation error',async()=>{
  const s=setup();const both=await Promise.all([s.buy(),s.buy()]);
  assert.equal(s.created,1);assert.ok(both.some(r=>r.body.orderId==='order_example'));
  const next=await s.buy();assert.equal(next.body.amount,15000);assert.equal(next.body.paid,false);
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
  for (const remote of [{attempts:1},{status:'paid',amount_paid:15000,amount_due:0},{amount_due:0}]) {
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
  await settle({...payment,amount_refunded:15000,status:'refunded'});
  assert.deepEqual(updates.map(row=>row[1].$set.status),['paid','partial_refund','refunded']);
  assert.equal(updates[0][0].orderId,'order_example');
  assert.equal(updates[0][0].$or[1].paymentId,payment.id);
  assert.equal(updates[0][0].$or.length,2);
  for (const [filter] of updates) assert.ok(filter.$or.every(item=>item.status!=='refunded'));
});
