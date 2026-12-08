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
  customisation:      { type: String, maxlength: 1000 },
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
  subtotal:    { type: Number, required: true },
  shippingFee: { type: Number, default: 0 },
  total:       { type: Number, required: true },

  // Payment
  payment: {
    method:    { type: String, enum: ['razorpay', 'cod', 'whatsapp'], default: 'razorpay' },
    status:    { type: String, enum: ['pending', 'paid', 'failed', 'refunded'], default: 'pending' },
    razorpayOrderId:   { type: String },
    razorpayPaymentId: { type: String }
  },

  // Fulfillment
  status:     {
    type: String,
    enum: ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled'],
    default: 'pending'
  },
  trackingId:  { type: String },                 // Blue Dart tracking ID
  courier:     { type: String, default: 'Blue Dart' },
  notes:       { type: String }

}, { timestamps: true });

// Auto-generate order number
orderSchema.pre('save', async function(next) {
  if (!this.orderNumber) {
    const count = await mongoose.model('Order').countDocuments();
    this.orderNumber = `SNR${String(count + 1001).padStart(5, '0')}`;
  }
  next();
});

module.exports = mongoose.model('Order', orderSchema);