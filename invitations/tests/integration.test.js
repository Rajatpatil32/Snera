'use strict';
const {test,before,after}=require('node:test');const assert=require('node:assert/strict');const crypto=require('node:crypto');const bcrypt=require('bcryptjs');const fs=require('node:fs/promises');const os=require('node:os');const path=require('node:path');const {MemoryDB}=require('./memory-db');
const {initialize,collection:c}=require('../server/db');const {createApp}=require('../server/app');const {verifyHmac,project,decodeData}=require('../server/validation');const {renderOne,webhookOne}=require('../server/worker');const {createOrder,markPaid}=require('../server/orders');const {renderOrder}=require('../server/renderer');const {execFileSync}=require('node:child_process');const seed=require('../server/catalog.json');
const secret='test-invite-only-secret';const hmac=x=>crypto.createHmac('sha256',secret).update(x).digest('hex');let db,server,url,config,alice,bob,admin,paidId,tmp;const payments=new Map;const subs=new Map;
const gateway={available:true,key:'rzp_test_fake',createOrder:async o=>({id:'order_'+o._id.replaceAll('-',''),amount:o.amount,currency:'INR'}),fetchPayment:async id=>payments.get(id),verifyOrder:(o,id,sig)=>verifyHmac(o.gatewayOrderId+'|'+id,sig,secret),verifyWebhook:(raw,sig)=>verifyHmac(raw,sig,secret),createSubscription:async(p,id)=>{const s={id:'sub_'+id.replaceAll('-',''),plan_id:p.gatewayPlan,status:'created'};subs.set(s.id,s);return s},fetchSubscription:async id=>subs.get(id),verifySubscription:(s,id,sig)=>verifyHmac(id+'|'+s.gatewaySubscriptionId,sig,secret),cancelSubscription:async id=>{const s=subs.get(id);return {...s,status:'cancelled'}}};
const validProject=t=>({id:'p-'+crypto.randomUUID(),templateId:t.id,names:'Aarav & Meera',headline:'Wedding',date:'2027-02-14',time:'18:00',venue:'Indore',hosts:'Together with our families',message:'Please join us',language:t.language,color:t.txt,format:'portrait',music:'grace',events:[{title:'Mehndi',when:'13 February',where:'Home'}]});
async function request(route,{method='GET',body,cookie,origin,raw,signature,eventId}={}){const headers={};if(body!==undefined||raw!==undefined)headers['Content-Type']='application/json';if(cookie)headers.Cookie=cookie;if(origin)headers.Origin=origin;if(signature)headers['x-razorpay-signature']=signature;if(eventId)headers['x-razorpay-event-id']=eventId;const res=await fetch(url+'/api/'+route,{method,headers,body:raw??(body!==undefined?JSON.stringify(body):undefined)});const str=await res.text();let json;try{json=JSON.parse(str)}catch{json=str}return {status:res.status,json,cookie:res.headers.get('set-cookie')?.split(';')[0],headers:res.headers}}
const post=(route,body,cookie)=>request(route,{method:'POST',body,cookie});
before(async()=>{tmp=await fs.mkdtemp(path.join(os.tmpdir(),'snera-inv-test-'));db=new MemoryDB;await initialize(db);await db.collection('admins').insertOne({_id:'admin1',adminId:'snera-admin',password:await bcrypt.hash('test-admin-password',4)});config={basePath:'/',secureCookie:false,publicOrigin:'https://snera.in',trustProxy:false,price:19900,plans:[{id:'starter-monthly',name:'Celebration',cycle:'monthly',limit:5,amount:39900,gatewayPlan:'plan_test'}],dataDir:tmp,maxAttempts:3,renderTimeout:300000,ffmpeg:'ffmpeg'};server=createApp(db,config,gateway).listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));url='http://127.0.0.1:'+server.address().port});
after(async()=>{await new Promise(r=>server.close(r));await fs.rm(tmp,{recursive:true,force:true})});
test('catalog seeds 73 entries across 57 categories; preserves active template records',async()=>{const r=await request('templates');assert.equal(r.status,200);assert.equal(r.json.templates.length,73);assert.equal(new Set(r.json.templates.map(t=>t.category)).size,57);await c(db,'templates').updateOne({id:seed[0].id},{$set:{active:false}});await initialize(db);assert.equal((await request('templates')).json.templates.length,72);await c(db,'templates').updateOne({id:seed[0].id},{$set:{active:true}})});
test('registration, authentication, authorization and origin protection',async()=>{let r=await post('auth/register',{name:'Alice',email:'alice@example.test',password:'very-secure-test-password'});assert.equal(r.status,201);alice=r.cookie;assert.match(r.headers.get('set-cookie'),/HttpOnly/);assert.equal((await post('auth/register',{name:'Bob',email:'bob@example.test',password:'very-secure-test-password'})).status,201);r=await post('auth/login',{email:'bob@example.test',password:'very-secure-test-password'});assert.equal(r.status,200);bob=r.cookie;assert.equal((await post('auth/login',{email:'bob@example.test',password:'bad-pass'})).status,401);assert.equal((await request('admin/dashboard',{cookie:alice})).status,403);assert.equal((await request('projects')).status,401);r=await post('auth/admin-login',{adminId:'snera-admin',password:'test-admin-password'});assert.equal(r.status,200);admin=r.cookie;assert.equal((await request('admin/dashboard',{cookie:admin})).status,200);assert.equal((await request('projects',{method:'POST',origin:'https://evil.invalid',body:validProject(seed[0]),cookie:alice})).status,403)});
let pid;
test('project persistence, media validation and cross-account access denial',async()=>{const p={...validProject(seed[0]),characterId:'roka'};const r=await post('projects',p,alice);assert.equal(r.json.project.characterId,'roka');assert.equal(r.status,200);pid=r.json.project.id;assert.equal((await request('projects/'+pid,{cookie:bob})).status,404);assert.equal((await request('projects/'+pid,{method:'DELETE',cookie:bob})).status,404);assert.equal((await request('projects/'+pid,{method:'DELETE',cookie:bob,body:{}})).status,404);const v=await request('projects/'+pid,{cookie:alice});assert.equal(v.json.project.venue,'Indore');assert.equal((await post('projects',{...p,date:'2027-02-30'},alice)).status,400);assert.equal((await post('projects',{...p,photo:'data:image/png;base64,PHNjcmlwdD4='},alice)).status,400)});
test('server price, IDOR, signature rejection, amount/capture checking, idempotent payment and worker',async()=>{const requestKey=crypto.randomUUID();const start=await post('orders',{projectId:pid,requestKey,amount:1},alice);assert.equal(start.status,200);let order=start.json.order;assert.equal(order.amount,19900);assert.equal(order.paymentStatus,'pending');const again=await post('orders',{projectId:pid,requestKey},alice);assert.equal(again.json.order._id,order._id);assert.equal((await request('orders/'+order._id,{cookie:bob})).status,404);assert.equal((await request('orders/'+order._id+'/download',{cookie:alice})).status,404);
const x={razorpay_order_id:order.gatewayOrderId,razorpay_payment_id:'pay_test1',razorpay_signature:'0'.repeat(64)};assert.equal((await post('orders/'+order._id+'/verify',x,alice)).status,400);x.razorpay_signature=hmac(order.gatewayOrderId+'|pay_test1');
payments.set('pay_test1',{id:'pay_test1',order_id:order.gatewayOrderId,status:'authorized',captured:false,currency:'INR',amount:19900});assert.equal((await post('orders/'+order._id+'/verify',x,alice)).status,409);
payments.set('pay_test1',{...payments.get('pay_test1'),status:'captured',captured:true,amount:100});assert.equal((await post('orders/'+order._id+'/verify',x,alice)).status,409);
payments.set('pay_test1',{...payments.get('pay_test1'),amount:19900});const ok=await post('orders/'+order._id+'/verify',x,alice);assert.equal(ok.status,200);assert.equal(ok.json.order.renderStatus,'queued');paidId=order._id;assert.equal((await post('orders/'+order._id+'/verify',x,alice)).status,200);
let n=0;const work=async()=>{n++;
await fs.mkdir(path.join(tmp,'renders'),{recursive:true});
await fs.writeFile(path.join(tmp,'renders',paidId+'.mp4'),'private mp4');
await new Promise(r=>setTimeout(r,20));return{bytes:12000,width:720,height:1280,duration:12}};await Promise.all([renderOne(db,config,work),renderOne(db,config,work)]);assert.equal(n,1);assert.equal((await request('orders/'+order._id,{cookie:alice})).json.order.renderStatus,'ready');const route='orders/'+paidId+'/download';
assert.equal((await request(route,{cookie:bob})).status,404);
assert.equal((await request(route)).status,401);
const owner=await request(route,{cookie:alice});
assert.equal(owner.status,200);assert.equal(owner.json,'private mp4');
assert.match(owner.headers.get('cache-control'),/private.*no-store/);
assert.equal((await fetch(url+'/renders/'+paidId+'.mp4')).status,404)});
test('signed webhook duplicate, unrelated merchant event ignored and refund revokes download',async()=>{const original=await c(db,'orders').findOne({_id:paidId});const raw=Buffer.from(JSON.stringify({event:'payment.captured',payload:{payment:{entity:{id:'pay_test1',order_id:original.gatewayOrderId}}}}));assert.equal((await request('webhooks/razorpay',{method:'POST',raw,signature:'x'})).status,401);for(let i=0;i<2;i++)assert.equal((await request('webhooks/razorpay',{method:'POST',raw,signature:hmac(raw),eventId:'evt-1'})).status,200);assert.equal(await c(db,'webhooks').countDocuments(),1);await webhookOne(db,gateway);assert.equal((await c(db,'webhooks').findOne({_id:'evt-1'})).status,'processed');const unrelated=Buffer.from(JSON.stringify({event:'payment.captured',payload:{payment:{entity:{id:'pay_other',order_id:'order_physical'}}}}));await request('webhooks/razorpay',{method:'POST',raw:unrelated,signature:hmac(unrelated),eventId:'evt-physical'});assert.equal(await c(db,'webhooks').countDocuments(),1);payments.set('pay_test1',{...payments.get('pay_test1'),amount_refunded:19900});const refund=Buffer.from(JSON.stringify({event:'refund.processed',payload:{refund:{entity:{payment_id:'pay_test1'}}}}));assert.equal((await request('webhooks/razorpay',{method:'POST',raw:refund,signature:hmac(refund),eventId:'evt-refund'})).status,200);await webhookOne(db,gateway);assert.equal((await c(db,'orders').findOne({_id:paidId})).paymentStatus,'refunded');assert.equal((await request('orders/'+paidId+'/download',{cookie:alice})).status,404)});
test('subscription authorization is not paid access; captured charge unlocks quota',async()=>{const s=await post('subscriptions',{planId:'starter-monthly'},alice);assert.equal(s.status,200);const sub=s.json.subscription;const p='pay_sub1';const verified=await post('subscriptions/'+sub._id+'/verify',{razorpay_subscription_id:sub.gatewaySubscriptionId,razorpay_payment_id:p,razorpay_signature:hmac(p+'|'+sub.gatewaySubscriptionId)},alice);assert.equal(verified.status,200);assert.equal((await c(db,'subscriptions').findOne({_id:sub._id})).paidThrough,undefined);subs.set(sub.gatewaySubscriptionId,{...subs.get(sub.gatewaySubscriptionId),status:'active',current_end:Math.floor(Date.now()/1000)+86400});payments.set(p,{id:p,status:'captured',captured:true,currency:'INR',amount:39900});const raw=Buffer.from(JSON.stringify({event:'subscription.charged',payload:{subscription:{entity:{id:sub.gatewaySubscriptionId}},payment:{entity:{id:p}}}}));await request('webhooks/razorpay',{method:'POST',raw,signature:hmac(raw),eventId:'sub-evt'});await webhookOne(db,gateway);const current=await c(db,'subscriptions').findOne({_id:sub._id});assert.ok(current.paidThrough>new Date());const r=await post('orders',{projectId:pid,requestKey:crypto.randomUUID()},alice);assert.equal(r.json.order.paymentStatus,'included');assert.equal(r.json.order.amount,0)});
test('admin changes templates; customer cannot edit; paid order render retries scoped',async()=>{const t={id:'sample-test',name:'Sample',names:'Name',category:'Test',art:'royal',language:'English',style:'Classic',active:true};assert.equal((await post('admin/templates',t,alice)).status,403);assert.equal((await post('admin/templates',t,admin)).status,201);assert.equal((await request('admin/templates/sample-test',{method:'PUT',body:{active:false},cookie:admin})).status,200);assert.equal((await request('templates')).json.templates.some(x=>x.id==='sample-test'),false);assert.equal((await post('admin/orders/'+paidId+'/retry',{},admin)).status,409)});
test('actual FFmpeg renders illustrated 36-second H.264/AAC MP4 and Unicode details',async()=>{const t=seed.find(x=>x.id==='gujarati-ganesh');const data={...validProject(t),characterImages:['data:image/webp;base64,'+(await require('sharp')(path.join(__dirname,'..','public','assets','pose0.webp')).extract({left:1,top:1,width:360,height:360}).webp().toBuffer()).toString('base64')],names:'ધ્રુવ અને નિશી',venue:'ઇન્દોર',music:'grace'};const out=await renderOrder({_id:'real-render-test',snapshot:{template:t,data}},config);assert.equal(out.duration,36);assert.equal(out.width,720);assert.equal(out.height,1280);const file=path.join(tmp,'renders','real-render-test.mp4');const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=codec_name,width,height,nb_frames','-show_entries','format=duration','-of','json',file]).toString());assert.ok(info.streams.some(x=>x.codec_name==='h264'&&x.width===720&&x.height===1280&&Number(x.nb_frames)===1080));assert.ok(info.streams.some(x=>x.codec_name==='aac'));assert.ok(Math.abs(Number(info.format.duration)-36)<.1)});

test('all 73 character choices retain the event sequence and use valid poses',()=>{
 const {scenePlan}=require('../server/scenes');
 const t=seed[0],p=validProject(t);
 for(const art of seed){
  const data=project({...p,characterId:art.id},t);
  const plan=scenePlan(t,data),source=scenePlan(art,p)[0];
  assert.deepEqual(plan.map(x=>x.bg),scenePlan(t,p).map(x=>x.bg));
  assert.ok(plan.every(x=>x.book===source.book&&x.column===source.column));
 }
 assert.throws(()=>project({...p,characterId:'../private'},t),/Invalid character/);
});
test('private character uploads persist without exposing images in project lists',async()=>{
 const image='data:image/webp;base64,'+(await require('sharp')({create:{width:50,height:100,channels:4,background:'#31ac85'}}).webp().toBuffer()).toString('base64');
 const draft={...validProject(seed[0]),characterImages:[image,image,image]};
 const saved=await post('projects',draft,alice);
 assert.equal(saved.status,200);
 const route='projects/'+saved.json.project.id;
 assert.deepEqual((await request(route,{cookie:alice})).json.project.characterImages,draft.characterImages);
 assert.equal((await request(route,{cookie:bob})).status,404);
 assert.equal((await post('projects',{...draft,characterImages:[...draft.characterImages,image]},alice)).status,400);
 assert.equal((await post('projects',{...draft,characterImages:['not-image']},alice)).status,400);
});
test('Bollywood discovery returns India chart links only',()=>{
 const track={kind:'songs',genres:[{genreId:'1263'}],name:'Track',artistName:'Artist',url:'https://music.apple.com/in/album/song/1'};
 const {songs}=require('../server/chart').parseChart({feed:{country:'in',updated:'2026-01-01',results:[{...track,genres:[]},track,{...track,url:'https://invalid.example'}]}});
 assert.equal(songs.length,1);assert.equal(songs[0].rank,2);
});

test('wedding pricing, quote approvals, capture, guest replies, mail and revocation',async()=>{
 const data={one:'Aarav',two:'Meera',date:'2027-02-14',time:'18:00',city:'Udaipur',venue:'City Palace',family1:'A',family2:'B',story:'Test',closing:'Love',haldi:'10 AM',mehndi:'2 PM',sangeet:'8 PM',deadline:'February 1'};
 const get=(route,cookie)=>request('weddings/'+route,{cookie});
 const save=(route,body,cookie=alice)=>post('weddings'+route,body,cookie);
 for(const plan of ['basic','premium','custom'])assert.equal((await save('',{plan,data,brief:'Test'})).status,400);
 const result=await save('',{plan:'website',data,amount:1});
 assert.equal(result.status,200);
 assert.equal(result.json.amount,1599);
 const original=await c(db,'orders').findOne({_id:result.json.id});
 assert.equal(original.amount,159900);
 assert.equal(original.templateName,'Royal Udaipur website');
 assert.equal((await save('/mine/'+original._id,{revision:1,data:require('../public/wedding/themes').noor.sample})).status,400);
 for(const plan of ['basic','premium','custom']){
 // Retired plans cannot be purchased. Prior drafts and custom quotes still work.
 const id=crypto.randomUUID(),amount={basic:499,premium:999,custom:1999}[plan];
 await c(db,'orders').insertOne({...original,_id:id,plan,amount:amount*100,
  paymentStatus:plan==='custom'?'requested':'draft',snapshot:{data,token:crypto.randomUUID()}});
 assert.equal((await get('mine/'+id,bob)).status,404);
 const token=(await get('mine/'+id,alice)).json.token;
 assert.equal((await get('guest/'+token)).status,404);
 if(plan==='custom'){
 assert.equal((await save('/pay/'+id,{})).status,409);
 const q={action:'quote',revision:1,amount:2550};
 assert.equal((await save('/mine/'+id,q)).status,400);
 assert.equal((await save('/manage/'+id,q,admin)).status,200);
 }
 const pay=await save('/pay/'+id,{amount:1});
 assert.equal(pay.status,200,JSON.stringify(pay.json));
 assert.equal(pay.json.amount,plan==='custom'?255000:amount*100);
 const oid=pay.json.order_id,pid='pay_'+plan;
 payments.set(pid,{id:pid,order_id:oid,amount:pay.json.amount,currency:'INR',captured:true,status:'captured'});
 const verify={razorpay_order_id:oid,razorpay_payment_id:pid,razorpay_signature:hmac(oid+'|'+pid)};
 assert.equal((await post('orders/'+id+'/verify',verify,alice)).status,200);
 assert.equal((await get('guest/'+token)).json.one,'Aarav');
 for(const attending of [false,true])assert.equal((await save('/guest/'+token,{name:'Dev',attending,key:'reply-123'},null)).status,200);
 const detail=(await get('mine/'+id,alice)).json;
 assert.equal(detail.replies.length,1);assert.equal(detail.replies[0].attending,true);
 const sent=[];
 for(let i=0;i<5&&!sent.some(s=>s.subject.includes('website'));i++)await require('../server/delivery').deliverOne(db,{send:async x=>sent.push(x)});
 assert.ok(sent.some(s=>s.text.includes('weddings.html#orders')));
 assert.equal((await save('/mine/'+id,{action:'visibility',visible:false,revision:detail.revision})).status,200);
 assert.equal((await get('guest/'+token)).status,404);
 await c(db,'orders').updateOne({_id:id},{$set:{paymentStatus:'refunded',visible:true}});
 assert.equal((await get('guest/'+token)).status,404);
 }
});

test('all four designs survive checkout, guest edits and access controls',async()=>{
 const themes=require('../public/wedding/themes');
 assert.equal(Object.keys(themes).length,4);
 const req=(route,cookie)=>request('weddings/'+route,{cookie});
 for(const [theme,{sample,title}] of Object.entries(themes)){
  const created=await post('weddings',{plan:'website',data:sample,amount:1},alice);
  assert.equal(created.status,200,JSON.stringify(created.json));
  const {id,templateName}=created.json;
  assert.equal(templateName,title+' website');
  const {token,data}= (await req('mine/'+id,alice)).json;
  assert.deepEqual(data,sample);
  assert.equal((await req('guest/'+token)).status,404);
  const pay=await post('weddings/pay/'+id,{},alice);
  assert.equal(pay.json.amount,159900);
  const oid=pay.json.order_id,pid='pay_'+theme.replaceAll('-','');
  payments.set(pid,{id:pid,order_id:oid,amount:159900,currency:'INR',captured:true,status:'captured'});
  assert.equal((await post('orders/'+id+'/verify',{razorpay_order_id:oid,razorpay_payment_id:pid,razorpay_signature:hmac(oid+'|'+pid)},alice)).status,200);
  assert.deepEqual((await req('guest/'+token)).json,data);
  const {revision}=(await req('mine/'+id,alice)).json;
  const body={revision,data:{...data,one:'Edited'}};
  const edit=cookie=>post('weddings/mine/'+id,body,cookie);
  assert.equal((await edit(bob)).status,404);
  assert.equal((await edit(alice)).status,200);
  assert.equal((await edit(alice)).status,409);
  assert.equal((await req('guest/'+token)).json.one,'Edited');
  assert.equal((await post('weddings/guest/'+token,{name:'Guest',attending:true,key:crypto.randomUUID()})).status,200);
  assert.equal((await req('manage/'+id,admin)).json.replies.length,1);
 }
});
