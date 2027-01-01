'use strict';
// Read-only, aggregate diagnostics. No app bootstrap, index creation, mutations or raw record output.
// Windows are rolling, [from,to), based on event or order creation. Status is as observed now.
const DAY = 86400000, opts = { maxTimeMS: 12000, allowDiskUse: false, batchSize: 300 };
const channels = new Set('direct referral organic_search instagram social whatsapp paid_search paid_social ai_assistant email other'.split(' '));
const actions = new Set(('visit product cart checkout payment_attempt payment_verified whatsapp enquiry preview customise hd_review hd_continue ' +
  'payment_closed payment_review stl_order stl_payment_failed stl_delivered payment_failed payment_retry gateway_unavailable order_create_failed checkout_validation_failed stl_download enquiry_sent enquiry_failed').split(' '));
const sid = s => typeof s === 'string' && /^[a-f0-9]{32}$/.test(s);
const id = s => typeof s === 'string' && /^order_[a-zA-Z0-9]{1,64}$/.test(s);
const bump = (obj,key) => { obj[key] = (obj[key] || 0) + 1; };
const liveOnly = { $nor: [{isTest:true},{test:true},{mode:'test'},{'payment.mode':'test'},{'payment.test':true},
  {livemode:false},{'payment.livemode':false},{orderNumber:/^(TEST|DEMO|SANDBOX)[-_]/i}] };
