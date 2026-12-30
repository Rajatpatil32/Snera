'use strict';
const crypto = require('node:crypto');
const Order = require('../../models/Order');
const Receipt = require('../../models/GrowthReceipt');

const fields = '_id createdAt payment total status';
const isOrder = value => typeof value === 'string' && /^order_[A-Za-z0-9]{1,64}$/.test(value);
const isPayment = value => typeof value === 'string' && /^pay_[A-Za-z0-9]{1,64}$/.test(value);
const captured = p => p?.captured === true && ['captured', 'refunded'].includes(p.status);
const live = value => value && (!('mode' in value) || value.mode === 'live') &&
  (!('livemode' in value) || value.livemode === true) && value.test !== true;
const problem = (status, message) => Object.assign(new Error(message), { status, publicMessage: message });

function paymentReadiness() {
  const { RAZORPAY_KEY_ID: id, RAZORPAY_KEY_SECRET: key, RAZORPAY_ACCOUNT_ID: account,
    RAZORPAY_WEBHOOK_SECRET: secret } = process.env;
  const reconciliation = Boolean(/^rzp_live_[A-Za-z0-9]+$/.test(id) && key?.trim());
  const webhook = Boolean(reconciliation && /^acc_[A-Za-z0-9]+$/.test(account) && secret?.trim() && secret !== key);
  return { reconciliation, webhook };
}

// The production connection disables automatic index creation. Do not accept
// any payment until the two uniqueness constraints exist.
let ready;
async function save(order, receipt, eventHash) {
  ready ??= Receipt.createIndexes().catch(err => { ready = undefined; throw err; });
  await ready;
  const { method, reference, amountPaise, refundedPaise, paidAt, source, verifiedBy } = receipt;
  const identity = { orderId: order._id, method, reference, amountPaise, paidAt };
  const change = {
    $setOnInsert: {
      ...identity, source, verifiedBy, verifiedAt: new Date(),
      paidAtBasis: method === 'razorpay' ? 'payment_created' : 'offline_receipt',
    },
    // Use provider cumulative amounts, never increment by a delivery's amount.
    // A replayed or out-of-order capture cannot erase an already posted refund.
    $max: { refundedPaise },
    $min: { netPaise: amountPaise - refundedPaise },
  };
  if (eventHash) change.$set = { lastEventHash: eventHash };
  const update = upsert => Receipt.findOneAndUpdate(identity, change, {
    upsert, returnDocument: 'after', runValidators: true,
  }).lean();
  try {
    return await update(true);
  } catch (err) {
    if (err.code !== 11000) throw err;
    // If the same receipt was inserted concurrently, reapply any newer refund.
    const existing = await update(false);
    if (existing) return existing;
    throw problem(409, 'This order or payment reference already has a different receipt.');
  }
}

function validAmount(order, value) {
  return Number.isSafeInteger(value) && value > 0 && value === Math.round(order.total * 100);
}

// Called only by the owner-authorised explicit receipt confirmation action.
// Never infer payment from delivery, an enquiry, or the WhatsApp redirect.
async function verifyOffline(input, actor) {
  const { orderId, reference, amountPaise, paidAt, method: approvedMethod } = input || {};
  if (typeof actor !== 'string' || !actor.trim()) throw problem(403, 'Admin confirmation required.');
  if (typeof orderId !== 'string' || !/^[a-f0-9]{24}$/i.test(orderId) ||
      typeof reference !== 'string' || !/^[a-z0-9][a-z0-9._/-]{3,79}$/i.test(reference.trim()) ||
      typeof paidAt !== 'string' || !/T.+(?:Z|[+-]\d\d:\d\d)$/.test(paidAt) ||
      !Number.isFinite(Date.parse(paidAt)) || Date.parse(paidAt) > Date.now()) {
    throw problem(400, 'Provide a valid order, receipt reference and payment timestamp.');
  }
  const order = await Order.findById(orderId).select(fields).lean();
  if (!order) throw problem(404, 'Order not found.');
  const method = order.payment?.method;
  if (!['cod', 'whatsapp'].includes(method) || (approvedMethod !== undefined && approvedMethod !== method) ||
      order.status === 'cancelled' || order.payment.status === 'refunded') {
    throw problem(409, 'This order cannot accept an offline receipt.');
  }
  if (!validAmount(order, amountPaise) || Date.parse(paidAt) < +order.createdAt) {
    throw problem(400, 'Confirm the exact order total and payment time.');
  }
  const saved = await save(order, { method, reference: reference.trim().toUpperCase(), amountPaise,
    refundedPaise: 0, paidAt: new Date(paidAt), source: 'offline', verifiedBy: actor });
  return { verified: true, orderId: String(order._id), method, netPaise: saved.netPaise, paidAt: saved.paidAt };
}

