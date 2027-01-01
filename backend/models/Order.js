const mongoose = require('mongoose');

const orderItemSchema = new mongoose.Schema({
  productId:   { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
  name:        { type: String, required: true },
  // Products without sizes (mugs, keychains …) have no size — it used to be `required`, which made every
  // such gift fail at checkout.
  size:        { type: String, default: '' },
  // These were sent by the checkout but silently dropped because the schema did not define them.
  colour:      { type: String },
  colourHex:   { type: String },
  measurements:{ type: mongoose.Schema.Types.Mixed },
  price:       { type: Number, required: true },
  qty:         { type: Number, required: true, min: 1 },
  image:       { type: String },
  // Customised gifts: the customer's instructions (text / photo notes), entered at checkout
  isCustomised:       { type: Boolean, default: false },
  customisation:      { type: String, maxlength: 8500 },
  customisationLater: { type: Boolean, default: false }   // "I'll send my design / photo on WhatsApp"
}, { _id: false });

const orderSchema = new mongoose.Schema({
  orderNumber: { type: String, unique: true },

  // Customer
  customer: {
    name:    { type: String, required: true },
    email:   { type: String, required: true },
    phone:   { type: String, required: true }
  },

  // Shipping address
  address: {
    line1:   { type: String, required: true },
    line2:   { type: String },
    city:    { type: String, required: true },
    state:   { type: String, required: true },
    pincode: { type: String, required: true }
  },

  items:       { type: [orderItemSchema], required: true },
  couponCode:  { type: String, maxlength: 32 },
  discount:    { type: Number, min: 0 },
  subtotal:    { type: Number, required: true },
  shippingFee: { type: Number, default: 0 },
  total:       { type: Number, required: true },
  growthSession: { type: String, match: /^[a-f0-9]{32}$/, immutable: true, select: false },

  // Payment
  payment: {
    method:    { type: String, enum: ['razorpay', 'cod', 'whatsapp'], default: 'razorpay' },
    status:    { type: String, enum: ['pending', 'paid', 'failed', 'refunded'], default: 'pending' },
    razorpayOrderId:   { type: String },
    razorpayPaymentId: { type: String }
  },

  // Non-authoritative browser checkout hints, never used as payment status.
  paymentDiagnostics: { openedAt: Date, closedAt: Date, failedAt: Date, reviewAt: Date },

  // Fulfillment
  status:     {
    type: String,
    enum: ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'],
    default: 'pending'
  },
  trackingId:  { type: String },
  trackingUrl: { type: String, maxlength: 2048 },
  trackingEmailStatus: { type: String, enum: ['sending', 'sent', 'unconfirmed'] },
  trackingEmailProvider: { type: String, enum: ['Brevo', 'SMTP'] },
  trackingEmailAt: { type: Date },
  trackingEmailIssue: { type: String, enum: ['invalid', 'configuration', 'authentication', 'rejected', 'partial', 'unknown'] },
  trackingEmailAttempt: { type: String, select: false },
  courier:     { type: String, default: 'Blue Dart' },
  notes:       { type: String }

}, { timestamps: true });
orderSchema.index({ 'payment.status': 1, createdAt: 1 });
orderSchema.index({ growthSession: 1 }, { sparse: true });
// Newly created documents include unselected fields until the next query.
orderSchema.set('toJSON', { transform(_doc, data) { delete data.growthSession; return data; } });

// Seed once per process from the highest stored number, including gaps from
// deletions. Concurrent saves share the read and reserve numbers synchronously.
let lastReserved = 1000;
let seed;
orderSchema.pre('save', async function() {
  if (this.orderNumber) return;
  seed ??= this.constructor.findOne({ orderNumber: /^SNR[0-9]{5,}$/ })
    .select('orderNumber -_id').sort({ orderNumber: -1 })
    .collation({ locale: 'en', numericOrdering: true }).lean().exec()
    .catch(err => { seed = undefined; throw err; });
  const latest = await seed;
  const next = Math.max(lastReserved, latest ? Number(latest.orderNumber.slice(3)) : 1000) + 1;
  if (!Number.isSafeInteger(next)) throw new Error('Invalid order sequence');
  lastReserved = next;
  this.orderNumber = `SNR${String(next).padStart(5, '0')}`;
});

// A second app instance can win the same number. Retry only a conflict on
// the unique orderNumber index, never an ambiguous write or another error.
orderSchema.statics.createForCheckout = async function(data) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await this.create(data);
    } catch (err) {
      if (err.code !== 11000 || !err.keyPattern?.orderNumber) throw err;
      seed = undefined;
      if (attempt >= 4) throw err;
    }
  }
};

module.exports = mongoose.model('Order', orderSchema);
