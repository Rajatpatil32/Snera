'use strict';
// An authorised repo writer commits only the SHA-256 of the exact, randomly
// salted request on a separate branch. No admin token or inbox access.
const db = require('mongoose');
const { createHash } = require('node:crypto');
const { add } = require('./outreach');
const { catalogue } = require('./targeting');
const leads = db.connection.collection('growthleads');
const receipts = db.connection.collection('growthimports');
const invalid = () => Object.assign(Error('Bad batch'),{status:400});
const fingerprint = raw => createHash('sha256').update(raw).digest('hex');
const business = name => name.normalize('NFKC').toLowerCase().split(',')[0].replace(/[^\p{L}\p{N}]/gu,'');
async function verify(digest){
  const path='Rajatpatil32/Snera/outreach-proof/proofs/'+digest+'.txt';
  const response=await fetch('https://raw.githubusercontent.com/'+path,{
    redirect:'error',signal:AbortSignal.timeout(12000),headers:{'User-Agent':'SNERA-import/1'}
  });
  if(response.status===404)return false;
  if(!response.ok)throw Error('Proof service unavailable');
  return (await response.text()).trim()==='snera-outreach-v1 '+digest;
}
function prepare(item,products){
  const {name,interest,source,contact,proposal}=item||{};
  if([name,interest,source,contact,proposal].some(v=>typeof v!=='string'||!v.trim()) ||
     name.length>100||interest.length>300||source.length>200||proposal.length>1200||
     !/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(?:[/?#][^\s]*)?$/i.test(source)||
     !business(name)||contact.length>180)throw invalid();
  const email=contact.includes('@')?contact.trim().toLowerCase():'';
  const phone=email?'':contact.replace(/[ +()-]/g,'').replace(/^(?:91|0)(?=\d{10}$)/,'');
  if(email?!/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/.test(email):!/^\d{10}$/.test(phone))throw invalid();
  if((proposal.match(/https?:\/\/[^\s)]+/gi)||[]).some(link=>!link.startsWith('https://snera.in/')))throw invalid();
  const slug=proposal.match(/https:\/\/snera\.in\/product\/([a-z0-9-]+)/i)?.[1];
  const product=products.find(p=>p.slug===slug);
  return {name:name.trim(),source,interest,proposal,email,phone,category:'research',
    segment:product?.category||(/\/custom\//.test(proposal)?'Custom printing':'Research'),
    productSlug:slug,callOnly:!!phone && (contact.startsWith('0')||!/[6-9]/.test(phone[0])||item.callOnly===true)};
}
async function ingest(raw,check=verify){
  if(!Buffer.isBuffer(raw))throw invalid();
  let body;
  try{body=JSON.parse(raw.toString('utf8'))}catch{throw invalid()}
  if(!body||!Number.isSafeInteger(body.created)||Math.abs(Date.now()-body.created)>3*3600000||
    typeof body.nonce!=='string'||!/^[a-f0-9]{64}$/.test(body.nonce)||
    !Array.isArray(body.leads)||!body.leads.length||body.leads.length>40)throw invalid();
  const digest=fingerprint(raw);
  if(!await check(digest))throw Object.assign(Error('Denied'),{status:403});
  const products=await catalogue();
  const batch=body.leads.map(item=>prepare(item,products));
  const prev=await receipts.findOne({_id:digest});
  if(prev?.result)return prev.result;
  const names=new Set();
  for await(const r of leads.find({},{projection:{name:1}}))if(r.name)names.add(business(r.name));
  for(const row of batch){
    const key=business(row.name);
    if(names.has(key))continue;
    try{
      await add({...row,importBatch:digest,businessKey:key},false,true);
      names.add(key);
    }catch(err){if(err.status!==409)throw err}
  }
  const saved=await leads.countDocuments({importBatch:digest});
  const result={received:batch.length,saved,skipped:batch.length-saved};
  await receipts.updateOne({_id:digest},{$setOnInsert:{result,at:new Date()}},{upsert:true});
  return result;
}
async function handler(req,res){
  res.set('Cache-Control','no-store');
  try{res.json(await ingest(req.body))}
  catch(err){res.sendStatus([400,403].includes(err.status)?err.status:503)}
}
module.exports={handler,ingest,fingerprint};