// Live API reads only. Never forward the Authorization header through redirects.
async function gateway(path, diagnostic = false) {
  const key = process.env.RAZORPAY_KEY_ID + ':' + process.env.RAZORPAY_KEY_SECRET;
  const response = await fetch('https://api.razorpay.com/v1/' + path, {
    method: 'GET', redirect: 'error', signal: AbortSignal.timeout(3500),
    headers: { Authorization: 'Basic ' + Buffer.from(key).toString('base64'), Accept: 'application/json' },
  });
  if (!response.ok) {
    const details = diagnostic ? await readDiagnosticError(response) : undefined;
    try { await response.body?.cancel(); } catch { /* already consumed or cancelled */ }
    const reason = response.status === 404 ? 'provider_reference_not_found'
      : response.status === 400 ? 'provider_reference_rejected'
      : [401,403].includes(response.status) ? 'provider_access_denied'
      : response.status === 429 ? 'provider_rate_limited' : 'provider_unavailable';
    throw Object.assign(problem(503, 'Payment reconciliation is temporarily unavailable.'), { reason, ...(details ? { diagnostic: details } : {}) });
  }
  return response.json();
}

function validateCaptured(order, payment) {
  const { amount, amount_refunded: refunded, created_at: created, id, order_id: providerOrder } = payment;
  if (!live(payment) || !captured(payment) || !isPayment(id) || !isOrder(providerOrder) ||
      order.payment?.method !== 'razorpay' || order.payment.razorpayOrderId !== providerOrder ||
      (order.payment.razorpayPaymentId && order.payment.razorpayPaymentId !== id) ||
      payment.currency !== 'INR' || !validAmount(order, amount) ||
      !Number.isSafeInteger(refunded) || refunded < 0 || refunded > amount ||
      (payment.status === 'refunded' && refunded === 0) ||
      !Number.isSafeInteger(created) || created <= 0 || created * 1000 > Date.now() + 60000) {
    throw problem(409, 'Unable to match the live payment to the order.');
  }
  return { id, amount, refunded, created };
}

// The direct browser verifier and the webhook compete for the same pending order.
// Only the winning fresh capture can start the usual transactional notifications.
// Recovery scans repair financial state silently, including legacy unpaid orders.
const CONFIRMATION_WINDOW_MS = 60 * 60 * 1000;
const confirmationWarning = () => console.warn('Store payment confirmed; check transactional delivery');
async function afterWebhookCapture(order, payment) {
  // Fetch private fields only for the winner. Recheck a possible cancellation or
  // refund before sending. Never use a name, address or email from the webhook.
  const current = await Order.findOne({
    _id: order._id, status: 'confirmed', total: order.total,
    'payment.method': 'razorpay', 'payment.status': 'paid',
    'payment.razorpayOrderId': payment.order_id, 'payment.razorpayPaymentId': payment.id,
  }).select('orderNumber customer address items subtotal shippingFee discount couponCode total payment status courier trackingId').lean();
  if (!current || !await Receipt.exists({
    orderId: order._id, method: 'razorpay', reference: payment.id, verifiedBy: 'razorpay-live',
    refundedPaise: 0, netPaise: payment.amount, amountPaise: payment.amount,
  })) return;
  // Load on demand: checkoutReminders also imports the payment verifier.
  // Delivery errors must never change paid state or cause duplicate charge retries.
  const dispatch = task => Promise.resolve().then(task).catch(confirmationWarning);
  const reminders = require('../checkoutReminders');
  void dispatch(() => reminders.cancel(current.customer || {}));
  void dispatch(() => require('../adminAlerts').notify('paid'));
  if (reminders.validRecipient(current.customer?.email)) {
    void dispatch(() => require('../email').sendOrderConfirmation(current));
  }
}

