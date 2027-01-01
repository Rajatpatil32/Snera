'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.resolve(__dirname, '../frontend/src/components/StlKit.jsx'), 'utf8');
const helpers = 'const gravity=false;\n'+source.slice(source.indexOf('const STORAGE ='), source.indexOf('function StlKit'));
const flow = source.slice(source.indexOf('  function remember(next)'), source.indexOf('  return <div className="stl-kit">'));
const reference = 'STL-' + 'A'.repeat(24);
const order = {orderId:'order_A123',key:'rzp_live_A123',amount:25000,paid:false,reference};
const payload = new Uint8Array(16755579);
payload.set([80,75,3,4]);
const zip = {status:200, headers:{'content-type':'application/zip'}, data:payload.buffer};

test('V2 only honours the previous rate on the matching saved order', () => {
  const ctx = {gravityKit:require('../frontend/src/data/gravityKit.json')};
  vm.runInNewContext(helpers.replace('const gravity=false;', 'const gravity=true;'),ctx);
  const current = {...order,amount:30000}, earlier = {...order,amount:14900};
  assert.equal(ctx.checkOrder(current,{}),true);
  assert.equal(ctx.checkOrder(earlier,{}),false);
  assert.equal(ctx.checkOrder(earlier,{reference,orderId:order.orderId}),true);
  assert.equal(ctx.checkOrder(earlier,{reference,orderId:'order_wrong'}),false);
});

function fixture() {
  const calls = [], events = [], sdk = [], files = [], storage = new Map();
  const objects=new Map(), timers=new Map();
  let counter=0;
  const state = {
    window:{crypto:require('node:crypto').webcrypto,
      sessionStorage:{getItem:key=>storage.get(key),setItem:(k,v)=>storage.set(k,v),removeItem:key=>storage.delete(key)},
      Razorpay:class {
        constructor(opts){sdk.push(opts);this.opts=opts;}
        on(name,fn){this.opts[name]=fn;}
        open(){}
      }},
    Blob, ArrayBuffer, TextDecoder, mounted:{current:true}, lock:{current:false}, attempt:{current:null},
    URL:{
      createObjectURL(file){const url='blob:local/'+(++counter);objects.set(url,file);return url;},
      revokeObjectURL(url){objects.delete(url);},
    },
    document:{
      body:{appendChild(link){link.attached=true;}},
      createElement(tag){
        assert.equal(tag,'a');
        return {click(){
          assert.equal(this.attached,true);
          assert.equal(this.download,'SNERA-Hanuman-Chalisa-STL-Kit.zip');
          assert.equal(objects.has(this.href),true);
          if(state.blockClick)throw Error('automatic save blocked');
          files.push(objects.get(this.href));
        },remove(){this.attached=false;}};
      },
    },
    setTimeout(fn,delay){const key=++counter;timers.set(key,{fn,delay});return key;},
    clearTimeout(key){timers.delete(key);},
    zipLink:{current:null},setSaveUrl:url=>{state.saveUrl=url;},
    session:null, accepted:true, licence:'personal', canPay:true,
    trackGrowth:(...args)=>events.push(args), setBusy:s=>{state.busy=s;}, setMessage:note=>{state.note=note;},
    setSession:session=>{state.session=session;},setAccepted:value=>{state.accepted=value;},setOffer:value=>{state.offer=value;},
    API:{post:async(url,body)=>{
      calls.push({url,body});
      if(url==='/stl-kit/order'){
        if(state.changed)throw {response:{status:409,data:{code:'LICENCE_CHANGED'}}};
        return {data:state.order || order};
      }
      assert.equal(url,'/stl-kit/download');
      if(state.pending)throw {response:{status:409,data:new TextEncoder().encode('{"code":"PAYMENT_PENDING"}').buffer}};
      if(state.unpaid)throw {response:{status:402,data:new TextEncoder().encode('{"code":"PAYMENT_REQUIRED"}').buffer}};
      return zip;
    }},
  };
  vm.runInNewContext(helpers+'\n'+flow,state);
  return {state,calls,events,sdk,files,storage,objects,timers};
}

