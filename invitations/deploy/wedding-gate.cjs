'use strict';
require('../server/bootstrap');
const config=require('../server/config');
const {connect,disconnect,collection}=require('../server/db');
const {mailer}=require('../server/delivery');
const fs=require('node:fs');
const assert=require('node:assert/strict');
let step;
async function run(){
 step='Production settings';
 assert.equal(config.publicOrigin,'https://snera.in');
 assert.equal(config.basePath,'/invitations/');
 assert.ok(config.enableCheckout&&config.keyId?.startsWith('rzp_live_')&&config.webhookSecret&&config.keySecret);
 assert.equal(process.env.INVITES_DELIVERY_PROVIDER,'store-mailbox');
 const health=await fetch('http://127.0.0.1:5201/api/health',{signal:AbortSignal.timeout(5000)});
 assert.equal((await health.json()).checkoutEnabled,true);
 step='SNERA MongoDB';
 const db=await connect();
 try{
  assert.ok(await db.collection('products').findOne({},{projection:{_id:1}}));
  assert.ok(await collection(db,'templates').findOne({active:true},{projection:{_id:1}}));
  assert.equal(await collection(db,'orders').countDocuments({renderStatus:'rendering'}),0,'Render active');
 } finally {await disconnect()}
 console.log('PASS Existing SNERA database and checkout');
 step='Invitation mailbox';
 await mailer().verify();
 console.log('PASS Invitation SMTP authentication');
 step='Sandbox configuration (test keys only)';
 const raw=fs.readFileSync(process.env.CREDENTIALS_DIRECTORY+'/sandbox.env','utf8');
 const env=require('node:util').parseEnv(raw);
 const pair=[['RAZORPAY_KEY_ID','RAZORPAY_KEY_SECRET'],['RAZORPAY_TEST_KEY_ID','RAZORPAY_TEST_KEY_SECRET'],['RAZORPAY_KEY_ID_TEST','RAZORPAY_KEY_SECRET_TEST'],['RZP_TEST_KEY_ID','RZP_TEST_KEY_SECRET']].find(([k,s])=>env[k]?.startsWith('rzp_test_')&&env[s]);
 assert.ok(pair);
 const key=env[pair[0]],secret=env[pair[1]];
 assert.notEqual(secret,config.keySecret);
 const auth='Basic '+Buffer.from(key+':'+secret).toString('base64');
 const opts={headers:{Authorization:auth,'Content-Type':'application/json'},redirect:'error'};
 step='Razorpay sandbox order creation';
 const result=await fetch('https://api.razorpay.com/v1/orders',{...opts,method:'POST',signal:AbortSignal.timeout(15000),
 body:JSON.stringify({amount:49900,currency:'INR',receipt:'wed_qa_'+Date.now()})});
 step+=' HTTP '+result.status;
 assert.ok(result.ok);
 const order=await result.json();
 assert.match(order.id,/^order_[a-zA-Z0-9]+$/);
 step='Read back sandbox order';
 const read=await fetch('https://api.razorpay.com/v1/orders/'+order.id,{...opts,signal:AbortSignal.timeout(15000)});
 assert.ok(read.ok);
 const saved=await read.json();
 assert.equal(saved.id,order.id);assert.equal(saved.currency,'INR');assert.equal(saved.amount,49900);assert.equal(saved.amount_paid,0);
 console.log('PASS Razorpay test order created and read back. Nothing paid.');
}
run().catch(()=>{console.error('STOP:',step);process.exitCode=1});
