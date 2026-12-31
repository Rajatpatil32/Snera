'use strict';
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
function setup({Review}={}){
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
  const payment={id:'pay_example',order_id:'order_example',amount:25000,currency:'INR',amount_refunded:0,status:'captured',captured:true};
  s.payment=payment;
  const fetch=async(url,o)=>{
    assert.equal(o.method,'GET');assert.equal(o.redirect,'error');assert.match(url,/^https:\/\/api\.razorpay\.com\/v1\//);
    if(!s.access)return {ok:false};
    if(url.endsWith('/orders/order_example')) return {ok:true,json:async()=>({
      id:'order_example',receipt:s.row.reference,amount:25000,currency:'INR',attempts:s.attempts.length,
      amount_paid:0,amount_due:25000,status:s.attempts.length?'attempted':'created',...s.remote
    })};
    return {ok:true,json:async()=>url.endsWith('/payments')?{items:s.attempts,count:s.attempts.length}:payment};
  };
  const base={Date,Buffer,AbortSignal,fetch,process:{env}};
  // Exercise the real payment service down to the SDK boundary. The isolated
  // contexts only see fake credentials, in-memory files, and a local fetch.
  class Razorpay {
    constructor(options) {
      assert.equal(options.key_id,env.RAZORPAY_KEY_ID);
      assert.equal(options.key_secret,env.RAZORPAY_KEY_SECRET);
      this.orders={create:async({amount,currency,receipt})=>{
        s.created++;assert.equal(amount,25000);assert.equal(currency,'INR');
        assert.match(receipt,/^STL-[A-F0-9]{24}$/);
        if(s.failOrder)throw Error('private');
        return {id:'order_example',currency,amount,amount_due:amount,amount_paid:0,status:'created',receipt};
      }};
    }
  }
  const pay={...base,module:{exports:{}},require:key=>{
    if(key==='razorpay') return Razorpay;
    assert.equal(key,'crypto');return crypto;
  }};
  vm.runInNewContext(payCode,pay);
  const gets={},posts={},shared=[],router={get:(name,...f)=>gets[name]=f,post:(name,...f)=>posts[name]=f,
    use:fn=>{if(fn.length===3)shared.push(fn);}};
  const pass=(_req,_res,next)=>next();
  const modules={'node:crypto':fixture?crypto:{...crypto,createHash:()=>({update:data=>data===zip?{digest:()=>digest}:crypto.createHash('sha256').update(data)})},
    'node:fs':file,express:{Router:()=>router,json:opts=>{assert.equal(opts.limit,'1kb');return pass;}},
    mongoose:{connection:{readyState:1,collection:name=>{assert.equal(name,'stlorders');return db;}}},
    '../models/StoreReview':Review,'../services/stlReviews':require('../backend/services/stlReviews'),
    '../middleware/requestLimit':()=>pass,'../services/payment':pay.module.exports};
  vm.runInNewContext(code,{...base,module:{exports:{}},require:key=>modules[key]});
  s.run=async(path,body,origin='https://snera.in')=>{
    const req={body,get:()=>origin,is:()=>true};
    const res={status(n){this.code=n;return this;},code:200,json(data){this.body=data;},set(v){this.headers={...this.headers,...v};return this;},end(buf){this.zip=buf;}};
    const f=[...shared,...(body===undefined&&gets[path]||posts[path]||gets[path])];
    let pending;
    const next=()=>{const result=f.shift()(req,res,next);if(result)pending=result;return result;};
    next();
    await pending;
    return res;
  };
  s.buy=()=>s.run('/order',{token,licence});
  s.download=extra=>s.run('/download',{token,...extra});
  return s;
}
module.exports={setup,token,licence,digest,zip};
