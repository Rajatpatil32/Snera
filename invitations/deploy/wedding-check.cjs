// Read-only checks using the existing service environment. No secret values in output.
'use strict';
const load=require('node:module').createRequire(process.cwd()+'/package.json');
load('./server/bootstrap');
const config=load('./server/config'), {connect,disconnect,collection}=load('./server/db');
const fs=require('node:fs');
let failed=false;
async function check(name,fn){
 try{if(!await fn())throw Error();console.log('PASS',name)}
 catch{failed=true;console.log('FAIL',name)}
}
async function gateway(id,secret){
 if(!id||!secret)return false;
 const response=await fetch('https://api.razorpay.com/v1/orders?count=1',{
  headers:{Authorization:'Basic '+Buffer.from(id+':'+secret).toString('base64')},
  signal:AbortSignal.timeout(12000),redirect:'error'
 });
 await response.body?.cancel();return response.ok;
}
(async()=>{
 await check('SNERA invitation origin and checkout',async()=>{
 const r=await fetch('http://127.0.0.1:5201/api/health',{signal:AbortSignal.timeout(5000)});
 return config.publicOrigin==='https://snera.in'&&config.basePath==='/invitations/'&&config.enableCheckout&&config.webhookSecret&&(await r.json()).checkoutEnabled===true
 });
 await check('Existing SNERA database and collections',async()=>{
 const db=await connect();
 return (await db.command({ping:1})).ok===1&&await db.collection('products').findOne({},{projection:{_id:1}})&&await collection(db,'templates').findOne({active:true},{projection:{_id:1}});
 });
 await disconnect();
 await check('Razorpay live authentication',()=>config.keyId?.startsWith('rzp_live_')&&gateway(config.keyId,config.keySecret));
 await check('Delivery sender or SMTP authentication',async()=>{await load('./server/delivery').mailer().verify();return true});
 const f=process.env.CREDENTIALS_DIRECTORY+'/sandbox.env';
 if(fs.existsSync(f)){
  const env=require('node:util').parseEnv(fs.readFileSync(f,'utf8'));
  await check('Razorpay test authentication',()=>env.RAZORPAY_KEY_ID?.startsWith('rzp_test_')&&gateway(env.RAZORPAY_KEY_ID,env.RAZORPAY_KEY_SECRET));
 }else console.log('NOT TESTED Razorpay sandbox');
 console.log('Read-only checks finished. No order, email or deployment was initiated.');
 process.exitCode=failed?1:0;
})().catch(()=>{console.error('Service configuration unavailable');process.exitCode=1});