async function record(order, payment, source, eventHash) {
  const { id, amount, refunded, created } = validateCaptured(order, payment);
  // Razorpay exposes payment creation time on both endpoints. Verification
  // happens later, so store its timestamp separately from this reporting date.
  const receipt = await save(order, {
    method: 'razorpay', reference: id, amountPaise: amount, refundedPaise: refunded,
    paidAt: new Date(created * 1000), source, verifiedBy: 'razorpay-live',
  }, eventHash);
  // A customer may leave checkout after paying, before the signed browser
  // callback arrives. Confirm the exact unrefunded capture even if an operator
  // has advanced fulfilment; preserve that state and only promote pending.
  // Save the unique receipt first: conflicting references must never confirm.
  // Check persisted cumulative refunds too, so a stale capture cannot revive a
  // previously refunded receipt. The conditional update is safe against a
  // concurrent callback or admin cancellation. Do not send historical emails.
  if (payment.status === 'captured' && refunded === 0 && receipt?.refundedPaise === 0 &&
      receipt.netPaise === amount &&
      ['pending', 'confirmed', 'processing', 'shipped', 'delivered'].includes(order.status) &&
      ['pending', 'failed'].includes(order.payment.status) &&
      created * 1000 >= Math.floor(+order.createdAt / 1000) * 1000) {
    const now = Date.now();
    const fresh = source === 'webhook' && receipt.source === 'webhook' && payment.refund_status == null &&
      order.status === 'pending' && order.payment.status === 'pending' &&
      +order.createdAt >= now - CONFIRMATION_WINDOW_MS && +order.createdAt <= now &&
      created * 1000 >= now - CONFIRMATION_WINDOW_MS && created * 1000 <= now;
    const transition = await Order.updateOne({
      _id: order._id, total: order.total, status: order.status,
      'payment.method': 'razorpay', 'payment.status': { $in: ['pending', 'failed'] },
      'payment.razorpayOrderId': payment.order_id,
      'payment.razorpayPaymentId': { $in: [null, '', id] },
    }, { $set: { ...(order.status === 'pending' ? { status: 'confirmed' } : {}),
      'payment.status': 'paid', 'payment.razorpayPaymentId': id } });
    if (fresh && transition?.modifiedCount === 1) {
      await afterWebhookCapture(order, payment).catch(confirmationWarning);
    }
  }
  return receipt;
}

async function webhook(req, res) {
  if (!paymentReadiness().webhook) return res.sendStatus(503);
  const signature = req.get('x-razorpay-signature') || '';
  if (!Buffer.isBuffer(req.body) || !/^[a-f0-9]{64}$/i.test(signature)) return res.sendStatus(400);
  const expected = crypto.createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET).update(req.body).digest();
  if (!crypto.timingSafeEqual(expected, Buffer.from(signature, 'hex'))) return res.sendStatus(401);
  let event;
  try { event = JSON.parse(req.body); } catch { return res.sendStatus(400); }
  if (event?.account_id !== process.env.RAZORPAY_ACCOUNT_ID || !live(event)) return res.sendStatus(403);
  if (!['payment.captured', 'order.paid', 'refund.processed'].includes(event.event)) return res.sendStatus(204);
  const snapshot = event.payload?.payment?.entity;
  const id = event.event === 'refund.processed' ? event.payload?.refund?.entity?.payment_id : snapshot?.id;
  if (!isPayment(id) || (snapshot && (snapshot.id !== id || !live(snapshot)))) return res.sendStatus(400);
  // Auto-refunds of uncaptured authorisations never generate growth credit.
  if (snapshot?.captured === false && event.event === 'refund.processed') return res.sendStatus(204);
  try {
    const hash = crypto.createHash('sha256').update(req.body).digest('hex');
    // Even a repeated event may need to repair an order if its receipt was
    // saved before an interrupted order update. Recheck the provider and rely
    // on unique receipts plus the conditional order update for idempotency.
    // Webhook is a signal only. Verify the current payment independently.
    const payment = await gateway('payments/' + id);
    if (payment?.id !== id || !captured(payment) || !live(payment) ||
        (snapshot?.order_id && snapshot.order_id !== payment.order_id) ||
        (snapshot?.amount_refunded > payment.amount_refunded) ||
        (event.event === 'refund.processed' && !(payment.amount_refunded > 0))) return res.sendStatus(503);
    if (!isOrder(payment.order_id)) return res.sendStatus(204); // unrelated direct payment
    const order = await Order.findOne({ 'payment.method': 'razorpay', 'payment.razorpayOrderId': payment.order_id })
      .select(fields).lean();
    if (order) await record(order, payment, 'webhook', hash);
    else if (payment.currency==='INR' && payment.amount===15000) {
      // Only a signed, independently retrieved capture can update the kit ledger.
      await require('../stlSettlement')(payment);
    }
    return res.sendStatus(204);
  } catch {
    // Timeout, live data mismatch or DB outage. Let the provider retry.
    return res.sendStatus(503);
  }
}

