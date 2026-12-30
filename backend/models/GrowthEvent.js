'use strict';
const mongoose = require('mongoose');

const KINDS = ['visit', 'product', 'cart', 'checkout', 'whatsapp', 'enquiry', 'payment_attempt'];
const CHANNELS = ['organic_search', 'instagram', 'whatsapp', 'referral', 'direct',
  'paid_search', 'paid_social', 'email', 'social', 'other'];
const PATHS = ['/', '/shop', '/product', '/checkout', '/order-success', '/track-order', '/contact',
  '/custom', '/collection', '/blog', '/about', '/privacy-policy', '/refund-policy',
  '/shipping-policy', '/terms', '/size-guide', '/care-guide', '/stl-files', '/personalised-nfc', '/build-your-nfc-pack', '/other'];

// Untrusted browser observations only. Revenue and purchase status are never
// accepted here. Do not persist URLs, referrers, network or customer details.
const schema = new mongoose.Schema({
  eventId: { type: String, required: true, unique: true, match: /^[a-f0-9]{32}$/ },
  session: { type: String, required: true, match: /^[a-f0-9]{32}$/ },
  kind: { type: String, required: true, enum: KINDS },
  channel: { type: String, required: true, enum: CHANNELS },
  campaign: { type: String, default: '', maxlength: 40 },
  path: { type: String, required: true, enum: PATHS },
  productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
  createdAt: { type: Date, default: Date.now, expires: 90 * 86400 },
}, { versionKey: false, strict: 'throw', bufferCommands: false });
schema.index({ session: 1, createdAt: 1 });
schema.index({ kind: 1, createdAt: 1 });
module.exports = mongoose.model('GrowthEvent', schema);
