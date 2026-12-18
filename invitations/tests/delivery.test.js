'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {MemoryDB}=require('./memory-db');
const {collection}=require('../server/db');
const {renderOne}=require('../server/worker');
const {deliverOne,mailer}=require('../server/delivery');
test('Ready email is private, retries separately and skips refunds and old orders',async()=>{
 const db=new MemoryDB(),orders=collection(db,'orders'),sent=[];
 await collection(db,'users').insertOne({_id:'u',email:'buyer@example.org'});
 await orders.insertOne({_id:'old',ownerId:'u',paymentStatus:'paid',renderStatus:'ready'});
 for(const status of ['paid','included']){
  await orders.insertOne({_id:status,ownerId:'u',paymentStatus:status,renderStatus:'queued',attempts:0,nextRunAt:new Date(0)});
  await renderOne(db,{renderTimeout:10000,maxAttempts:3},async()=>({}));
  await deliverOne(db,{send:async()=>{throw Error('offline')}});
  const order=await orders.findOne({_id:status});
  assert.equal(order.renderStatus,'ready');assert.equal(order.noticeStatus,'pending');
  await orders.updateOne({_id:status},{$set:{noticeDue:new Date(0)}});
  const mail={send:m=>sent.push(m)};
  await Promise.all([deliverOne(db,mail),deliverOne(db,mail)]);
  assert.equal((await orders.findOne({_id:status})).noticeStatus,'sent');
 }
 await orders.insertOne({_id:'refund',ownerId:'u',paymentStatus:'refunded',renderStatus:'ready',noticeStatus:'pending',noticeDue:new Date(0)});
 assert.equal(await deliverOne(db,{send:m=>sent.push(m)}),false);
 assert.equal(sent.length,2);
 assert.equal(sent[0].to,'buyer@example.org');assert.match(sent[0].html,/index.html#orders/);
 assert.doesNotMatch(sent[0].html,/\.mp4|token=|api\//);
});
test('Brevo uses only the intended recipient',async()=>{
 let payload;
 const provider=mailer({BREVO_API_KEY:'fake',EMAIL_FROM:'shop@example.org'},async(url,opts)=>{
  payload=JSON.parse(opts.body);return {ok:true,json:()=>({})};
 });
 await provider.send({to:'buyer@example.org'});
 assert.deepEqual(payload.to,[{email:'buyer@example.org'}]);
 assert.equal(mailer({}),null);
});

test('explicit store mailbox uses verified TLS settings and does not use Brevo',async t=>{
 const env={INVITES_DELIVERY_PROVIDER:'store-mailbox',BREVO_API_KEY:'unused',EMAIL_FROM:'other@example.org',MAILBOX_ADDRESS:'contact@example.org'};
 assert.equal(mailer(env),null);
 env.MAILBOX_PASSWORD='fixture';
 let options,sent;
 t.mock.method(require('nodemailer'),'createTransport',opts=>{
   options=opts;
   return {verify:async()=>true,sendMail:async msg=>{sent=msg}};
 });
 const provider=mailer(env);
 assert.ok(await provider.verify());
 await provider.send({to:'buyer@example.org',subject:'Ready'});
 assert.equal(options.host,'smtpout.secureserver.net');
 assert.equal(options.port,465);assert.equal(options.secure,true);
 assert.equal(options.auth.user,env.MAILBOX_ADDRESS);
 assert.equal(sent.from,env.MAILBOX_ADDRESS);assert.equal(sent.to.address,'buyer@example.org');
 assert.equal(env.INVITES_SMTP_PASSWORD,undefined);
});