const inWindow = (from,to) => ({ $gte:from, $lt:to });
function summarizeSessions(rows, to, linked) {
  const out = {sessions:0, observedEvents:0, withChannel:0, visitsByChannel:{}, stageSessions:{}, stlSessions:{}, inviteSessions:{}, inactive30mGaps:{}, linkedOrdersSessions:0, linkedReceiptSessions:0};
  for (const r of rows) {
    if (!sid(r._id)) continue;
    out.sessions++;
    out.observedEvents += r.n;
    if (r.detailed) out.withChannel++;
    const seen = new Set(r.actions);
    for (const [keys,counts] of [[seen,out.stageSessions],[r.stl,out.stlSessions],[r.invite,out.inviteSessions]]) {
      for (const k of new Set(keys)) if (actions.has(k)) bump(counts,k);
    }
    if (seen.has('visit')) bump(out.visitsByChannel,channels.has(r.channel)?r.channel:'unattributed');
    const order = linked.get(r._id);
    if (order) out.linkedOrdersSessions++;
    if (order?.paid) out.linkedReceiptSessions++;
    if (to - r.last < 1800000 || !r.detailed) continue;
    const gap = (from, next, name) => {
      if (seen.has(from) && !next.some(k=>seen.has(k))) bump(out.inactive30mGaps,name);
    };
    gap('product',['cart','checkout','whatsapp','enquiry','enquiry_sent','payment_attempt','payment_verified'],'productNoNextAction');
    gap('cart',['checkout','payment_attempt','payment_verified'],'cartNoCheckout');
    gap('checkout',['payment_attempt','payment_verified','whatsapp','enquiry','enquiry_sent'],'checkoutNoPaymentOrContact');
    gap('payment_attempt',['payment_verified'],'attemptNoBrowserConfirmation');
    gap('stl_order',['stl_delivered'],'stlOrderNoDownload');
    gap('hd_review',['hd_continue'],'hdReviewNoContinue');
  }
  return out;
}
async function traffic(db,range,linked,tables) {
  const stream = async (table,detail) => {
    const invite = {$regexMatch:{input:{$ifNull:['$digital','']},regex:'^/(invitations/|invitation-samples/|wedding-websites/|wedding-invitation-message$|custom-greetings$|collection/digital-video-invitations$|product/personalized-video-invitation$)'}};
    const bucket = cond => ({$addToSet:{$cond:[cond,'$kind',null]}});
    const list=await db.collection(table).aggregate([
      {$match:{createdAt:range,...liveOnly}},
      {$group:{_id:'$session',n:{$sum:1},actions:{$addToSet:'$kind'},last:{$max:'$createdAt'},channel:{$first:'$channel'},
        detailed:{$max:{$ne:[{$ifNull:['$channel',null]},null]}},
        ...(detail?{stl:bucket({$or:[{$eq:['$stl',true]},{$eq:['$digital','/stl-files']}]}),invite:bucket(invite)}:{})}},
      {$limit:50001}
    ],opts).toArray();
    if (list.length>50000) throw new Error('limit');
    return list;
  };
  // Growth and StoreTraffic can record the same action. Do not sum their event counts.
  const primary=await stream(tables.traffic,true);
  const rows=primary.length?primary:await stream(tables.growth,false);
  const data=summarizeSessions(rows,range.$lt,linked);
  return {source:primary.length?'StoreTraffic':rows.length?'GrowthEvent (no digital or failure coverage)':'no observations',...data};
}
function verified(row,receipt,asOf) {
  const r=receipt;
  return !!(r && r.reference && r.method===row.method && row.status!=='cancelled' && row.paid!=='refunded' &&
    (r.method==='razorpay' ? r.verifiedBy==='razorpay-live' && /^pay_[A-Za-z0-9]+$/.test(r.reference) && (!row.paymentId || row.paymentId===r.reference)
      : ['cod','whatsapp'].includes(r.method) && r.source==='offline') &&
    r.paidAt instanceof Date && r.paidAt<=asOf && Number.isSafeInteger(r.netPaise) && r.netPaise>0 &&
    Number.isSafeInteger(r.refundedPaise) && r.refundedPaise>=0 && r.amountPaise===Math.round(row.total*100) &&
    r.amountPaise===r.netPaise+r.refundedPaise);
}
// Only counts leave this scope. Distinct checkout addresses are a proxy for buyers.
function pendingTotals() {
  const emails=new Set();
  let orders=0, missingEmail=0, paise=0, invalidTotals=0;
  return {
    add(row) {
      orders++;
      const email=typeof row.pendingEmail==='string'?row.pendingEmail.trim().toLowerCase():'';
      if(/^[^\s@]+@[^\s@]+$/.test(email)) emails.add(email);
      else missingEmail++;
      const amount=typeof row.total==='number'?Math.round(row.total*100):NaN;
      if(!Number.isSafeInteger(amount)||row.total<0||!Number.isSafeInteger(paise+amount)) invalidTotals++;
      else paise+=amount;
    },
    summary(){return {orders,distinctEmails:emails.size,missingEmail,orderValueINR:invalidTotals?null:paise/100,invalidTotals};}
  };
}
async function orders(db,range,asOf,tables,linked,candidates,proofs) {
  const out={store:{orders:0,withTracking:0,verifiedNetReceipts:0,byStatus:{},pending24h:0,withoutGatewayOrder:0},
    kit:{orders:0,byStatus:{}},video:{orders:0,byStatus:{}},website:{orders:0,byStatus:{}}};
  const storeRows=db.collection('orders').aggregate([
    {$match:{createdAt:range,...liveOnly}},
    {$project:{createdAt:1,growthSession:1,total:1,status:1,method:'$payment.method',paid:'$payment.status',provider:'$payment.razorpayOrderId',paymentId:'$payment.razorpayPaymentId',
      pendingEmail:{$cond:[{$and:[{$eq:['$payment.method','razorpay']},{$eq:['$payment.status','pending']},{$ne:['$status','cancelled']}]},'$customer.email',null]}}},
    {$lookup:{from:tables.receipts,localField:'_id',foreignField:'orderId',as:'proof'}},
    {$limit:10001}
  ],opts);
  const store=out.store, byLifecycleAndPayment={}, paymentPending=pendingTotals(), bothPending=pendingTotals();
  for await(const r of storeRows) {
    if (++store.orders>10000) throw new Error('limit');
    const proof=r.proof.length===1?r.proof[0]:null;
    const valid=verified(r,proof,asOf) && !proofs.has(proof.method+':'+proof.reference);
    if(valid){proofs.add(proof.method+':'+proof.reference);store.verifiedNetReceipts++;}
    if(sid(r.growthSession)) {
      store.withTracking++;
      linked.set(r.growthSession,{paid:valid||!!linked.get(r.growthSession)?.paid});
    }
    const pay=['paid','pending','failed','refunded'].includes(r.paid)?r.paid:'unknown';
    const method=['razorpay','cod','whatsapp'].includes(r.method)?r.method:'unknown';
    bump(store.byStatus,r.status==='cancelled'?'cancelled':method+'_'+pay);
    if(method!=='razorpay') continue;
    const lifecycle=['pending','confirmed','processing','shipped','delivered','cancelled'].includes(r.status)?r.status:'unknown';
    bump(byLifecycleAndPayment,lifecycle+'_'+pay);
    if(lifecycle==='cancelled') continue;
    if(pay==='pending') {
      paymentPending.add(r);
      if(lifecycle==='pending') bothPending.add(r);
      if(asOf-r.createdAt>=DAY) store.pending24h++;
    }
    if(!id(r.provider)) store.withoutGatewayOrder++;
    else if(['pending','failed','paid'].includes(pay)) candidates.push({scope:'store',provider:r.provider,amount:Math.round(r.total*100),paid:pay==='paid',at:r.createdAt});
  }
  store.razorpay={byLifecycleAndPayment,paymentPending:paymentPending.summary(),bothPending:bothPending.summary()};
  for await (const row of db.collection('stlorders').find({createdAt:range,...liveOnly},{
    projection:{_id:0,createdAt:1,status:1,amount:1,orderId:1},maxTimeMS:12000,limit:10001})) {
    if (++out.kit.orders>10000) throw new Error('limit');
    const status=['creating','pending','paid','needs_review','refunded','partial_refund'].includes(row.status)?row.status:'other';
    bump(out.kit.byStatus,status);
    if (['pending','paid'].includes(status) && id(row.orderId) && [14900,15000,25000,30000].includes(row.amount))
      candidates.push({scope:'kit',provider:row.orderId,amount:row.amount,paid:status==='paid',at:row.createdAt});
  }
  const invitationRows=db.collection('invitation_orders').find({createdAt:range,...liveOnly},{
    projection:{_id:0,createdAt:1,paymentStatus:1,kind:1,amount:1,gatewayOrderId:1,renderStatus:1},
    maxTimeMS:12000,limit:10001});
  for await (const row of invitationRows) {
    const scope=row.kind==='website'?'website':'video', counts=out[scope];
    counts.orders++;
    if(out.video.orders+out.website.orders>10000) throw new Error('limit');
    const state=['draft','requested','quoted','creating','paid','included','pending','refunded','needs_review'].includes(row.paymentStatus)?row.paymentStatus:'other';
    bump(counts.byStatus,state);
    if(state==='pending' && asOf-row.createdAt>=DAY) bump(counts,'pending24h');
    if(scope==='video' && ['paid','included'].includes(state) && row.renderStatus==='failed') bump(counts,'failedRenders');
    if(['paid','pending'].includes(state) && id(row.gatewayOrderId)) candidates.push({scope,provider:row.gatewayOrderId,amount:row.amount,paid:state==='paid',at:row.createdAt});
  }
  return out;
}
async function enquiryAlerts(db,range) {
  // Seven-day TTL. A contact form, cart enquiry, or chat can raise one alert. Opening wa.me alone does not.
  const list=await db.collection('adminalertevents').aggregate([
    {$match:{topic:'enquiry',at:range}},
    {$project:{_id:0,statuses:{$ifNull:['$targets.status',[]]}}},
    {$limit:10001}
  ],opts).toArray();
  if(list.length>10000) throw new Error('limit');
  const out={records:list.length,acknowledged:0,noDevice:0,other:0};
  for(const r of list) bump(out,!r.statuses.length?'noDevice':r.statuses.some(s=>s==='confirmed'||s==='fallback')?'acknowledged':'other');
  return out;
}
async function webForms(db,range) {
  // New inbox only. No backfill, and it overlaps alert records and browser signals.
  const groups=await db.collection('websiteenquiries').aggregate([
    {$match:{createdAt:range,...liveOnly}},
    {$group:{_id:{$cond:[{$in:['$source',['contact','chat','checkout']]},'$source','other']},
      records:{$sum:1},notified:{$sum:{$cond:[{$eq:['$notified',true]},1,0]}},
      stl:{$sum:{$cond:[{$regexMatch:{input:{$ifNull:['$page','']},regex:'^/stl-files(/|$)'}},1,0]}}}}
  ],opts).toArray();
  const out={records:0,notified:0,stl:0,bySource:{}};
  for(const r of groups){
    out.records+=r.records; out.notified+=r.notified; out.stl+=r.stl;
    const source=['contact','chat','checkout'].includes(r._id)?r._id:'other';
    out.bySource[source]=(out.bySource[source]||0)+r.records;
  }
  return out;
}
// Keep the same fixed reason vocabulary as the admin payment diagnostics.
const reasons = new Set(('payment_failed payment_cancelled payment_timed_out customer_cancelled customer_dropped bank_technical_error bank_unavailable '+
  'insufficient_funds incorrect_otp otp_expired authentication_failed authorization_failed payment_declined payment_risk_check_failed '+
  'card_declined card_expired card_not_enrolled card_not_supported card_limit_exceeded card_network_not_supported international_transaction_not_allowed '+
  'invalid_card_number invalid_cvv invalid_expiry_date invalid_otp invalid_vpa upi_timeout transaction_limit_exceeded amount_limit_exceeded '+
  'bank_account_invalid bank_account_validation_failed payment_method_not_enabled payment_method_not_supported payment_option_not_enabled '+
  'order_already_paid order_amount_mismatch order_not_found input_validation_failed invalid_request invalid_id api_key_invalid authentication_error '+
  'access_denied request_timed_out server_error').split(' '));
