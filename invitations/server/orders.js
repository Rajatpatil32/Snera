'use strict';
const {collection:c}=require('./db');const {error,reqId,digest}=require('./validation');const {capturedMatches,subscriptionChargeMatches}=require('./payment');
const uuid=()=>require('node:crypto').randomUUID();
const STORE_PRODUCT_SLUG='personalized-video-invitation';
async function storePrice(db,config){const p=await db.collection('products').findOne({slug:STORE_PRODUCT_SLUG,productType:'digital-invitation',isActive:true},{projection:{price:1}});const paise=Math.round(Number(p?.price)*100);return Number.isSafeInteger(paise)&&paise>=100&&paise<=10000000?paise:config.price}
const viewOrder=o=>({_id:o._id,projectId:o.projectId,name:o.name,templateName:o.templateName,amount:o.amount,currency:'INR',paymentStatus:o.paymentStatus,renderStatus:o.renderStatus,gatewayOrderId:o.paymentStatus==='pending'?o.gatewayOrderId:undefined,createdAt:o.createdAt,updatedAt:o.updatedAt,attempts:o.attempts||0,downloadReady:o.renderStatus==='ready'&&['paid','included'].includes(o.paymentStatus)});
const viewSub=s=>({_id:s._id,planId:s.planId,name:s.name,cycle:s.cycle,amount:s.amount,status:s.status,paidThrough:s.paidThrough,open:s.open,cancelAtPeriodEnd:!!s.cancelAtPeriodEnd,gatewaySubscriptionId:s.status==='created'?s.gatewaySubscriptionId:undefined,createdAt:s.createdAt});
async function markPaid(db,o,payment,id){if(!capturedMatches(payment,o,id))throw error(409,'Payment is not captured for this exact order and amount');
 if(o.paymentStatus==='paid'){if(o.gatewayPaymentId!==id)throw error(409,'Payment already recorded');return o}
 if(o.paymentStatus!=='pending')throw error(409,'Order is not payable');
 const now=new Date();
 const result=await c(db,'orders').findOneAndUpdate({_id:o._id,paymentStatus:'pending',gatewayOrderId:o.gatewayOrderId,amount:o.amount},{$set:{paymentStatus:'paid',gatewayPaymentId:id,paidAt:now,...(o.kind==='website'?{visible:true,noticeStatus:'pending',noticeDue:now,noticeAttempts:0}:{renderStatus:'queued',nextRunAt:now}),updatedAt:now}},{returnDocument:'after'});
 if(result)return result;const current=await c(db,'orders').findOne({_id:o._id});if(current?.paymentStatus==='paid'&&current.gatewayPaymentId===id)return current;throw error(409,'Order changed');
}
async function activeSubscription(db,ownerId,now=new Date()){return c(db,'subscriptions').findOne({ownerId,paidThrough:{$gt:now},status:{$in:['active','completed','cancelled']}})}
async function quotaReserve(db,sub,now=new Date()){
 const day=now.toISOString().slice(0,10),key=sub._id+':'+day;
 // Initial insert, then conditional increment. A unique _id protects concurrent requests.
 await c(db,'quotas').updateOne({_id:key},{$setOnInsert:{count:0,expiresAt:new Date(now.getTime()+3*86400000)}},{upsert:true});
 const r=await c(db,'quotas').findOneAndUpdate({_id:key,count:{$lt:sub.limit}},{$inc:{count:1}},{returnDocument:'after'});
 if(!r)throw error(429,'Daily subscription export allowance reached');return key
}
async function createOrder(db,config,gateway,user,projectId,requestKey){
 reqId(projectId);reqId(requestKey);
 const orders=c(db,'orders'),existing=await orders.findOne({ownerId:user.id,requestKey});if(existing){if(existing.projectId!==projectId)throw error(409,'Request key belongs to another project');return existing}
 const project=await c(db,'projects').findOne({_id:projectId,ownerId:user.id});if(!project)throw error(404,'Project not found');
 const template=await c(db,'templates').findOne({id:project.templateId,active:true});if(!template)throw error(409,'This template is currently unavailable');
 const now=new Date();const sub=await activeSubscription(db,user.id,now);const id=uuid();let quotaKey;
 if(sub)quotaKey=await quotaReserve(db,sub,now);
 else if(!gateway.available)throw error(503,'Invitation checkout is not enabled yet');
 const order={_id:id,ownerId:user.id,projectId,requestKey,name:project.data.names,templateName:template.name,snapshot:{template,data:project.data},amount:sub?0:(Number.isSafeInteger(template.pricePaise)?template.pricePaise:await storePrice(db,config)),currency:'INR',paymentStatus:sub?'included':'creating',renderStatus:sub?'queued':'waiting_payment',createdAt:now,updatedAt:now,nextRunAt:now,attempts:0,...(sub?{subscriptionId:sub._id,quotaKey}:{} )};
 try{await orders.insertOne(order)}catch(e){if(quotaKey)await c(db,'quotas').updateOne({_id:quotaKey,count:{$gt:0}},{$inc:{count:-1}});if(e.code===11000){const same=await orders.findOne({ownerId:user.id,requestKey});if(same?.projectId===projectId)return same}throw e}
 if(sub)return order;
 try{const remote=await gateway.createOrder(order);if(!remote?.id||remote.amount!==order.amount||remote.currency!=='INR')throw Error('Invalid gateway order response');
 return await orders.findOneAndUpdate({_id:id,paymentStatus:'creating'},{$set:{gatewayOrderId:remote.id,paymentStatus:'pending',updatedAt:new Date()}},{returnDocument:'after'})}catch(e){await orders.updateOne({_id:id,paymentStatus:'creating'},{$set:{paymentStatus:'needs_review',updatedAt:new Date()}});throw error(502,'Could not initialize payment. Check your orders before retrying.')}
}
async function createSubscription(db,config,gateway,user,planId){
 if(!gateway.available)throw error(503,'Subscription checkout is not enabled');
 const plan=config.plans.find(p=>p.id===planId&&p.gatewayPlan);if(!plan)throw error(400,'Plan unavailable');
 const subs=c(db,'subscriptions'),old=await subs.findOne({ownerId:user.id,open:true});
 if(old){if(old.planId===planId&&old.status==='created'&&old.gatewaySubscriptionId)return old;throw error(409,'Manage or cancel your existing subscription before starting another')}
 const id=uuid(),now=new Date(),sub={_id:id,ownerId:user.id,planId:plan.id,name:plan.name,cycle:plan.cycle,amount:plan.amount,limit:plan.limit,gatewayPlan:plan.gatewayPlan,status:'creating',open:true,createdAt:now,updatedAt:now};
 try{await subs.insertOne(sub)}catch(e){if(e.code===11000)throw error(409,'Subscription already started');throw e}
 try{const r=await gateway.createSubscription(plan,id);if(!r?.id||r.plan_id!==plan.gatewayPlan)throw Error('Unexpected subscription response');
 return subs.findOneAndUpdate({_id:id,status:'creating'},{$set:{gatewaySubscriptionId:r.id,status:'created',updatedAt:new Date()}},{returnDocument:'after'})
 }catch(e){await subs.updateOne({_id:id},{$set:{status:'needs_review',updatedAt:new Date()}});throw error(502,'Subscription initialization requires review')}
}
async function processWebhook(db,gateway,event){
 const orders=c(db,'orders'),subs=c(db,'subscriptions');
 if(event.type==='payment.captured'){const order=await orders.findOne({gatewayOrderId:event.gatewayOrderId});if(!order)return;const p=await gateway.fetchPayment(event.paymentId);await markPaid(db,order,p,event.paymentId);return}
 if(event.type==='refund.processed'){const o=await orders.findOne({gatewayPaymentId:event.paymentId});if(!o)return;const p=await gateway.fetchPayment(event.paymentId);if(p?.id===event.paymentId&&p.amount_refunded>=o.amount){await orders.updateOne({_id:o._id,paymentStatus:'paid'},{$set:{paymentStatus:'refunded',updatedAt:new Date()}})}return}
 if(event.type.startsWith('subscription.')){
 const sub=await subs.findOne({gatewaySubscriptionId:event.subscriptionId});if(!sub)return;
 const gatewaySub=await gateway.fetchSubscription(sub.gatewaySubscriptionId);if(gatewaySub?.id!==sub.gatewaySubscriptionId||gatewaySub.plan_id!==sub.gatewayPlan)throw Error('Subscription mapping mismatch');
 const status=String(gatewaySub.status||'pending');const values={status,updatedAt:new Date(),open:!['cancelled','completed','expired'].includes(status),cancelAtPeriodEnd:!!gatewaySub.has_scheduled_changes};
 const update={$set:values};
 if(event.type==='subscription.charged'){const payment=await gateway.fetchPayment(event.paymentId);if(!subscriptionChargeMatches(payment,sub,gatewaySub)||payment.id!==event.paymentId)throw Error('Subscription charge is not verified');update.$max={paidThrough:new Date(gatewaySub.current_end*1000)};update.$addToSet={verifiedPaymentIds:payment.id}}
 await subs.updateOne({_id:sub._id},update);
 }
}
async function receiveWebhook(db,body,eventId){
 let event;try{event=JSON.parse(body.toString('utf8'))}catch{throw error(400,'Invalid webhook body')};
 const type=event.event;const payment=event.payload?.payment?.entity,refund=event.payload?.refund?.entity,sub=event.payload?.subscription?.entity;
 let item={_id:typeof eventId==='string'&&eventId.length<=180?eventId:digest(body),type,status:'pending',attempts:0,nextRunAt:new Date(),createdAt:new Date()};
 if(type==='payment.captured'&&typeof payment?.order_id==='string'&&typeof payment?.id==='string'){if(!await c(db,'orders').findOne({gatewayOrderId:payment.order_id},{projection:{_id:1}}))return false;item={...item,gatewayOrderId:payment.order_id,paymentId:payment.id}}
 else if(type==='refund.processed'&&typeof refund?.payment_id==='string'){if(!await c(db,'orders').findOne({gatewayPaymentId:refund.payment_id},{projection:{_id:1}}))return false;item={...item,paymentId:refund.payment_id}}
 else if(typeof type==='string'&&type.startsWith('subscription.')&&typeof sub?.id==='string'){if(!await c(db,'subscriptions').findOne({gatewaySubscriptionId:sub.id},{projection:{_id:1}}))return false;item={...item,subscriptionId:sub.id,paymentId:payment?.id};if(type==='subscription.charged'&&!item.paymentId)throw error(400,'Missing charge entity')}
 else return false;
 try{await c(db,'webhooks').insertOne(item)}catch(e){if(e.code!==11000)throw e}return true;
}
module.exports={STORE_PRODUCT_SLUG,storePrice,viewOrder,viewSub,markPaid,createOrder,activeSubscription,createSubscription,processWebhook,receiveWebhook,quotaReserve};
