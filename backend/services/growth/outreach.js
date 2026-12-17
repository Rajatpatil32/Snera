'use strict';
const db = require('mongoose');
const { enabled, problem } = require('./access');
const {catalogue}=require('./targeting');
const Order = require('../../models/Order');
const Receipt = require('../../models/GrowthReceipt');
const leads = db.connection.collection('growthleads');
const clean = (s,n=100) => typeof s==='string' ? s.replace(/[\u0000-\u001f]/g,' ').trim().slice(0,n) : '';
let indexes;
function ready(){
  return indexes ||= Promise.all(['phone','email','orderNumber','businessKey'].map(k =>
    leads.createIndex({[k]:1},{unique:true,sparse:true})
  )).catch(e=>{indexes=null;throw e});
}
async function add(body, inbound=false, discovered=false){
  const phone=clean(body.phone).replace(/[ +()-]/g,'').replace(/^91(?=\d{10}$)/,'');
  const email=clean(body.email,180).toLowerCase();
  const name=clean(body.name) || (inbound?'Website enquiry':'');
  if(!name || (!phone&&!email) || (phone&&!(discovered&&body.callOnly&&/^\d{10}$/.test(phone))&&!/^[6-9]\d{9}$/.test(phone)) ||
     (email&&!/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/.test(email))) throw problem(400,'Enter a name and valid Indian phone or email.');
  const interest=clean(body.interest,300);
  const row={name,interest,...(discovered?{segment:body.segment,productSlug:body.productSlug,category:body.category,city:body.city,proposal:body.proposal}:{}),source:inbound?'Website':clean(body.source,200)||'Manual',stage:'New',version:0,updated:new Date(),
    ...(phone?{phone}:{}),...(email?{email}:{})};
  if(discovered&&body.importBatch)Object.assign(row,{businessKey:body.businessKey,importBatch:body.importBatch,callOnly:body.callOnly});
  await ready();
  try {await leads.insertOne(row)}
  catch(e){
    if(e.code!==11000) throw e;
    if(!inbound) throw problem(409,'Already saved. Search by phone or email.');
    await leads.updateOne({phone,stage:{$ne:'Do not contact'}},{$set:{latest:interest,updated:new Date()},$inc:{version:1}});
  }
}
async function capture(e){
  if(enabled() && e.phone) await add({phone:e.phone,name:e.name,interest:[e.interest,e.quantity,e.message].filter(Boolean).join(' · ')},true);
}
async function paid(numbers){
  const orders=await Order.find({orderNumber:{$in:numbers},status:{$ne:'cancelled'},'payment.status':{$ne:'refunded'}})
    .select('orderNumber total payment.method').lean();
  const map=new Map(orders.map(o=>[String(o._id),o]));
  const result=new Map();
  for(const r of await Receipt.find({orderId:{$in:orders.map(o=>o._id)},netPaise:{$gt:0}}).select('+reference').lean()){
    const o=map.get(String(r.orderId));
    if(o && r.reference && r.paidAt<=new Date() && o.payment.method===r.method && r.amountPaise===Math.round(o.total*100)
      && r.refundedPaise>=0 && Number.isSafeInteger(r.netPaise) && r.netPaise+r.refundedPaise===r.amountPaise)
      result.set(o.orderNumber,r.netPaise);
  }
  return result;
}
async function change(id,b,actor){
  if(!/^[a-f0-9]{24}$/.test(id)||!Number.isSafeInteger(b.version)) throw problem(400,'Invalid record.');
  const filter={_id:new db.Types.ObjectId(id),version:b.version,stage:{$ne:'Do not contact'}};
  const set={updated:new Date(),actor};
  if(b.action==='approve'){
    const current=await leads.findOne(filter);
    if(current?.callOnly&&b.channel==="phone")throw problem(400,"Phone-only contact.");
    if(current?.productSlug && !(await catalogue()).some(p=>p.slug===current.productSlug)) throw problem(409,'This product is no longer available.');
    const draft=typeof b.draft==='string'?b.draft.trim():'';
    if(!draft||draft.length>1200||!['email','phone'].includes(b.channel)||b.permission!==true) throw problem(400,'Review contact permission and message.');
    filter[b.channel]={$exists:true};
    Object.assign(set,{approvedAt:new Date(),draft,channel:b.channel,approvedBy:actor});
  }else{
    if(!['New','Contacted','Interested','Quoted','Closed','Do not contact'].includes(b.stage)) throw problem(400,'Invalid stage.');
    set.stage=b.stage;
    set.notes=clean(b.notes,500);
    set.due=['Closed','Do not contact'].includes(b.stage)?'':clean(b.due);
    if(set.due && !/^\d{4}-\d\d-\d\d$/.test(set.due)) throw problem(400,'Invalid reminder.');
    const number=clean(b.orderNumber).toUpperCase();
    if(number){
      if(!/^SNR\d+$/.test(number)||!(await paid([number])).has(number)) throw problem(400,'No verified net payment for this order.');
      set.orderNumber=number;
    }
  }
  await ready();
  const unset={};
  if(!b.orderNumber && b.action!=='approve') unset.orderNumber=1;
  if(b.action!=='approve') Object.assign(unset,{draft:1,channel:1,approvedAt:1,approvedBy:1});
  try{
    const updated=await leads.findOneAndUpdate(filter,{$set:set,$inc:{version:1},...(Object.keys(unset).length?{$unset:unset}:{})},{returnDocument:'after',includeResultMetadata:false});
    if(!updated) throw problem(409,'Record changed or blocked. Refresh first.');
    return updated;
  }catch(e){if(e.code===11000) throw problem(409,'Order already linked.');throw e}
}
async function list(){
  await ready();
  const rows=await leads.find().sort({updated:-1}).limit(501).toArray();
  const more=rows.length>500;
  if(more) rows.pop();
  const amounts=await paid(rows.map(r=>r.orderNumber).filter(Boolean));
  const products=await catalogue();
  const discovery=await db.connection.collection("growthdiscovery").findOne({_id:"daily"},{projection:{lease:0}});
  return {more,discovery,products,rows:rows.map(r=>({...r,net:amounts.get(r.orderNumber)||0}))};
}
module.exports={add,change,list,capture,paid};
