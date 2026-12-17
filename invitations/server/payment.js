'use strict';
const Razorpay=require('razorpay');
const {verifyHmac,error}=require('./validation');
function gateway(config){
 const client=()=>{if(!config.enableCheckout||!config.keyId||!config.keySecret||!config.webhookSecret)throw error(503,'Payments are not enabled yet');return new Razorpay({key_id:config.keyId,key_secret:config.keySecret})};
 return {
   available:!!(config.enableCheckout&&config.keyId&&config.keySecret&&config.webhookSecret),
   key:config.keyId,
   createOrder:async(order)=>client().orders.create({amount:order.amount,currency:'INR',receipt:order._id.slice(0,36),notes:{source:'SNERA_INVITATIONS',invitationOrderId:order._id}}),
   fetchPayment:async(id)=>client().payments.fetch(id),
   verifyOrder:(order,id,sig)=>verifyHmac(order.gatewayOrderId+'|'+id,sig,config.keySecret),
   verifyWebhook:(raw,sig)=>verifyHmac(raw,sig,config.webhookSecret),
   createSubscription:async(plan,localId)=>{const c=client();const gp=await c.plans.fetch(plan.gatewayPlan);if(gp.id!==plan.gatewayPlan||gp.item?.amount!==plan.amount||gp.item?.currency!=='INR'||gp.period!==plan.cycle||gp.interval!==1)throw error(503,'Subscription plan configuration mismatch');return c.subscriptions.create({plan_id:plan.gatewayPlan,total_count:plan.cycle==='yearly'?5:60,quantity:1,customer_notify:1,notes:{source:'SNERA_INVITATIONS',localSubscriptionId:localId}})},
   fetchSubscription:async(id)=>client().subscriptions.fetch(id),
   verifySubscription:(sub,paymentId,sig)=>verifyHmac(paymentId+'|'+sub.gatewaySubscriptionId,sig,config.keySecret),
   cancelSubscription:(id)=>client().subscriptions.cancel(id,true)
 };
}
function capturedMatches(payment,order,id){return !!(payment&&order&&payment.id===id&&payment.order_id===order.gatewayOrderId&&payment.status==='captured'&&payment.captured===true&&payment.currency==='INR'&&Number.isSafeInteger(payment.amount)&&payment.amount===order.amount&&order.amount>0)}
function subscriptionChargeMatches(payment,sub,gatewaySub){return !!(payment&&sub&&gatewaySub&&['active','completed'].includes(gatewaySub.status)&&gatewaySub.id===sub.gatewaySubscriptionId&&gatewaySub.plan_id===sub.gatewayPlan&&payment.status==='captured'&&payment.captured===true&&payment.currency==='INR'&&payment.amount===sub.amount&&Number.isFinite(gatewaySub.current_end)&&gatewaySub.current_end>0)}
module.exports={gateway,capturedMatches,subscriptionChargeMatches};