test('requires a known licence, exact price, valid provider order, and durable token before payment',async()=>{
  const {state,calls,sdk}=fixture();
  for(const licence of ['personal','commercial-print']) assert.equal(vm.runInNewContext(
    'offerReady({available:true,licence:"'+licence+'",price:250})',state),true);
  for(const value of [{available:true,price:149,licence:'personal'},{available:true,price:250,licence:'unknown'},
    {available:false,price:250,licence:'personal'}]) assert.equal(vm.runInNewContext('offerReady('+JSON.stringify(value)+')',state),false);
  for(const overrides of [{key:'rzp_test_test'},{amount:1},{orderId:''},{reference:'bad'}]){
    assert.equal(state.checkOrder({...order,...overrides},{}),false);
  }
  state.accepted=false;
  await state.pay();
  state.accepted=true;
  state.window.sessionStorage.setItem=()=>{throw Error('blocked');};
  await state.pay();
  assert.equal(calls.length,0);
  assert.equal(sdk.length,0);
  assert.match(state.note,/cannot save/);
});

test('single order key survives dismiss and retry, signed payment rechecks without another checkout',async()=>{
  const {state,calls,sdk,events,files,storage}=fixture();
  await Promise.all([state.pay(),state.pay()]);
  assert.equal(sdk.length,1);
  const token=state.readSession().token;
  assert.match(token,/^[a-f0-9]{64}$/);
  assert.equal(sdk[0].retry.enabled,false);
  assert.equal(state.readSession().hold,true);
  sdk[0]['payment.failed']({error:{reason:'payment_timed_out',description:'private detail'}});
  assert.equal(state.lock.current,false);
  sdk[0].modal.ondismiss();
  assert.doesNotMatch(state.note,/private detail/);
  state.session=state.readSession();
  await state.pay();
  assert.equal(sdk.length,1);
  state.unpaid=true;
  await state.recheck();
  state.unpaid=false;
  assert.equal(state.readSession().hold,false);
  await state.pay();
  assert.equal(sdk[1].order_id,sdk[0].order_id);
  assert.equal(calls[2].body.token,token);
  sdk[0].modal.ondismiss();
  assert.equal(state.lock.current,true);
  state.pending=true;
  await sdk[1].handler({razorpay_order_id:order.orderId,razorpay_payment_id:'pay_Test',
    razorpay_signature:'secret-signature',email:'private@example.invalid'});
  assert.equal(files.length,0);
  assert.match(state.note,/Do not pay again/);
  assert.equal(state.readSession().signed,true);
  assert.equal(state.readSession().hold,true);
  assert.doesNotMatch(JSON.stringify([...storage]),/secret-signature|pay_Test|private@example/);
  assert.equal(calls[3].body.email,undefined);
  state.canPay=false;
  state.pending=false;
  await state.recheck();
  await state.recheck();
  assert.deepEqual(Object.keys(calls[4].body),['token']);
  assert.equal(sdk.length,2);
  assert.equal(files.length,2);
  assert.deepEqual(events,[['stl_order'],['stl_payment_failed'],['stl_delivered']]);
});

test('a late payment callback after dismissal downloads once and never reopens checkout',async()=>{
  const {state,sdk,files,events}=fixture();
  await state.pay();
  sdk[0].modal.ondismiss();
  await state.pay();
  assert.equal(sdk.length,1);
  const proof={razorpay_order_id:order.orderId,razorpay_payment_id:'pay_Test',razorpay_signature:'proof'};
  await Promise.all([sdk[0].handler(proof),sdk[0].handler(proof)]);
  sdk[0].modal.ondismiss();
  assert.equal(files.length,1);
  assert.equal(state.readSession().delivered,true);
  assert.match(state.note,/Payment verified/);
  assert.deepEqual(events,[['stl_order'],['stl_delivered']]);
});

