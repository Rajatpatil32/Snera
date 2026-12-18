'use strict';
require('../server/bootstrap');
const config=require('../server/config');
const {connect,disconnect,collection}=require('../server/db');
const {mailer}=require('../server/delivery');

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
 step='Live Razorpay authentication';
 const auth='Basic '+Buffer.from(config.keyId+':'+config.keySecret).toString('base64');
 const response=await fetch('https://api.razorpay.com/v1/orders?count=1',{
  method:'GET',headers:{Authorization:auth},redirect:'error',signal:AbortSignal.timeout(15000)
 });
 step+=' HTTP '+response.status;
 await response.body?.cancel();
 assert.equal(response.status,200);
 console.log('PASS Live Razorpay authentication. No order or charge created.');

}
run().catch(()=>{console.error('STOP:',step);process.exitCode=1});