// Reminders require stronger evidence than the absence of a captured receipt.
// A browser may close while an authorisation is still being processed.
async function isUnpaidForReminder(order) {
  const payment = order?.payment;
  const id = payment?.razorpayOrderId;
  if (!paymentReadiness().reconciliation || order?.status !== 'pending' ||
      payment?.method !== 'razorpay' || !['pending', 'failed'].includes(payment.status) ||
      payment.razorpayPaymentId || !isOrder(id) || !Number.isFinite(order.total) ||
      typeof order.orderNumber !== 'string' || !order.orderNumber.trim()) return false;
  try {
    const remote = await gateway('orders/' + id);
    if (!live(remote) || remote.id !== id || remote.receipt !== order.orderNumber ||
        remote.currency !== 'INR' || !validAmount(order, remote.amount) ||
        remote.amount_paid !== 0 || remote.amount_due !== remote.amount ||
        !Number.isSafeInteger(remote.attempts) || remote.attempts < 0 ||
        remote.status !== (remote.attempts === 0 ? 'created' : 'attempted')) return false;

    const list = await gateway('orders/' + id + '/payments');
    if (!live(list) || !Array.isArray(list.items) || list.count !== list.items.length ||
        list.count !== remote.attempts || new Set(list.items.map(p => p.id)).size !== list.count) return false;
    return list.items.every(p => live(p) && isPayment(p.id) && p.order_id === id &&
      p.currency === 'INR' && p.amount === remote.amount && p.status === 'failed' &&
      p.captured === false && (p.amount_refunded === undefined || p.amount_refunded === 0) &&
      p.refund_status == null);
  } catch {
    // A timeout, unreadable response or gateway outage cannot establish non-payment.
    return false;
  }
}

async function checkOrder(order) {
  const { razorpayOrderId, razorpayPaymentId } = order.payment;
  if (!isOrder(razorpayOrderId)) throw problem(400, 'Missing provider order.');
  let payment;
  if (razorpayPaymentId) {
    if (!isPayment(razorpayPaymentId)) throw problem(400, 'Invalid provider payment.');
    payment = await gateway('payments/' + razorpayPaymentId);
    if (payment?.id !== razorpayPaymentId) throw problem(409, 'Payment mismatch.');
  } else {
    // Browser was closed before the signed callback reached SNERA.
    const result = await gateway('orders/' + razorpayOrderId + '/payments');
    if (!Array.isArray(result?.items)) throw Object.assign(problem(503, 'Payment list unavailable.'), { reason:'invalid_provider_response' });
    const payments = result.items.filter(captured);
    if (payments.length > 1) throw problem(409, 'Multiple captured payments require review.');
    payment = payments[0];
  }
  if (!captured(payment)) return false;
  await record(order, payment, 'reconciliation');
  return true;
}


function errorReason(err) {
  const known = ['provider_reference_not_found', 'provider_reference_rejected', 'provider_access_denied',
    'provider_rate_limited', 'provider_unavailable', 'invalid_provider_response'];
  return known.includes(err.reason) ? err.reason
    : ['TimeoutError','AbortError'].includes(err.name) ? 'provider_timeout'
    : err.status === 409 ? 'payment_or_receipt_mismatch' : 'verification_unavailable';
}

