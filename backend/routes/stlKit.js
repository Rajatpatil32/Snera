'use strict';
const express = require('express');
const fs = require('node:fs');
const crypto = require('node:crypto');
const mongoose = require('mongoose');
const limit = require('../middleware/requestLimit');
const Review = require('../models/StoreReview');
const stlReviews = require('../services/stlReviews');
const { createRazorpayOrder, verifyPaymentSignature, capturedPaymentState } = require('../services/payment');

// Each mounted kit closes over its own trusted release, offer and download.
// Existing Chalisa purchases keep their original URLs, terms and recovery keys.
function createKit(kit, filename, asset = null) {
const router = express.Router();
const root = '/var/lib/snera-downloads/chalisa';
const digest = asset ? asset.digest : '30d62819214ebf1ca5f457d8c21f867a42552fe17730543dbd5d8e2150ebe2f2';
const bytes = asset ? asset.bytes : 16755579;
const price = asset ? asset.price : 250, amount = price * 100;
// Only the originating kit may recover a legacy receipt. Pocket 5 starts at ₹300.
const amounts = kit === 'chalisa' ? [15000,amount] : kit === 'gravity-v2' ? [14900,amount] : [amount];
const kitFilter = asset ? {kit} : {};
const lifetime = 7 * 86400000;
const licences = asset ? ['personal'] : ['personal', 'commercial-print'];
const sha = data => crypto.createHash('sha256').update(data).digest('hex');
const validOrder = id => typeof id === 'string' && /^order_[a-zA-Z0-9]{1,64}$/.test(id);
const validPayment = id => typeof id === 'string' && /^pay_[a-zA-Z0-9]{1,64}$/.test(id);
const live = value => value && typeof value === 'object' && value.test !== true && value.livemode !== false && (value.mode == null || value.mode === 'live');
const configured = () => /^rzp_live_[A-Za-z0-9]+$/.test(process.env.RAZORPAY_KEY_ID || '') && !!process.env.RAZORPAY_KEY_SECRET?.trim() && mongoose.connection.readyState === 1;
const orders = () => mongoose.connection.collection('stlorders');
const errors = {
  INVALID:[400,'Please check your download or checkout details.'],
  ALREADY_REVIEWED:[409,'This purchase already has a review.'],
  LICENCE_CHANGED:[409,'The licence has changed. Review the current terms before paying.'],
  BUSY:[409,'Your order is being prepared. Check again shortly.'],
  NOT_FOUND:[404,'No STL order found for this browser key.'],
  EXPIRED:[410,'The recovery period has ended. Contact SNERA for help.'],
  PAYMENT_PENDING:[409,'Payment is being checked. Do not pay again.'],
  PAYMENT_REQUIRED:[402,'No captured payment found yet. If debited, do not pay again.'],
  REVIEW:[409,'This order needs support. Do not pay again.'],
  UNAVAILABLE:[503,'Download service temporarily unavailable. If debited, retry the download only.'],
};
function stop(code) { throw Object.assign(new Error('STL'), {kitCode:code}); }
function failure(res,code) { const [status,error]=errors[code];return res.status(status).json({code,error}); }
function protect(fn) {
  return async (req,res) => {
    try { await fn(req,res); }
    catch(e) { if (!res.headersSent) failure(res,Object.hasOwn(errors,e?.kitCode)?e.kitCode:'UNAVAILABLE'); }
  };
}

// Share an immutable, verified buffer for simultaneous requests. Opening and checking
// the same file handle protects against renames during publication or rollback.
let cached;
async function read(privateZip) {
  if (asset) {
    if (!privateZip) return 'personal';
    if (cached) return cached;
    const zip = await asset.read(mongoose.connection.collection('stlassets'));
    if (!Buffer.isBuffer(zip) || zip.length !== bytes || sha(zip)!==digest) stop('UNAVAILABLE');
    cached=zip;
    return zip;
  }
  const handle=await fs.promises.open(root+(privateZip?'.zip':'.licence'),fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
  try {
    const s=await handle.stat();
    if (!s.isFile() || (privateZip?s.size!==bytes:s.size>32)) stop('UNAVAILABLE');
    const stamp=[s.dev,s.ino,s.ctimeMs,s.mtimeMs].join(':');
    if (privateZip && cached?.stamp===stamp) return cached.data;
    const data=await handle.readFile();
    if (!privateZip) {
      const value=data.toString('utf8').replace(/\r?\n$/,'');
      if (!licences.includes(value)) stop('UNAVAILABLE');
      return value;
    }
    if (data.length!==bytes || sha(data)!==digest) stop('UNAVAILABLE');
    cached={stamp,data};
    return data;
  } finally { await handle.close(); }
}
async function get(path,checkOnly=false) {
  if (!configured()) stop('UNAVAILABLE');
  const credentials=process.env.RAZORPAY_KEY_ID+':'+process.env.RAZORPAY_KEY_SECRET;
  const response=await fetch('https://api.razorpay.com/v1/'+path,{
    method:'GET',redirect:'error',signal:AbortSignal.timeout(5000),
    headers:{Authorization:'Basic '+Buffer.from(credentials).toString('base64'),Accept:'application/json'}
  });
  if (checkOnly || !response.ok) {
    await response.body?.cancel();
    if (!response.ok) stop('UNAVAILABLE');
    return;
  }
  return response.json();
}
let check, verifiedUntil=0;
async function offer() {
  if (!configured()) stop('UNAVAILABLE');
  const licence=await read(false);
  await read(true);
  // Authenticate read access with an unused receipt. Never import any order details.
  if (Date.now()>=verifiedUntil) {
    check??=get('orders?count=1&receipt=STLCHECK'+crypto.randomBytes(8).toString('hex'),true)
      .then(()=>{verifiedUntil=Date.now()+60000;}).finally(()=>{check=null;});
    await check;
  }
  return licence;
}
let indexed;
async function prepare() {
  indexed??=orders().createIndexes([
    {key:{orderId:1},unique:true,sparse:true},{key:{paymentId:1},unique:true,sparse:true},
    {key:{createdAt:1}},
  ]).catch(e=>{indexed=null;throw e;});
  await indexed;
}
function parse(req,keys) {
  const b=req.body;
  if (!b || typeof b.token!=='string' || !/^[a-f0-9]{64}$/.test(b.token) ||
      Object.keys(b).some(k=>k!=='token'&&!keys.includes(k))) stop('INVALID');
  return sha(b.token);
}
function inspect(row) {
  if (!row) stop('NOT_FOUND');
  if (!(row.createdAt instanceof Date) || !Number.isFinite(+row.createdAt) || +row.createdAt>Date.now() ||
      !licences.includes(row.licence) || !amounts.includes(row.amount) || (row.kit ?? 'chalisa') !== kit || row.digest!==digest ||
      (row.refunded!=null && row.refunded!==0)) stop('REVIEW');
  if (Date.now()-row.createdAt>=lifetime) stop('EXPIRED');
  if (row.status==='creating' && Date.now()-row.createdAt<60000) stop('BUSY');
  if (!validOrder(row.orderId) || !['pending','paid'].includes(row.status) ||
      (row.status==='paid' ? !validPayment(row.paymentId) : row.paymentId!=null)) stop('REVIEW');
}
// A missing capture in the attempts list alone is inconclusive. The order and
// its attempts may update at different times when a bank returns a late result.
async function confirmUnpaid(row,count) {
  const amount = row.amount;
  const remote=await get('orders/'+row.orderId);
  if (!live(remote) || remote.id!==row.orderId || remote.receipt!==row.reference ||
      remote.amount!==amount || remote.currency!=='INR') stop('REVIEW');
  if (remote.amount_paid!==0 || remote.amount_due!==amount || remote.attempts!==count ||
      remote.status!==(count===0?'created':'attempted')) stop('PAYMENT_PENDING');
  return false;
}
// A browser key allows checking just its own provider order, never arbitrary IDs.
// Recheck even previously paid downloads so a full or partial refund blocks access.
async function confirm(row,proof) {
  const amount = row.amount;
  let pid=row.paymentId;
  if (proof) {
    const {razorpay_payment_id:p,razorpay_order_id:o,razorpay_signature:s}=proof;
    if (!validPayment(p) || o!==row.orderId || (pid && pid!==p) ||
        !verifyPaymentSignature({razorpayOrderId:row.orderId,razorpayPaymentId:p,razorpaySignature:s})) stop('INVALID');
    pid=p;
  }
  if (!pid) {
    const list=await get('orders/'+row.orderId+'/payments');
    if (!live(list) || !Array.isArray(list.items) || list.items.length!==list.count || list.count>100 ||
        new Set(list.items.map(p=>p?.id)).size!==list.count ||
        !list.items.every(p=>live(p)&&validPayment(p.id)&&p.order_id===row.orderId&&p.amount===amount&&p.currency==='INR'&&
          p.refund_status==null&&(p.amount_refunded===0||p.amount_refunded==null))) stop('REVIEW');
    const attempts=list.items.filter(p=>p.status!=='failed' || p.captured!==false);
    if (!attempts.length) return confirmUnpaid(row,list.count);
    if (attempts.length>1) stop('REVIEW');
    pid=attempts[0].id;
  }
  const state=await capturedPaymentState({total:amount / 100,payment:{method:'razorpay',razorpayOrderId:row.orderId}},pid);
  if (state==='pending') stop('PAYMENT_PENDING');
  if (state!=='captured') stop('REVIEW');
  const updates=await orders().updateOne({_id:row._id,orderId:row.orderId,status:'pending',amount,digest,...kitFilter,licence:row.licence},
    {$set:{status:'paid',paymentId:pid,paidAt:new Date()}});
  if (!updates.modifiedCount && !await orders().findOne({_id:row._id,orderId:row.orderId,status:'paid',paymentId:pid,amount,digest,...kitFilter,licence:row.licence})) stop('REVIEW');
  return pid;
}

router.use((_req,res,next)=>{res.set({'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'});next();});
router.get('/status',limit({limit:90}),async(_req,res)=>{
  let licence=null;
  try { licence=await offer(); } catch { /* unconfigured or temporarily offline */ }
  return res.json({available:licence!==null,licence,price});
});
function guard(req,res,next){
  if (!['https://snera.in','https://www.snera.in'].includes(req.get('Origin')) ||
      !req.is('application/json') || Object.keys(req.query||{}).length) return failure(res,'INVALID');
  return next();
}
const parseBody=express.json({limit:'1kb',inflate:false,strict:true});
if (!asset) router.get('/reviews',limit({limit:90}),protect(async(_req,res)=>{
  if(mongoose.connection.readyState!==1)stop('UNAVAILABLE');
  return res.json(await stlReviews.approved(Review));
}));
if (!asset) router.post('/reviews',limit({limit:12}),guard,parseBody,protect(async(req,res)=>{
  const _id=parse(req,['author','stars','text','consent']);
  const review=stlReviews.submission(req.body);
  if(!review)stop('INVALID');
  if(!configured())stop('UNAVAILABLE');
  const row=await orders().findOne({_id});
  inspect(row);
  const paymentId=await confirm(row);
  if(!paymentId)stop('PAYMENT_REQUIRED');
  // A refund may have arrived while the gateway confirmation was in flight.
  const current=await orders().findOne({_id,orderId:row.orderId,status:'paid',paymentId,...kitFilter,licence:row.licence});
  if(!current)stop('REVIEW');
  inspect(current);
  if(stlReviews.containsIdentifier(review,[req.body.token,_id,current.reference,current.orderId,paymentId]))stop('INVALID');
  // A distinct, deterministic review ID also handles simultaneous submissions.
  // Neither the recovery key nor the gateway identifiers enter StoreReview.
  try {
    await Review.create({...review,_id:'stl:'+sha('review:'+current.orderId)});
  } catch(err) {
    if(err?.code===11000)stop('ALREADY_REVIEWED');
    throw err;
  }
  return res.status(201).json({submitted:true});
}));
router.post('/order',limit({limit:10}),guard,parseBody,protect(async(req,res)=>{
  const _id=parse(req,['licence']),licence=req.body.licence;
  if (!licences.includes(licence)) stop('INVALID');
  if (licence!==await offer()) stop('LICENCE_CHANGED');
  await prepare();
  let row=await orders().findOne({_id});
  let paid=false;
  if (row) {
    inspect(row);
    if (row.licence!==licence) stop('LICENCE_CHANGED');
    paid=!!await confirm(row);
  } else {
    // Reserve before calling Razorpay. An ambiguous response stays under review
    // for support instead of opening a second payment on a network retry.
    const reference='STL-'+crypto.randomBytes(12).toString('hex').toUpperCase();
    row={_id,reference,amount,digest,licence,...kitFilter,status:'creating',createdAt:new Date()};
    try { await orders().insertOne(row); } catch(e) { if(e.code===11000)stop('BUSY');throw e; }
    try {
      const r=await createRazorpayOrder(price,reference);
      if (!live(r)||!validOrder(r.id)||r.amount!==amount||r.currency!=='INR'||r.receipt!==reference||
          r.status!=='created'||r.amount_paid!==0||r.amount_due!==amount) stop('REVIEW');
      const result=await orders().updateOne({_id,status:'creating'},{$set:{orderId:r.id,status:'pending'}});
      if (!result.modifiedCount) stop('REVIEW');
      row.orderId=r.id;
    } catch {
      await orders().updateOne({_id,status:'creating'},{$set:{status:'needs_review'}});
      stop('REVIEW');
    }
  }
  res.json({key:process.env.RAZORPAY_KEY_ID,orderId:row.orderId,reference:row.reference,amount:row.amount,paid});
}));
router.post('/download',limit({limit:20}),guard,parseBody,protect(async(req,res)=>{
  const fields=['razorpay_order_id','razorpay_payment_id','razorpay_signature'];
  const _id=parse(req,fields);
  if (!configured()) stop('UNAVAILABLE');
  const row=await orders().findOne({_id});
  inspect(row);
  const proof=fields.some(k=>Object.hasOwn(req.body,k))?req.body:null;
  const paymentId=await confirm(row,proof);
  if (!paymentId) stop('PAYMENT_REQUIRED');
  const zip=await read(true);
  // A refund webhook may have arrived while the private ZIP was being checked.
  const current=await orders().findOne({_id,orderId:row.orderId,status:'paid',paymentId,...kitFilter,licence:row.licence});
  if (!current) stop('REVIEW');
  inspect(current);
  res.set({'Content-Type':'application/zip','Content-Disposition':`attachment; filename="${filename}"`,
    'Content-Length':String(zip.length),'X-Robots-Tag':'noindex, nofollow'});
  res.end(zip);
}));
router.use((_err,_req,res,_next)=>failure(res,'INVALID'));
return router;
}
module.exports = createKit('chalisa', 'SNERA-Hanuman-Chalisa-STL-Kit.zip');
module.exports.forGravity = asset => createKit('gravity-v2', 'SNERA-Gravity-V2.zip', asset);
module.exports.forPocket5 = asset => {
  if (asset?.price !== 300 || typeof asset.read !== 'function') throw Error('Invalid Pocket 5 release');
  return createKit('pocket5-snap', 'SNERA-Pocket5-Snap-04mm.zip', asset);
};

module.exports.forCube = asset => {
  if (asset?.price !== 299 || typeof asset.read !== 'function') throw Error('Invalid cube release');
  return createKit('chalisa-cube-v3', asset.file, asset);
};
