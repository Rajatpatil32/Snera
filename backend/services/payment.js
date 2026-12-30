/**
 * SNERA Razorpay Payment Service
 * Handles order creation, payment verification, and refunds
 */

const crypto = require('crypto');

function getRazorpay() {
  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
    throw new Error('Razorpay keys not configured. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to .env');
  }
  const Razorpay = require('razorpay');
  return new Razorpay({
    key_id:     process.env.RAZORPAY_KEY_ID,
    key_secret: process.env.RAZORPAY_KEY_SECRET,
  });
}

/**
 * Create a Razorpay order (called before checkout payment)
 * @param {number} amount  - Amount in INR (not paise)
 * @param {string} receipt - Internal reference (order number)
 */
async function createRazorpayOrder(amount, receipt) {
  const razorpay = getRazorpay();
  const order = await razorpay.orders.create({
    amount:   Math.round(amount * 100), // convert to paise
    currency: 'INR',
    receipt:  receipt,
    notes:    { source: 'SNERA', brand: 'snera.in' },
  });
  return order;
}

/**
 * Verify Razorpay payment signature (HMAC SHA256)
 * Must be called after payment success on frontend
 */
function verifyPaymentSignature({ razorpayOrderId, razorpayPaymentId, razorpaySignature }) {
  const body      = razorpayOrderId + '|' + razorpayPaymentId;
  const expected  = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(body)
    .digest('hex');
  return typeof razorpaySignature === 'string' && /^[a-f0-9]{64}$/i.test(razorpaySignature) && crypto.timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(razorpaySignature,'hex'));
}

async function gatewayRead(path) {
  const { RAZORPAY_KEY_ID: keyId, RAZORPAY_KEY_SECRET: secret } = process.env;
  if (!keyId || !secret) throw Error('Payment verification unavailable');
  const response = await fetch('https://api.razorpay.com/v1/' + path, {
    method: 'GET', redirect: 'error', signal: AbortSignal.timeout(5000),
    headers: { Authorization: 'Basic ' + Buffer.from(keyId + ':' + secret).toString('base64'), Accept: 'application/json' },
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw Error('Payment verification unavailable');
  }
  return response.json();
}

const live = item => item && (item.mode === undefined || item.mode === 'live') &&
  (item.livemode === undefined || item.livemode === true) && (item.test === undefined || item.test === false);

// Only a complete, consistent history of zero attempts or failed attempts can
// reopen an existing provider order. These reads never authorize or capture.
async function paymentRetryState(order) {
  const id = order.payment?.razorpayOrderId;
  const amount = Math.round(order.total * 100);
  if (typeof id !== 'string' || !/^order_[a-zA-Z0-9]{1,64}$/.test(id) ||
      !Number.isSafeInteger(amount) || amount <= 0 || !order.orderNumber) return 'review';
  if (!/^rzp_live_[a-zA-Z0-9]+$/.test(process.env.RAZORPAY_KEY_ID)) throw Error('Live checkout unavailable');
  const [remote, list] = await Promise.all([
    gatewayRead('orders/' + id), gatewayRead('orders/' + id + '/payments'),
  ]);
  if (!live(remote) || remote.id !== id || remote.receipt !== order.orderNumber ||
      remote.currency !== 'INR' || remote.amount !== amount || !live(list) ||
      !Array.isArray(list.items) || list.count !== list.items.length || list.count !== remote.attempts ||
      new Set(list.items.map(p => p?.id)).size !== list.count ||
      !list.items.every(p => live(p) && typeof p.id === 'string' && /^pay_[a-zA-Z0-9]{1,64}$/.test(p.id) &&
        p.order_id === id && p.currency === 'INR' && p.amount === amount &&
        (p.amount_refunded === undefined || p.amount_refunded === 0) && p.refund_status == null)) return 'review';
  if (list.items.some(p => p.status === 'captured' && p.captured === true)) return 'paid';
  if (list.items.some(p => ['created', 'authorized'].includes(p.status) && p.captured === false)) return 'pending';
  if (remote.status !== (list.count ? 'attempted' : 'created') || remote.amount_paid !== 0 ||
      remote.amount_due !== amount || !list.items.every(p => p.status === 'failed' && p.captured === false)) return 'review';
  return 'unpaid';
}

// A signed checkout callback identifies a payment, but only an exact captured
// provider payment is sufficient to fulfil the order. Read only; never capture,
// refund, create another charge, or trust monetary fields from the browser.
async function capturedPaymentState(order, paymentId) {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const providerOrder = order.payment?.razorpayOrderId;
  if (order.payment?.method !== 'razorpay' ||
      typeof paymentId !== 'string' || !/^pay_[a-zA-Z0-9]{1,64}$/.test(paymentId) ||
      typeof providerOrder !== 'string' || !/^order_[a-zA-Z0-9]{1,64}$/.test(providerOrder)) return 'invalid';
  const p = await gatewayRead('payments/' + paymentId);
  const paise = Math.round(order.total * 100);
  if (!p || p.id !== paymentId || p.order_id !== providerOrder || p.currency !== 'INR' ||
      !Number.isSafeInteger(paise) || paise <= 0 || p.amount !== paise ||
      p.amount_refunded !== 0 || (p.refund_status != null) ||
      (keyId.startsWith('rzp_live_') && (p.test === true || p.livemode === false ||
        (p.mode != null && p.mode !== 'live')))) return 'invalid';
  if (p.status === 'captured' && p.captured === true) return 'captured';
  if (['created', 'authorized'].includes(p.status) && p.captured === false) return 'pending';
  return 'invalid';
}

module.exports = { createRazorpayOrder, verifyPaymentSignature, capturedPaymentState, paymentRetryState };
