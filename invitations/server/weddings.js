'use strict';
const {randomUUID}=require('node:crypto');
const {collection}=require('./db');
const {reqId,error,safeText}=require('./validation');
const themes=require('../public/wedding/themes');
const label=data=>(themes[data.theme]?.title||'Royal Udaipur')+' website';
// Each product has its own price in paise. Existing orders retain their agreed total.
const prices=Object.freeze({
 royal:159900,
 'desert-rose':159900,
 'lotus-morning':159900,
 noor:159900,
 'salt-and-silk':159900
});
function check(ok,msg='Invalid wedding details',status=400){if(!ok)throw error(status,msg)}
async function details(input,plan){
 const theme=input?.theme??'royal';
 check(typeof theme==='string'&&(theme==='royal'||Object.hasOwn(themes,theme)),'Unknown wedding design');
 const data={theme};
 const schedule=theme==='royal'?{haldi:45,mehndi:45,sangeet:45}:{};
 if(theme!=='royal')for(let i=0;i<3;i++){
  schedule['event'+i]=40;schedule['when'+i]=45;
  data['note'+i]=safeText(input['note'+i],110);
 }
 for(const [k,max] of Object.entries({one:18,two:18,date:10,time:5,city:35,venue:85,family1:70,family2:70,story:350,closing:80,...schedule,deadline:45})){
  data[k]=safeText(input?.[k],max);check(data[k],'Enter '+k);
 }
 check(/^\d{4}-\d\d-\d\d$/.test(data.date)&&Number.isFinite(Date.parse(data.date))&&new Date(data.date).toISOString().startsWith(data.date)&&/^([01]\d|2[0-3]):[0-5]\d$/.test(data.time),'Check date and time');
 data.photos={};
 for(const [slot,src] of Object.entries(input.photos||{})){
  check(/^[0-5]$/.test(slot)&&(plan!=='basic'||slot==='0')&&typeof src==='string'&&/^data:image\/jpeg;base64,/.test(src)&&src.length<600000,'Invalid photo or plan');
  try{
   const image=await require('sharp')(Buffer.from(src.split(',')[1],'base64'),{limitInputPixels:5000000}).resize(900,900,{fit:'inside',withoutEnlargement:true}).jpeg().toBuffer();
   data.photos[slot]='data:image/jpeg;base64,'+image.toString('base64');
  }catch{throw error(400,'Cannot read photo')}
 }
 if(input.audio){
  check(plan!=='basic'&&typeof input.audio==='string'&&input.audio.length<4200000&&/^data:audio\/mpeg;base64,[A-Za-z0-9+/]+=*$/.test(input.audio),'Invalid MP3 or plan');
  const buf=Buffer.from(input.audio.split(',')[1],'base64');
  check(buf.toString('ascii',0,3)==='ID3'||(buf[0]===255&&(buf[1]&224)===224),'Invalid MP3');
  data.audio=input.audio;
 }
 return data;
}
function mount(app,{db,customer,admin,gateway,wrap,rateLimit}){
 const orders=collection(db,'orders'),responses=collection(db,'wedding_rsvps'),base='/api/weddings',kind='website';
 const access=(r,staff)=>({kind,...staff?{}:{ownerId:r.user.id}});
 async function get(r,staff){
  const row=await orders.findOne({...access(r,staff),_id:reqId(r.params.id)});
  check(row,'Website unavailable',404);return row;
 }
 const view=r=>({id:r._id,templateName:r.templateName,name:r.name,plan:r.plan,amount:r.amount/100,status:r.paymentStatus,visible:r.visible,mail:r.noticeStatus,brief:r.brief,revision:r.revision});
 for(const staff of [false,true]){
  const root=staff?base+'/manage':base+'/mine',auth=staff?admin:customer;
  app.get(root,auth,wrap(async(r,res)=>{
   const page=Math.max(0,parseInt(r.query.page)||0);
   const cursor=orders.find(access(r,staff),{projection:{snapshot:0}}).sort({updatedAt:-1});
   if(page)cursor.skip(page*30);
   res.json((await cursor.limit(30).toArray()).map(view));
  }));
  app.get(root+'/:id',auth,wrap(async(r,res)=>{
   const row=await get(r,staff);
   res.json({...view(row),...row.snapshot,replies:await responses.find({site:row._id}).sort({at:-1}).limit(1000).toArray()});
  }));
  app.post(root+'/:id',auth,rateLimit(20),wrap(async(r,res)=>{
   const row=await get(r,staff),b=r.body,set={updatedAt:new Date()};
   check(b.revision===row.revision,'Refresh to load the latest changes',409);
   if(b.action==='quote'){
    check(staff&&row.paymentStatus==='requested'&&Number.isInteger(b.amount)&&b.amount>=1999&&b.amount<=100000,'Review the custom price');
    set.amount=b.amount*100;set.paymentStatus='quoted';
   }else if(b.action==='visibility'){
    check(row.paymentStatus==='paid'&&typeof b.visible==='boolean');set.visible=b.visible;
   }else if(b.action==='resend'){
    check(row.paymentStatus==='paid'&&row.noticeStatus==='failed');Object.assign(set,{noticeStatus:'pending',noticeDue:new Date(),noticeAttempts:0});
   }else{
    check(['draft','requested','quoted','pending','paid'].includes(row.paymentStatus),'Cannot edit this order');
    const data=await details(b.data,row.plan);
    check(data.theme===(row.snapshot.data.theme||'royal'),'Start a new website to change designs');
    set.templateName=label(data);set.snapshot={...row.snapshot,data};set.name=data.one+' & '+data.two;
   }
   const changed=await orders.findOneAndUpdate({_id:row._id,revision:row.revision,paymentStatus:row.paymentStatus},{$set:set,$inc:{revision:1}},{returnDocument:'after'});
   check(changed,'Refresh to load the latest changes',409);res.json(view(changed));
  }));
 }
 app.post(base,customer,rateLimit(8),wrap(async(r,res)=>{
  check(r.body.plan==='website','Refresh the page to use the current wedding checkout');
  const plan='website',data=await details(r.body.data,plan);
  check(Object.hasOwn(prices,data.theme),'Unavailable design');
  const now=new Date(),row={
   kind,_id:randomUUID(),ownerId:r.user.id,plan,name:data.one+' & '+data.two,
   templateName:label(data),amount:prices[data.theme],currency:'INR',paymentStatus:'draft',
   renderStatus:'website',snapshot:{data,token:randomUUID()},visible:false,
   revision:1,createdAt:now,updatedAt:now
  };
  await orders.insertOne(row);res.json(view(row));
 }));
 app.post(base+'/pay/:id',customer,rateLimit(8),wrap(async(r,res)=>{
  check(gateway.available,'Checkout unavailable',503);
  let row=await get(r,false);
  if(row.paymentStatus!=='pending'){
   check(['draft','quoted'].includes(row.paymentStatus),'Awaiting approval or already paid',409);
   const claim={_id:row._id,paymentStatus:row.paymentStatus,revision:row.revision};
   const ticket=randomUUID(),now=new Date();
   const locked=await orders.findOneAndUpdate({...claim,$or:[{busy:{$exists:false}},{busy:{$lt:now}}]},{$set:{ticket,busy:new Date(+now+120000)}});
   check(locked,'Checkout in progress',409);
   try{
    const remote=await gateway.createOrder(row);
    check(remote?.id&&remote.amount===row.amount&&remote.currency==='INR','Gateway mismatch',502);
    row=await orders.findOneAndUpdate({...claim,ticket},{$set:{gatewayOrderId:remote.id,paymentStatus:'pending'},$unset:{ticket:'',busy:''}},{returnDocument:'after'});
    check(row,'Refresh and retry',409);
   }finally{await orders.updateOne({ticket},{$unset:{ticket:'',busy:''}})}
  }
  res.json({key:gateway.key,amount:row.amount,order_id:row.gatewayOrderId,currency:'INR'});
 }));
 async function live(r){
  const row=await orders.findOne({kind,'snapshot.token':reqId(r.params.token),paymentStatus:'paid',visible:true});
  check(row,'Invitation unavailable',404);return row;
 }
 app.get(base+'/guest/:token',wrap(async(r,res)=>res.json((await live(r)).snapshot.data)));
 app.post(base+'/guest/:token',rateLimit(10),wrap(async(r,res)=>{
  const row=await live(r),name=safeText(r.body.name,70),attending=r.body.attending;
  check(name&&typeof attending==='boolean','Enter your name');
  const key=reqId(r.body.key);
  await responses.updateOne({site:row._id,key},{$set:{name,attending,at:new Date()}},{upsert:true});
  res.json({ok:true});
 }));
}
module.exports={mount,details};
