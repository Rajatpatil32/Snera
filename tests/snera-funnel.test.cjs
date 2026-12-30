'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {report,summarizeSessions,gateway,verified}=require('../backend/scripts/snera-funnel.cjs');
const sessions='c'.repeat(32);
const now=new Date('2026-12-30T05:30:00Z');
const when=new Date(+now-3600000);
const goodOrder={status:'confirmed',method:'razorpay',total:100,paid:'paid',paymentId:'pay_valid'};
const receipt={method:'razorpay',reference:'pay_valid',amountPaise:10000,netPaise:10000,refundedPaise:0,verifiedBy:'razorpay-live',paidAt:when};
test('sessions deduplicate actions, keep segments apart and ignore open-tab gaps',()=>{
 const groups=[{_id:sessions,detailed:true,actions:['product','product','visit','checkout','payment_attempt','payment_failed'],n:8,stl:['visit','stl_download'],invite:['preview','customise'],last:when,channel:'instagram'},
 {_id:'d'.repeat(32),detailed:true,actions:['visit','cart'],channel:'customer@example.org',n:2,last:now},
 {_id:'e'.repeat(32),detailed:true,actions:['visit','product','whatsapp'],channel:'direct',n:3,last:when}];
 const r=summarizeSessions(groups,now,new Map([[sessions,{paid:true}]]));
 assert.equal(r.sessions,3);assert.equal(r.observedEvents,13);assert.equal(r.stageSessions.product,2);
 assert.equal(r.visitsByChannel.unattributed,1);assert.equal(r.stlSessions.stl_download,1);assert.equal(r.inviteSessions.preview,1);
 assert.deepEqual(r.inactive30mGaps,{attemptNoBrowserConfirmation:1});assert.equal(r.linkedReceiptSessions,1);
 assert.doesNotMatch(JSON.stringify(r),/example|cccccc/);
});
test('payment flags do not count as receipts and cancelled or refunded rows are excluded',()=>{
 assert.ok(verified(goodOrder,receipt,now));
 for(const item of [null,{...receipt,reference:'pay_other'},{...receipt,netPaise:0,refundedPaise:10000},{...receipt,verifiedBy:'test'},{...receipt,refundedPaise:1}])assert.equal(verified(goodOrder,item,now),false);
 assert.equal(verified({...goodOrder,status:'cancelled'},receipt,now),false);
 assert.equal(verified({...goodOrder,paid:'refunded'},receipt,now),false);
});
test('read-only reports use non-overlapping windows and never add the secondary stream',async()=>{
 const query=[];
 const tables={traffic:'storetraffics',growth:'growthevents',receipts:'growthreceipts'};
 const db={collection(name){
   assert.notEqual(name,'growthevents');
   return {aggregate(pipeline){
     assert.equal(pipeline.some(p=>p.$merge||p.$out),false);
     const range=pipeline[0].$match.createdAt;
     if(name!=='adminalertevents') assert.equal(pipeline[0].$match.$nor.some(r=>r.test===true),true);
     if(name==='orders') {
       query.push(range);
       return range.$lt.getTime()===now.getTime()?[{...goodOrder,growthSession:sessions,createdAt:when,provider:'order_valid',proof:[receipt]}]:[];
     }
     const rows=name==='storetraffics'?[{_id:sessions,detailed:true,n:1,actions:['visit'],last:when}]:
       name==='adminalertevents'?[{statuses:['confirmed','accepted']},{statuses:[]}]:name==='websiteenquiries'?[{_id:'contact',records:1,notified:1,stl:1}]:[];
     return {toArray:async()=>rows};
   }, find(){return []},countDocuments(){return 0}};
 }};
 const r=await report(db,tables,{},now);
 assert.equal(+query[0].$gte,+query[1].$lt);assert.equal(+query[0].$lt-+query[1].$gte,14*86400000);
 assert.equal(r.latest.store.verifiedNetReceipts,1);assert.equal(r.previous.store.orders,0);
 assert.equal(r.latest.submittedForms.stl,1);assert.equal(r.enquiryAlertsLast7Days.records,2);
 assert.equal(r.latest.consented.linkedReceiptSessions,1);
 assert.doesNotMatch(JSON.stringify(r),/pay_valid|order_valid|ccccccc/);
});
test('Razorpay pending totals exclude cancelled and offline orders, and expose only aggregate buyer counts',async()=>{
 const base={method:'razorpay',status:'pending',paid:'pending',pendingEmail:' Buyer@Example.org ',createdAt:new Date(+now-86400000),proof:[]};
 const rows=[
   {...base,total:10.01}, {...base,total:99.99,pendingEmail:'buyer@example.org'},
   {...base,total:20,pendingEmail:null}, {...base,total:45.50,status:'confirmed',pendingEmail:'second@example.org'},
   {...base,total:90,status:'cancelled'}, {...base,total:90,method:'cod'}, {...base,total:90,method:'whatsapp'},
   {...base,total:100,paid:'paid'}, {...base,status:'private value',paid:'hidden status',total:11}
 ];
 const db={collection(name){return {
   aggregate(pipeline){
     if(name!=='orders') return {toArray:async()=>[]};
     const [filter,field,fallback]=pipeline[1].$project.pendingEmail.$cond;
     assert.deepEqual(filter.$and,[{$eq:['$payment.method','razorpay']},{$eq:['$payment.status','pending']},{$ne:['$status','cancelled']}]);
     assert.equal(field,'$customer.email');assert.equal(fallback,null);
     return +pipeline[0].$match.createdAt.$lt===+now?rows:[{...base,total:null,pendingEmail:'malformed'}];
   },find:()=>[],countDocuments:async()=>0
 }}};
 const r=await report(db,{traffic:'storetraffics',growth:'growthevents',receipts:'growthreceipts'},{},now);
 const store=r.latest.store;
 assert.equal(store.pending24h,4);assert.equal(store.byStatus.razorpay_pending,4);
 assert.deepEqual(store.razorpay.byLifecycleAndPayment,{pending_pending:3,confirmed_pending:1,cancelled_pending:1,pending_paid:1,unknown_unknown:1});
 assert.deepEqual(store.razorpay.paymentPending,{orders:4,distinctEmails:2,missingEmail:1,orderValueINR:175.5,invalidTotals:0});
 assert.deepEqual(store.razorpay.bothPending,{orders:3,distinctEmails:1,missingEmail:1,orderValueINR:130,invalidTotals:0});
 assert.deepEqual(r.previous.store.razorpay.bothPending,{orders:1,distinctEmails:0,missingEmail:1,orderValueINR:null,invalidTotals:1});
 assert.doesNotMatch(JSON.stringify(r),/@|example|malformed|private value|hidden status/i);
});
test('failed payment labels use allowlisted reasons only and omit descriptions and personal data',async()=>{
 const env={RAZORPAY_KEY_ID:'rzp_live_testing',RAZORPAY_KEY_SECRET:'not-real'};
 const reasons=['bank_account_invalid','payment_timed_out','invalid_vpa','insufficient_funds','card_declined','buyer@example.org','__proto__'];
 const rows=reasons.map((_,i)=>({at:when,provider:'order_private'+i,paid:false,amount:10000,scope:'store'}));
 const send=async url=>{
   const i=rows.findIndex(r=>url.includes('/'+r.provider+'/'));
   const p={order_id:rows[i].provider,id:'pay_private',amount:10000,currency:'INR',captured:false,status:'failed',
     error_reason:reasons[i],error_description:'sensitive details'};
   return {ok:true,json:async()=>({items:[p]})};
 };
 const r=await gateway(rows,env,send);
 assert.deepEqual(r.store,{failed_bank_account_invalid:1,failed_payment_timed_out:1,failed_invalid_vpa:1,failed_insufficient_funds:1,failed_card_declined:1,failed_other:2});
 assert.doesNotMatch(JSON.stringify(r),/@|private|sensitive|__proto__/);
});
test('gateway permits GET only, detects unposted capture, hides sensitive details and caps calls',async()=>{
 const env={RAZORPAY_KEY_ID:'rzp_live_testing',RAZORPAY_KEY_SECRET:'not-real'};
 const rows=Array.from({length:16},(_,i)=>({at:new Date(+when-i),provider:'order_test'+i,paid:false,amount:10000,scope:'store'}));
 let calls=0;
 const send=async(url,o)=>{
   assert.equal(o.method,'GET');assert.equal(o.redirect,'error');assert.match(url,/^https:\/\/api\.razorpay\.com\/v1\/orders\/order_test\d+\/payments$/);
   let p={order_id:rows[calls].provider,id:'pay_hidden',amount:10000,currency:'INR',captured:true,status:'captured',amount_refunded:0};
   if(calls===1)p={...p,captured:false,status:'failed',error_reason:'sensitive user text'};
   if(calls===2)p={...p,test:true};
   calls++;
   return {ok:true,json:async()=>({items:[p],count:1})};
 };
 assert.equal(await gateway(rows,{...env,RAZORPAY_KEY_ID:'rzp_test_a'},send),'live keys unavailable');
 const r=await gateway([rows[0],...rows],env,send);
 assert.equal(calls,12);assert.equal(r.checked,12);assert.equal(r.store.captured_local_status_mismatch,10);
 assert.equal(r.store.failed_other,1);assert.equal(r.store.check_data,1);
 assert.doesNotMatch(JSON.stringify(r),/pay_hidden|sensitive|not-real|rzp_live/);
});