async function inspect(row,auth,send) {
  if(!id(row.provider) || !Number.isSafeInteger(row.amount) || row.amount<1) return 'bad_local_data';
  const response=await send('https://api.razorpay.com/v1/orders/'+row.provider+'/payments',{
    method:'GET',redirect:'error',signal:AbortSignal.timeout(3500),headers:{Authorization:auth,Accept:'application/json'}});
  if(!response.ok) return [401,403].includes(response.status)?'denied':response.status===429?'rate_limited':response.status===404?'missing_at_gateway':'lookup_error';
  const data=await response.json(), list=data?.items;
  const live=p=>p && (!('mode' in p)||p.mode==='live') && (!('livemode' in p)||p.livemode===true) && p.test!==true;
  if(!live(data)||!Array.isArray(list)||list.length>100||(data.count!==undefined&&list.length!==data.count)||
    new Set(list.map(p=>p?.id)).size!==list.length||!list.every(p=>live(p)&&/^pay_[a-zA-Z0-9]{1,64}$/.test(p.id)&&p.order_id===row.provider&&p.amount===row.amount&&p.currency==='INR')) return 'check_data';
  if(!list.length) return 'no_attempt_recorded';
  const captured=list.filter(p=>p.captured===true&&['captured','refunded'].includes(p.status));
  if(captured.length>1) return 'multiple_captures_review';
  if(captured.length===1) {
    const p=captured[0];
    if(!Number.isSafeInteger(p.amount_refunded)||p.amount_refunded<0||p.amount_refunded>p.amount||p.status==='refunded'&&p.amount_refunded===0) return 'check_data';
    if(p.amount_refunded) return 'refund_review';
    return row.paid?'captured_and_marked_paid':'captured_local_status_mismatch';
  }
  if(list.some(p=>p.captured||['captured','refunded'].includes(p.status))) return 'check_data';
  if(list.some(p=>p.status==='authorized')) return 'authorized_not_captured';
  if(!list.every(p=>p.status==='failed'&&p.captured===false)) return 'incomplete';
  const last=list.sort((a,b)=>b.created_at-a.created_at)[0];
  return 'failed_'+(reasons.has(last.error_reason)?last.error_reason:'other');
}
async function gateway(candidates,env,send=fetch) {
  if(!/^rzp_live_[A-Za-z0-9]+$/.test(env.RAZORPAY_KEY_ID)||!env.RAZORPAY_KEY_SECRET) return 'live keys unavailable';
  const auth='Basic '+Buffer.from(env.RAZORPAY_KEY_ID+':'+env.RAZORPAY_KEY_SECRET).toString('base64');
  const seen=new Set(), result={available:candidates.length,checked:0,store:{},kit:{},video:{},website:{}};
  for(const row of candidates.sort((a,b)=>b.at-a.at)) {
    if(seen.has(row.provider)) continue;
    seen.add(row.provider);
    const outcome=await inspect(row,auth,send).catch(()=>'lookup_error');
    bump(result[row.scope],outcome);
    if(++result.checked===12||['denied','rate_limited'].includes(outcome)) break;
  }
  return result;
}
async function report(db, tables, env, now=new Date(), includeGateway=false) {
  const out={asOf:now,
    scope:'7+7 rolling days. Current local states by order creation. One customer can start multiple orders. Known test flags excluded only. Kit status is last payment check. Use Razorpay to check refunds.',
    razorpayScope:'Lifecycle_payment counts include cancellations. Pending totals exclude cancellations. Both pending is a subset of payment pending. Email counts approximate buyers. Order value includes repeat attempts and cannot establish lost sales.',
    coverage:'Opt-in sessions only. Sparse actions. Segments overlap. WhatsApp click does not prove sending. Inbox new since deployment. Alerts 7d.',
    signedWebhookConfigured:Boolean(/^rzp_live_[A-Za-z0-9]+$/.test(env.RAZORPAY_KEY_ID) && env.RAZORPAY_KEY_SECRET && /^acc_[A-Za-z0-9]+$/.test(env.RAZORPAY_ACCOUNT_ID) && env.RAZORPAY_WEBHOOK_SECRET?.trim() && env.RAZORPAY_WEBHOOK_SECRET!==env.RAZORPAY_KEY_SECRET),
    storeTrafficEnabled:env.STORE_TRAFFIC_ENABLED!=='false',growthTracking:env.GROWTH_ENABLED==='true'&&env.GROWTH_TRACKING_ENABLED==='true'};
  const proofs=new Set(), candidates=[];
  for(const [name,i] of [['latest',0],['previous',1]]) {
    const range=inWindow(new Date(+now-(i+1)*7*DAY),new Date(+now-i*7*DAY));
    const linked=new Map();
    const results=await orders(db,range,now,tables,linked,candidates,proofs);
    const trafficData=await traffic(db,range,linked,tables);
    const submittedForms=await webForms(db,range);
    const videoProjects=await db.collection('invitation_projects').countDocuments({createdAt:range,...liveOnly},{maxTimeMS:8000});
    out[name]={from:range.$gte,to:range.$lt,...results,videoProjects,submittedForms,consented:trafficData};
    if(!i) out.enquiryAlertsLast7Days=await enquiryAlerts(db,range);
  }
  if(includeGateway) out.recentGatewaySample14Days=await gateway(candidates,env);
  return out;
}
async function main(){
  const fs=require('node:fs'),path=require('node:path'),mongoose=require('mongoose');
  const env=require('dotenv').parse(fs.readFileSync(path.join(process.env.CREDENTIALS_DIRECTORY,'production.env')));
  if(!env.MONGODB_URI) throw new Error('no database');
  const plural=mongoose.pluralize();
  const tables={traffic:plural('storetraffic'),growth:plural('growthevent'),receipts:plural('growthreceipt')};
  const client=new mongoose.mongo.MongoClient(env.MONGODB_URI,{serverSelectionTimeoutMS:12000,maxPoolSize:2,retryWrites:false});
  try {
    await client.connect();
    const result=await report(client.db(),tables,env,new Date(),process.argv.includes('--gateway'));
    console.log(JSON.stringify(result,null,2));
  } finally { await client.close(); }
}
if(require.main===module) main().catch(()=>{
  console.error('Funnel audit unavailable. Check the systemd credential, active backend, DB access, timeout and report limits locally. No partial totals.');
  process.exitCode=1;
});
module.exports={report,verified,gateway,summarizeSessions};