// Expose only documented enum tokens to the operator; never return provider
// descriptions, metadata, IDs, buyer details or arbitrary string values.
const diagnosticValues = {
  code: new Set(['BAD_REQUEST_ERROR', 'GATEWAY_ERROR', 'SERVER_ERROR']),
  source: new Set(['customer', 'business', 'bank', 'gateway', 'internal']),
  step: new Set(['payment_authentication', 'payment_authorization', 'payment_capture',
    'payment_initiation', 'payment_processing']),
  method: new Set(['card', 'netbanking', 'wallet', 'emi', 'upi', 'bank_transfer',
    'cardless_emi', 'paylater', 'app']),
  reason: new Set(['payment_failed', 'payment_cancelled', 'payment_timed_out',
    'customer_cancelled', 'customer_dropped', 'bank_technical_error', 'bank_unavailable',
    'insufficient_funds', 'incorrect_otp', 'otp_expired', 'authentication_failed',
    'authorization_failed', 'payment_declined', 'payment_risk_check_failed',
    'card_declined', 'card_expired', 'card_not_enrolled', 'card_not_supported',
    'card_limit_exceeded', 'card_network_not_supported', 'international_transaction_not_allowed',
    'invalid_card_number', 'invalid_cvv', 'invalid_expiry_date', 'invalid_otp',
    'invalid_vpa', 'upi_timeout', 'transaction_limit_exceeded', 'amount_limit_exceeded',
    'bank_account_invalid', 'bank_account_validation_failed', 'payment_method_not_enabled',
    'payment_method_not_supported', 'payment_option_not_enabled', 'order_already_paid',
    'order_amount_mismatch', 'order_not_found', 'input_validation_failed',
    'invalid_request', 'invalid_id', 'api_key_invalid', 'authentication_error',
    'access_denied', 'request_timed_out', 'server_error']),
};
function diagnosticTokens(value = {}, prefix = '') {
  const tokens = {};
  for (const name of ['code', 'reason', 'source', 'step']) {
    const token = value?.[prefix + name];
    tokens[name] = token == null || token === '' ? 'unknown'
      : diagnosticValues[name].has(token) ? token : 'other';
  }
  return tokens;
}
async function readDiagnosticError(response) {
  const reader = response.body?.getReader?.();
  if (!reader) return diagnosticTokens();
  try {
    const chunks = []; let length = 0;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > 8192) return diagnosticTokens();
      chunks.push(Buffer.from(value));
    }
    return diagnosticTokens(JSON.parse(Buffer.concat(chunks).toString('utf8'))?.error);
  } catch { return diagnosticTokens(); }
  finally {
    try { await reader.cancel(); } catch { /* provider stream closed */ }
    reader.releaseLock();
  }
}
function diagnosticOrder(order) {
  const time = +new Date(order.createdAt);
  const valid = Number.isFinite(time) && time > 0 && time <= Date.now();
  return {
    orderNumber: /^SNR[0-9]{5,20}$/.test(order.orderNumber || '') ? order.orderNumber : null,
    orderCreatedAt: valid ? new Date(time).toISOString() : null,
    orderAgeDays: valid ? Math.floor((Date.now() - time) / 86400000) : null,
  };
}
function failedAttemptDetails(order, payments) {
  const failed = payments.filter(p => p.status === 'failed' && p.captured === false)
    .sort((a, b) => (Number(b.created_at) || 0) - (Number(a.created_at) || 0));
  return failed.slice(0, 3).map(p => {
    const valid = Number.isSafeInteger(p.created_at) && p.created_at > 0 &&
      p.created_at * 1000 <= Date.now() + 60000;
    return {
      ...diagnosticOrder(order), ...diagnosticTokens(p, 'error_'),
      method: p.method == null || p.method === '' ? 'unknown'
        : diagnosticValues.method.has(p.method) ? p.method : 'other',
      createdAt: valid ? new Date(p.created_at * 1000).toISOString() : null,
    };
  });
}

// Separate, operator-only incident check. Inspect existing provider references;
// no receipt writes, new payments, order changes, reminders or other audit jobs.
async function inspectOrder(order, failedAttempts) {
  const { razorpayOrderId, razorpayPaymentId } = order.payment || {};
  if (!isOrder(razorpayOrderId)) return 'missing_provider_order';
  let items;
  if (razorpayPaymentId) {
    if (!isPayment(razorpayPaymentId)) return 'invalid_provider_payment';
    const p = await gateway('payments/' + razorpayPaymentId, true);
    if (p?.id !== razorpayPaymentId) throw problem(409, 'Payment mismatch.');
    items = [p];
  } else {
    const list = await gateway('orders/' + razorpayOrderId + '/payments', true);
    if (!live(list) || !Array.isArray(list.items) || list.items.length > 100 ||
        (list.count !== undefined && list.count !== list.items.length)) {
      throw Object.assign(problem(503, 'Payment list unavailable.'), { reason:'invalid_provider_response' });
    }
    items = list.items;
  }
  if (!items.length) return 'no_payment_attempt';
  const matching = items.every(p => live(p) && isPayment(p.id) &&
    p.order_id === razorpayOrderId && p.currency === 'INR' && validAmount(order, p.amount));
  if (!matching || new Set(items.map(p => p.id)).size !== items.length) throw problem(409, 'Payment mismatch.');
  failedAttempts.push(...failedAttemptDetails(order, items));
  const captures = items.filter(captured);
  if (captures.length > 1) throw problem(409, 'Multiple captured payments require review.');
  if (captures.length === 1) {
    const { amount, refunded } = validateCaptured(order, captures[0]);
    if (refunded === amount) return 'matched_fully_refunded';
    if (refunded > 0) return 'matched_partially_refunded';
    return order.payment.status === 'paid' ? 'matched_capture_order_paid' : 'matched_capture_order_not_paid';
  }
  if (items.some(p => p.captured === true || ['captured','refunded'].includes(p.status))) {
    throw problem(409, 'Inconsistent capture status.');
  }
  if (items.some(p => p.status === 'authorized')) return 'authorized_not_captured';
  if (items.every(p => p.status === 'failed')) return 'failed_attempts_only';
  if (items.every(p => ['created','failed'].includes(p.status))) return 'uncompleted_attempts';
  throw Object.assign(problem(503, 'Payment state unavailable.'), { reason:'invalid_provider_response' });
}

