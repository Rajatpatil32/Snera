'use strict';
require('./bootstrap');
const {randomUUID}=require('node:crypto');
const {collection}=require('./db');
const config=require('./config');

function mailer(env=process.env,request=fetch){
  // Explicitly select the existing SNERA mailbox for invitation notices only.
  if(env.INVITES_DELIVERY_PROVIDER==='store-mailbox'){
    if(!env.MAILBOX_ADDRESS||!env.MAILBOX_PASSWORD)return null;
    env={INVITES_SMTP_HOST:'smtpout.secureserver.net',INVITES_SMTP_PORT:'465',
      INVITES_SMTP_USER:env.MAILBOX_ADDRESS,INVITES_SMTP_FROM:env.MAILBOX_ADDRESS,
      INVITES_SMTP_PASSWORD:env.MAILBOX_PASSWORD};
  }
  const custom=!!env.INVITES_SMTP_HOST;
  if(!custom && env.BREVO_API_KEY && env.EMAIL_FROM){
    const call=(path,body)=>request('https://api.brevo.com/v3/'+path,{
      method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(15000),
      headers:{'api-key':env.BREVO_API_KEY,'Content-Type':'application/json'},
      body:body && JSON.stringify(body)
    }).then(r=>{if(!r.ok)throw Error('Brevo request failed');return r.json()});
    return {verify:async()=>{
      const {senders}=await call('senders');
      if(!senders.some(s=>s.active && s.email.toLowerCase()===env.EMAIL_FROM.toLowerCase()))throw Error('Check Brevo sender');
    },send:({to,subject,text,html})=>call('smtp/email',{sender:{name:'SNERA',email:env.EMAIL_FROM},to:[{email:to}],subject,textContent:text,htmlContent:html})};
  }
  const user=custom?env.INVITES_SMTP_USER:env.EMAIL_USER;
  const pass=custom?env.INVITES_SMTP_PASSWORD:env.EMAIL_PASS;
  const from=(custom?env.INVITES_SMTP_FROM:env.EMAIL_FROM)||user;
  const gmail=!custom && env.EMAIL_SERVICE==='gmail';
  const host=custom?env.INVITES_SMTP_HOST:env.SMTP_HOST;
  if(!user||!pass||(!host&&!gmail))return null;
  const port=Number((custom?env.INVITES_SMTP_PORT:env.SMTP_PORT)||587);
  const secure=port===465||(!custom && env.SMTP_SECURE==='true');
  const transport=require('nodemailer').createTransport({
    ...(gmail?{service:'gmail'}:{host,port,secure,requireTLS:!secure}),auth:{user,pass},
    connectionTimeout:12000,greetingTimeout:12000,socketTimeout:30000,disableFileAccess:true,disableUrlAccess:true
  });
  return {verify:()=>transport.verify(),send:msg=>transport.sendMail({...msg,from,to:{address:msg.to,name:''}})};
}

async function deliverOne(db,mail){
  if(!mail)return false;
  const orders=collection(db,'orders'),now=new Date(),token=randomUUID();
  const eligible={paymentStatus:{$in:['paid','included']},$or:[{renderStatus:'ready'},{kind:'website',renderStatus:'website'}]};
  const order=await orders.findOneAndUpdate({...eligible,noticeStatus:{$in:['pending','sending']},noticeDue:{$lte:now}},
    {$set:{noticeStatus:'sending',noticeToken:token,noticeDue:new Date(+now+300000)},$inc:{noticeAttempts:1}},
    {returnDocument:'after',sort:{noticeDue:1}});
  if(!order)return false;
  const claim={_id:order._id,noticeToken:token};
  const url=config.publicOrigin+config.basePath+'index.html#orders';
  try{
    const user=await collection(db,'users').findOne({_id:order.ownerId},{projection:{email:1}});
    if(!user || !/^[^\s,;<>@]+@[^\s,;<>@]+$/.test(user.email)||order.noticeAttempts>5)throw Error('Unavailable');
    if(!await orders.findOne({...claim,...eligible},{projection:{_id:1}}))return false;
    if(order.kind==='website'){
      const dashboard=config.publicOrigin+config.basePath+'weddings.html#orders';
      await mail.send({to:user.email,subject:'Your SNERA wedding website is ready',text:'Sign in to view your personal link, share your invitation and track replies. '+dashboard,html:'<p>Your wedding website is ready.</p><a href="'+dashboard+'">Manage your invitation and guest replies</a>'});
    }else await mail.send({to:user.email,subject:'Your SNERA invitation video is ready',
      text:'Your MP4 is ready. Sign in with your purchase account and select Download in My video orders. '+url,
      html:'<h2>Your invitation video is ready</h2><p>Sign in with your purchase account and select Download to save your MP4.</p><p><a href="'+url+'">Open My video orders</a></p>'});
  }catch{
    const failed=order.noticeAttempts>=5;
    await orders.updateOne(claim,{$set:{noticeStatus:failed?'failed':'pending',noticeDue:new Date(Date.now()+60000*4**(order.noticeAttempts-1))},$unset:{noticeToken:''}});
    console.warn(failed?'Invitation email retries exhausted':'Invitation email retry scheduled');
    return false;
  }
  await orders.updateOne(claim,{$set:{noticeStatus:'sent',noticeSentAt:new Date()},$unset:{noticeToken:'',noticeDue:''}});
  return true;
}
if(require.main===module)Promise.resolve().then(()=>mailer().verify()).then(()=>console.log('Mail provider verified')).catch(()=>{console.error('Check SNERA mail credentials and verified sender');process.exitCode=1});
module.exports={mailer,deliverOne};
