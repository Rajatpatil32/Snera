'use strict';
const mongoose = require('mongoose');
// Called only from the authenticated webhook after a fresh live provider read.
// Never send a link by webhook or return the buyer's private recovery token.
module.exports = async function settleKit(p) {
  if (![15000,25000,14900,30000].includes(p?.amount) || p.currency !== 'INR' || p.captured !== true ||
      !['captured','refunded'].includes(p.status) || !/^pay_[a-zA-Z0-9]{1,64}$/.test(p.id) ||
      !/^order_[a-zA-Z0-9]{1,64}$/.test(p.order_id) || p.test === true ||
      p.livemode === false || (p.mode != null && p.mode !== 'live') ||
      !Number.isSafeInteger(p.amount_refunded) || p.amount_refunded<0 || p.amount_refunded>p.amount ||
      (!p.amount_refunded && (p.refund_status!=null || p.status==='refunded')) ||
      !Number.isSafeInteger(p.created_at) || p.created_at<=0 || p.created_at*1000>Date.now()+60000) return;
  const paidAt = new Date(p.created_at*1000);
  const status = p.amount_refunded===p.amount ? 'refunded' : p.amount_refunded ? 'partial_refund' : 'paid';
  // Exact payment and amount. A delayed capture or smaller refund must never
  // move a refunded order back into an eligible download state.
  const filter = {orderId:p.order_id, amount:p.amount, createdAt:{$lt:new Date(+paidAt+1000)},
    $or:[{status:'pending',paymentId:null},{status:'paid',paymentId:p.id}]};
  // A ₹300 capture belongs to the one row with this unique provider order ID.
  // Its recorded kit is immutable. A ₹149 receipt belongs only to legacy V2.
  if (p.amount===14900) filter.kit='gravity-v2';
  if (p.amount===30000) filter.kit={$in:['gravity-v2','pocket5-snap']};
  if (p.amount_refunded) filter.$or.push({status:'partial_refund',paymentId:p.id,refunded:{$lte:p.amount_refunded}});
  await mongoose.connection.collection('stlorders').updateOne(filter,
    {$set:{status,paidAt,paymentId:p.id,refunded:p.amount_refunded}}, {maxTimeMS:5000});
};