test('same-tab reload after a UPI app switch with a lost callback recovers by token only',async()=>{
  const before=fixture();
  await before.state.pay();
  const started=before.state.readSession();
  assert.equal(started.hold,true);
  assert.equal(started.delivered,undefined);
  assert.equal(before.sdk.length,1);
  // Simulate a fresh document. Only the same tab's sessionStorage survives.
  const {state,sdk,calls,events,files}=fixture();
  state.window.sessionStorage=before.state.window.sessionStorage;
  state.session=state.readSession();
  assert.equal(state.session.reference,started.reference);
  assert.equal(state.session.token,started.token);
  await state.pay();
  assert.equal(calls.length,0);
  state.pending=true;
  await state.recheck();
  assert.equal(files.length,0);
  assert.equal(state.readSession().hold,true);
  state.pending=false;
  await Promise.all([state.recheck(),state.recheck()]);
  assert.equal(files.length,1);
  assert.equal(sdk.length,0);
  assert.deepEqual(events,[['stl_delivered']]);
  assert.equal(calls.length,2);
  for(const {url,body} of calls){
    assert.equal(url,'/stl-kit/download');
    assert.deepEqual(Object.keys(body),['token']);
    assert.equal(body.token,started.token);
  }
});

test('a mobile connection drop after a signed payment preserves download access without another charge',async()=>{
  const {state,sdk,calls,files,events,storage}=fixture();
  await state.pay();
  const started=state.readSession();
  const post=state.API.post;
  let transfer;
  state.API.post=async(url,body,opts)=>{
    transfer={url,body,opts};
    throw Object.assign(new Error('connection lost'),{code:'ECONNABORTED'});
  };
  await sdk[0].handler({razorpay_order_id:order.orderId,razorpay_payment_id:'pay_Test',razorpay_signature:'temporary-proof'});
  assert.equal(transfer.url,'/stl-kit/download');
  assert.equal(transfer.opts.responseType,'arraybuffer');
  assert.equal(transfer.body.token,started.token);
  // Allow at least the file transfer time over a 0.5 Mbps connection.
  assert.ok(transfer.opts.timeout > payload.length * 8 / 500000 * 1000);
  assert.equal(state.saveUrl,'');
  assert.equal(state.readSession().signed,true);
  assert.equal(state.readSession().hold,true);
  assert.equal(state.lock.current,false);
  assert.equal(files.length,0);
  assert.doesNotMatch(JSON.stringify([...storage]),/temporary-proof|pay_Test/);
  assert.deepEqual(events,[['stl_order']]);
  state.API.post=post;
  await state.pay();
  await state.recheck();
  assert.equal(sdk.length,1);
  assert.deepEqual(calls.map(({url})=>url),['/stl-kit/order','/stl-kit/download']);
  assert.deepEqual(Object.keys(calls[1].body),['token']);
  assert.equal(calls[1].body.token,started.token);
  assert.equal(files.length,1);
  assert.deepEqual(events,[['stl_order'],['stl_delivered']]);
});

test('a blocked automatic ZIP save offers a local direct tap for 90 seconds without exposing the token',async()=>{
  const {state,calls,files,objects,timers,storage,events}=fixture();
  state.order={...order,paid:true};
  state.blockClick=true;
  await state.pay();
  assert.equal(files.length,0);
  assert.equal(objects.get(state.saveUrl).size,payload.length);
  assert.equal(objects.get(state.saveUrl).type,'application/zip');
  assert.ok(!state.saveUrl.includes(state.session.token));
  assert.ok(!JSON.stringify([...storage,events]).includes(state.saveUrl));
  assert.match(state.note,/Payment verified/);
  assert.doesNotMatch(state.note,/successfully saved/);
  let blocked=false;
  const tap={currentTarget:{href:state.saveUrl},preventDefault(){blocked=true;}};
  state.guardSave(tap);
  assert.equal(blocked,false);
  assert.equal(calls.length,2);
  const [{delay,fn}]=timers.values();
  assert.equal(delay,90000);
  fn();
  assert.equal(objects.size,0);
  assert.equal(state.saveUrl,'');
  state.guardSave(tap);
  assert.equal(blocked,true);
  assert.equal(calls.length,2);
  assert.match(source,/className="stl-kit-save" href=\{saveUrl\} download=\{ZIP_NAME\}/);
});