async function inspectRecentPayments() {
  const readiness = paymentReadiness();
  const result = { ...readiness, checked: 0, outcomes: {}, failedAttempts: [], referenceErrors: [], orderOutcomes: [],
    limit: 12, failedAttemptsPerOrder: 3, checkedAt: new Date() };
  if (!readiness.reconciliation) return result;
  const orders = await Order.find({
    'payment.method':'razorpay', 'payment.razorpayOrderId': /^order_[A-Za-z0-9]+$/,
  }).sort({ _id:-1 }).select(fields + ' orderNumber').limit(result.limit).maxTimeMS(4000).lean();
  // Bounded parallelism and provider read timeout. Only order numbers and
  // allowlisted diagnostic tokens leave this function; no raw provider data.
  for (let i=0; i<orders.length; i+=3) {
    const outcomes = await Promise.all(orders.slice(i,i+3).map(async order => {
      const failedAttempts = [];
      try {
        const outcome = await inspectOrder(order, failedAttempts);
        return { outcome, failedAttempts, order };
      } catch (err) {
        const outcome = errorReason(err);
        return { outcome, order, failedAttempts: [], referenceError: {
          ...diagnosticOrder(order), outcome, ...diagnosticTokens(), ...(err.diagnostic || {}),
        } };
      }
    }));
    for (const { outcome, order, failedAttempts, referenceError } of outcomes) {
      result.checked++;
      result.orderOutcomes.push({...diagnosticOrder(order),outcome});
      result.outcomes[outcome]=(result.outcomes[outcome]||0)+1;
      result.failedAttempts.push(...failedAttempts);
      if (referenceError) result.referenceErrors.push(referenceError);
    }
  }
  return result;
}

async function reconcile() {
  const result = { configured: paymentReadiness().reconciliation, checked: 0, verified: 0, pending: 0, errors: 0 };
  if (!result.configured) return result;
  // A small recent window plus a persisted keyset scan. Abandoned checkouts
  // cannot permanently starve historical payments or missed refunds.
  const checkpoints = Order.db.collection('growthpaymentcheckpoints');
  const key = { _id: 'live-razorpay' };
  const cursor = await checkpoints.findOne(key);
  const filter = { 'payment.method': 'razorpay', 'payment.razorpayOrderId': /^order_[A-Za-z0-9]+$/ };
  const batch = (extra, limit) => Order.find({ ...filter, ...extra }).sort({ _id: -1 })
    .select(fields).limit(limit).maxTimeMS(4000).lean();
  const [newest, history] = await Promise.all([
    batch({}, 4), batch(cursor?.before ? { _id: { $lt: cursor.before } } : {}, 16),
  ]);
  const orders = new Map([...newest, ...history].map(order => [String(order._id), order]));
  for (const order of orders.values()) {
    result.checked++;
    try {
      if (await checkOrder(order)) result.verified++;
      else result.pending++;
    } catch (err) {
      result.errors++;
      // Aggregate fixed categories only. Never log payment IDs, raw responses,
      // keys, or buyer details; preserve an unresolved error rather than infer payment.
      const reason = errorReason(err);
      result.errorReasons ??= {};
      result.errorReasons[reason] = (result.errorReasons[reason] || 0) + 1;
    }
  }
  await checkpoints.updateOne(key, { $set: { before: history.length < 16 ? null : history.at(-1)._id } }, { upsert: true });
  return result;
}

module.exports = { paymentReadiness, webhook, reconcile, verifyOffline, isUnpaidForReminder, inspectRecentPayments };

