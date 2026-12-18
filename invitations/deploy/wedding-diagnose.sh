#!/bin/bash
set -euo pipefail
args=()
file=${1:-/root/snera-razorpay-test.env}
if [[ -f "$file" ]]; then
 args+=(--property=LoadCredential=sandbox.env:"$file")
fi
systemd-run --wait --pipe --collect --property=User=snera --property=Group=snera \
 --property=WorkingDirectory=/var/www/snera/invitations \
 --property=LoadCredential=production.env:/root/snera-production.env \
 --property=EnvironmentFile=/etc/snera-invitations.env "${args[@]}" \
 /opt/snera-node24/bin/node - <<'NODE'
'use strict';
require('./server/bootstrap');
const env=process.env, fs=require('node:fs'),{mailer}=require('./server/delivery');
async function verify(label,settings){
 let status;
 try{
  const provider=mailer(settings,async(...args)=>{
   const response=await fetch(...args);
   status=response.status;
   return response;
  });
  if(!provider){console.log(label,'INCOMPLETE');return false}
  await provider.verify();
  console.log(label,'VERIFIED');return true;
 }catch(e){
  const code=e.code||e.cause?.code;
  console.log(label,'FAILED',status?'HTTP '+status:'',
   e.message==='Check Brevo sender'?'sender missing or inactive':
   ['EAUTH','ECONNECTION','ETIMEDOUT','ESOCKET','ECONNREFUSED','ENOTFOUND','EAI_AGAIN','ETLS','EDNS'].includes(code)?code:'provider check failed',
   Number(e.responseCode)||'');
  return false
 }
}
async function run(){
 const custom=!!env.INVITES_SMTP_HOST;
 const brevo=!custom&&env.BREVO_API_KEY&&env.EMAIL_FROM;
 const fields=custom?['INVITES_SMTP_USER','INVITES_SMTP_PASSWORD']:brevo?[]:['EMAIL_USER','EMAIL_PASS'];
 if(!custom&&!brevo&&!env.SMTP_HOST&&env.EMAIL_SERVICE!=='gmail')fields.push('SMTP_HOST');
 const missing=fields.filter(k=>!env[k]);
 if(missing.length)console.log('Missing fields:',missing.join(', '));
 if(env.BREVO_API_KEY&&!env.EMAIL_FROM)console.log('Brevo missing EMAIL_FROM');
 const ok=await verify(custom?'Invitation SMTP':brevo?'Brevo':'Store SMTP',env);
 if(!ok&&env.MAILBOX_ADDRESS&&env.MAILBOX_PASSWORD){
  if(env.MAILBOX_ADDRESS===(custom?env.INVITES_SMTP_USER:env.EMAIL_USER)&&env.MAILBOX_PASSWORD===(custom?env.INVITES_SMTP_PASSWORD:env.EMAIL_PASS)&&!brevo)
    console.log('Mailbox uses same login');
  else await verify('Configured SNERA mailbox (alternative)',{INVITES_SMTP_HOST:'smtpout.secureserver.net',INVITES_SMTP_PORT:'465',INVITES_SMTP_USER:env.MAILBOX_ADDRESS,INVITES_SMTP_PASSWORD:env.MAILBOX_PASSWORD})
 }
 const f=env.CREDENTIALS_DIRECTORY+'/sandbox.env';
 const test=fs.existsSync(f)?require('node:util').parseEnv(fs.readFileSync(f,'utf8')):{};
 const options=[];
 for(const obj of [test,env]){
  for(const [k,s] of [['RAZORPAY_KEY_ID','RAZORPAY_KEY_SECRET'],['RAZORPAY_TEST_KEY_ID','RAZORPAY_TEST_KEY_SECRET'],['RAZORPAY_KEY_ID_TEST','RAZORPAY_KEY_SECRET_TEST'],['RZP_TEST_KEY_ID','RZP_TEST_KEY_SECRET']]){
   if(obj[k]?.startsWith('rzp_test_')&&obj[s])options.push([obj[k],obj[s]]);
  }
 }
 if(!options.length){console.log('Sandbox credentials not located. Separate file loaded:',fs.existsSync(f));return}
 const auth=Buffer.from(options[0].join(':')).toString('base64');
 const response=await fetch('https://api.razorpay.com/v1/orders?count=1',{headers:{Authorization:'Basic '+auth},redirect:'error',signal:AbortSignal.timeout(12000)});
 console.log('Razorpay sandbox authentication HTTP',response.status);
 await response.body?.cancel();
}
run().catch(()=>{console.log('Diagnostic could not finish');process.exitCode=1});
NODE