test('background timer delays, unmount and failed rechecks cannot retain stale ZIP links',async()=>{
  const {state,objects,timers}=fixture();
  state.order={...order,paid:true};
  await state.pay();
  const original=state.saveUrl;
  const [oldTimer]=timers.values();
  await state.recheck();
  assert.equal(objects.has(original),false);
  const next=state.saveUrl;
  oldTimer.fn();
  assert.equal(objects.has(next),true);
  state.zipLink.current.until=Date.now()-1;
  let denied=false;
  state.guardSave({currentTarget:{href:next},preventDefault(){denied=true;}});
  assert.equal(denied,true);
  assert.equal(objects.size,0);
  await state.recheck();
  assert.equal(objects.size,1);
  state.pending=true;
  await state.recheck();
  assert.equal(objects.size,0);
  assert.equal(timers.size,0);
  state.pending=false;
  await state.recheck();
  state.mounted.current=false;
  state.revokeZip(state.zipLink);
  assert.equal(objects.size,0);
  assert.equal(timers.size,0);
  assert.match(source,/mounted\.current = false; controller\.abort\(\); revokeZip\(zipLink\)/);
});

test('a changed licence before the first order permits fresh consent without a stale hold',async()=>{
  const {state,sdk}=fixture();
  state.changed=true;
  await state.pay();
  assert.equal(sdk.length,0);
  assert.equal(state.readSession(),null);
  assert.equal(state.accepted,false);
  assert.match(state.note,/licence has changed/);
});

test('an already paid order downloads without a popup, rejecting JSON and truncated responses', async()=>{
  const {state,sdk,files}=fixture();
  assert.equal(state.zipPayload({...zip,status:403}),null);
  assert.equal(state.zipPayload({...zip,headers:{'content-type':'application/json','content-length':'32'}}),null);
  assert.equal(state.zipPayload({...zip,data:new Uint8Array(32).buffer}),null);
  assert.equal(state.zipPayload({...zip,data:zip.data.slice(0,31)}),null);
  state.order={...order,paid:true};
  await state.pay();
  assert.equal(files.length,1);
  assert.equal(sdk.length,0);
});

