'use strict';
require('./bootstrap');const crypto=require('node:crypto');const config=require('./config');const {connect,initialize,collection:c,disconnect}=require('./db');const {gateway}=require('./payment');const {processWebhook}=require('./orders');const {renderOrder}=require('./renderer');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function renderOne(db,config,renderer=renderOrder){
 const col=c(db,'orders'),now=new Date(),token=crypto.randomUUID(),leaseUntil=new Date(+now+config.renderTimeout+90000);
 // Final-attempt crash must transition to failed, not get stuck forever.
 await col.updateMany({renderStatus:'rendering',leaseUntil:{$lt:now},attempts:{$gte:config.maxAttempts}},{$set:{renderStatus:'failed',lastError:'Render worker lease expired',updatedAt:now},$unset:{leaseToken:'',leaseUntil:''}});
 const order=await col.findOneAndUpdate({paymentStatus:{$in:['paid','included']},attempts:{$lt:config.maxAttempts},$or:[{renderStatus:'queued',nextRunAt:{$lte:now}},{renderStatus:'rendering',leaseUntil:{$lt:now}}]},{$set:{renderStatus:'rendering',leaseToken:token,leaseUntil,updatedAt:now},$inc:{attempts:1}},{returnDocument:'after',sort:{createdAt:1}});
 if(!order)return false;
 try{const result=await renderer(order,config);await col.updateOne({_id:order._id,leaseToken:token,paymentStatus:{$in:['paid','included']}},{$set:{renderStatus:'ready',renderMeta:result,noticeStatus:'pending',noticeDue:new Date(),noticeAttempts:0,updatedAt:new Date()},$unset:{leaseToken:'',leaseUntil:'',lastError:''}})}
 catch(e){const failed=order.attempts>=config.maxAttempts;await col.updateOne({_id:order._id,leaseToken:token},{$set:{renderStatus:failed?'failed':'queued',lastError:'Rendering failed',nextRunAt:new Date(Date.now()+Math.min(120000,10000*order.attempts)),updatedAt:new Date()},$unset:{leaseToken:'',leaseUntil:''}})}
 return true;
}
async function webhookOne(db,g){const col=c(db,'webhooks'),now=new Date(),token=crypto.randomUUID();await col.updateMany({status:'processing',leaseUntil:{$lt:now},attempts:{$gte:10}},{$set:{status:'failed',updatedAt:now},$unset:{leaseToken:'',leaseUntil:''}});const event=await col.findOneAndUpdate({attempts:{$lt:10},$or:[{status:'pending',nextRunAt:{$lte:now}},{status:'processing',leaseUntil:{$lt:now}}]},{$set:{status:'processing',leaseToken:token,leaseUntil:new Date(+now+120000)},$inc:{attempts:1}},{returnDocument:'after',sort:{createdAt:1}});if(!event)return false;try{await processWebhook(db,g,event);await col.updateOne({_id:event._id,leaseToken:token},{$set:{status:'processed',processedAt:new Date()},$unset:{leaseToken:'',leaseUntil:''}})}catch(e){await col.updateOne({_id:event._id,leaseToken:token},{$set:{status:event.attempts>=10?'failed':'pending',nextRunAt:new Date(Date.now()+Math.min(600000,5000*2**event.attempts)),error:'Verification or processing failed'},$unset:{leaseToken:'',leaseUntil:''}})}return true}
async function main(){const db=await connect();await initialize(db);const g=gateway(config);
 const {mailer,deliverOne}=require('./delivery');
 const mail=mailer();
 if(!mail)console.warn('Invitation email waiting for mail configuration');
 let running=true;process.on('SIGTERM',()=>{running=false});process.on('SIGINT',()=>{running=false});console.log('SNERA invitation render worker started');while(running){let did=false;try{for(let i=0;i<8;i++){if(!await webhookOne(db,g))break;did=true}did=await renderOne(db,config)||did;
 if(running)did=await deliverOne(db,mail)||did}catch(e){console.error('Worker operation failed:',e.name);await sleep(5000)}if(!did)await sleep(1200)}await disconnect()}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exit(1)});
module.exports={renderOne,webhookOne};
