'use strict';
const mongoose = require('mongoose');

// This collection contains verified money only. Pending orders and payment
// attempts never create a receipt. No customer fields or raw gateway payloads.
const paise = { type: Number, required: true, min: 0, validate: Number.isSafeInteger };
const schema = new mongoose.Schema({
  orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, unique: true },
  method: { type: String, required: true, enum: ['razorpay', 'cod', 'whatsapp'] },
  reference: { type: String, required: true, select: false },
  amountPaise: { ...paise, min: 1 },
  refundedPaise: paise,
  netPaise: paise,
  paidAt: { type: Date, required: true, index: true },
  paidAtBasis: { type: String, required: true, enum: ['payment_created', 'offline_receipt'] },
  verifiedAt: { type: Date, required: true },
  verifiedBy: { type: String, required: true, select: false },
  source: { type: String, required: true, enum: ['webhook', 'reconciliation', 'offline'] },
  lastEventHash: { type: String, select: false },
}, { timestamps: true });

schema.index({ method: 1, reference: 1 }, { unique: true });
module.exports = mongoose.model('GrowthReceipt', schema);
