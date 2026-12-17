'use strict';
const path=require('node:path');
const env=process.env;
const int=(key,def,min=1,max=100000000)=>{const n=Number(env[key]);return Number.isSafeInteger(n)&&n>=min&&n<=max?n:def};
const basePath=String(env.INVITES_BASE_PATH||'/invitations/').replace(/\/?$/,'/');
const plans=[
 {id:'starter-monthly',name:'Celebration',cycle:'monthly',amount:int('INVITES_STARTER_MONTHLY_PAISE',39900),limit:5,gatewayPlan:env.INVITES_RAZORPAY_PLAN_STARTER_MONTHLY},
 {id:'starter-yearly',name:'Celebration',cycle:'yearly',amount:int('INVITES_STARTER_YEARLY_PAISE',359900),limit:5,gatewayPlan:env.INVITES_RAZORPAY_PLAN_STARTER_YEARLY},
 {id:'pro-monthly',name:'Studio Pro',cycle:'monthly',amount:int('INVITES_PRO_MONTHLY_PAISE',79900),limit:30,gatewayPlan:env.INVITES_RAZORPAY_PLAN_PRO_MONTHLY},
 {id:'pro-yearly',name:'Studio Pro',cycle:'yearly',amount:int('INVITES_PRO_YEARLY_PAISE',719900),limit:30,gatewayPlan:env.INVITES_RAZORPAY_PLAN_PRO_YEARLY}
];
module.exports={port:int('INVITES_PORT',5201,1024,65535),basePath,publicOrigin:String(env.INVITES_PUBLIC_ORIGIN||'https://snera.in').replace(/\/$/,''),dataDir:path.resolve(env.INVITES_DATA_DIR||path.join(__dirname,'../data')),mongoUri:env.MONGODB_URI,expectedDb:env.INVITES_EXPECTED_DB_NAME,enableCheckout:env.INVITES_CHECKOUT_ENABLED==='true',keyId:env.RAZORPAY_KEY_ID,keySecret:env.RAZORPAY_KEY_SECRET,webhookSecret:env.INVITES_WEBHOOK_SECRET,price:int('INVITES_SINGLE_PRICE_PAISE',19900,100),plans,trustProxy:env.INVITES_TRUST_PROXY==='true',secureCookie:env.NODE_ENV==='production',renderTimeout:int('INVITES_RENDER_TIMEOUT_MS',180000,10000,900000),maxAttempts:3,ffmpeg:env.INVITES_FFMPEG||'ffmpeg'};