// Set SNERA_TEST_KIT to the owner's private ZIP path for the cross-layer test.
// No archive, production credentials, network calls or real checkout are needed
// in regular CI. The fixture checks the supplied file with real SHA-256.
test('₹250 personal kit from browser through signed capture to the exact ZIP and refund denial', {
  skip: process.env.SNERA_TEST_KIT ? false : 'Requires the private kit via SNERA_TEST_KIT',
}, async()=>{
  const crypto=require('node:crypto');
  const {setup,digest}=require('./stl-kit-fixture.cjs');
  const server=setup();
  const {state,sdk,storage,events,files,objects,timers}=fixture();
  const requests=[];
  // Mirror Axios JSON and ArrayBuffer semantics without binding a port.
  state.API.post=async(url,body,options)=>{
    const route=url.slice('/stl-kit'.length);
    const res=await server.run(route,JSON.parse(JSON.stringify(body)));
    const headers=Object.fromEntries(Object.entries(res.headers).map(([k,v])=>[k.toLowerCase(),v]));
    let data=res.body;
    if(options?.responseType==='arraybuffer') {
      data=res.zip ? Uint8Array.from(res.zip).buffer : new TextEncoder().encode(JSON.stringify(data)).buffer;
    }
    requests.push({url,status:res.code,reason:res.body?.code,fields:Object.keys(body).sort(),headers});
    const response={status:res.code,headers,data};
    if(res.code>=400)throw {response};
    return response;
  };
  state.offer=JSON.parse(JSON.stringify((await server.run('/status')).body));
  assert.deepEqual(state.offer,{available:true,licence:'personal',price:250});
  state.canPay=vm.runInNewContext('offerReady(offer)',state);
  state.licence=state.offer.licence;
  state.accepted=false;
  await state.pay();
  assert.equal(server.created,0);
  state.accepted=true;
  await Promise.all([state.pay(),state.pay()]);
  assert.equal(server.created,1);
  assert.equal(sdk.length,1);
  assert.equal(sdk[0].amount,25000);
  assert.equal(sdk[0].currency,'INR');
  assert.equal(sdk[0].order_id,server.row.orderId);
  assert.equal(server.row.licence,'personal');
  const first=state.readSession();
  assert.equal(first.reference,server.row.reference);
  assert.equal(crypto.createHash('sha256').update(first.token).digest('hex'),server.row._id);

  // A failed UPI attempt may close without a dismissal callback.
  server.attempts=[{...server.payment,id:'pay_timeout',status:'failed',captured:false}];
  sdk[0]['payment.failed']({error:{reason:'payment_timed_out'}});
  state.session=state.readSession();
  await state.pay();
  assert.equal(sdk.length,1);
  await state.recheck();
  assert.equal(requests.at(-1).reason,'PAYMENT_REQUIRED');
  assert.equal(files.length,0);
  await state.pay();
  assert.equal(sdk.length,2);
  assert.equal(sdk[1].order_id,sdk[0].order_id);
  assert.equal(state.readSession().token,first.token);

  // A signed callback alone cannot release the ZIP before bank capture.
  const proof={razorpay_order_id:server.row.orderId,razorpay_payment_id:server.payment.id,
    razorpay_signature:crypto.createHmac('sha256',server.env.RAZORPAY_KEY_SECRET)
      .update([server.row.orderId,server.payment.id].join('|')).digest('hex')};
  Object.assign(server.payment,{status:'authorized',captured:false});
  server.attempts.push(server.payment);
  await sdk[1].handler({...proof,email:'never-forward@example.invalid'});
  assert.deepEqual(requests.at(-1).fields,[...Object.keys(proof),'token'].sort());
  assert.equal(requests.at(-1).reason,'PAYMENT_PENDING');
  assert.equal(server.row.status,'pending');
  assert.equal(state.readSession().hold,true);
  assert.equal(files.length,0);
  Object.assign(server.payment,{status:'captured',captured:true});
  const invalid=await server.run('/download',{token:first.token,...proof,razorpay_signature:'0'.repeat(64)});
  assert.equal(invalid.code,400);
  assert.equal(invalid.zip,undefined);
  assert.equal(server.row.status,'pending');

  // Recover using the same tab after capture, then verify the exact delivered bytes.
  state.session=state.readSession();
  await state.recheck();
  assert.equal(requests.at(-1).status,200);
  assert.deepEqual(requests.at(-1).fields,['token']);
  assert.equal(requests.at(-1).headers['content-type'],'application/zip');
  assert.match(requests.at(-1).headers['cache-control'],/private, no-store/);
  assert.equal(server.row.status,'paid');
  assert.equal(files.length,1);
  assert.equal(files[0].size,16755579);
  assert.equal(crypto.createHash('sha256').update(Buffer.from(await files[0].arrayBuffer())).digest('hex'),digest);
  assert.equal(objects.get(state.saveUrl),files[0]);
  assert.equal(state.readSession().delivered,true);
  assert.ok(!JSON.stringify([...storage]).includes(proof.razorpay_signature));
  assert.ok(!JSON.stringify([...storage]).includes('never-forward'));
  const other=await server.run('/download',{token:'c'.repeat(64)});
  assert.equal(other.code,404);
  assert.equal(other.zip,undefined);

  server.payment.amount_refunded=100;
  await state.recheck();
  assert.equal(requests.at(-1).reason,'REVIEW');
  assert.equal(state.saveUrl,'');
  assert.equal(objects.size,0);
  assert.equal(timers.size,0);
  assert.equal(files.length,1);
  assert.equal(server.created,1);
  assert.equal(sdk.length,2);
  assert.deepEqual(events,[['stl_order'],['stl_payment_failed'],['stl_delivered']]);
});
