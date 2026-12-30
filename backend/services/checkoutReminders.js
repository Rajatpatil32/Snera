'use strict';
const mongoose = require('mongoose');
const { createHash, randomBytes } = require('node:crypto');
const Order = require('../models/Order');
const Receipt = require('../models/GrowthReceipt');
const mail = require('./email');
const payments = require('./growth/payments');
const { enquiryReferences, reminderProducts } = require('./checkoutReminderProducts');

const MINUTE = 60000;
const IDLE = 30 * MINUTE;
const DAY = 24 * 60 * MINUTE;
const jobs = () => mongoose.connection.collection('checkoutreminders');
const enabled = () => process.env.CHECKOUT_REMINDERS_ENABLED !== 'false' && mongoose.connection.readyState === 1;
const hash = s => createHash('sha256').update(s).digest('hex');
const validRecipient = email => typeof email === 'string' && email.length <= 254 && /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email);
const normalEmail = e => typeof e === 'string' ? e.trim().toLowerCase() : '';
const normalPhone = p => typeof p === 'string' ? p.replace(/\D/g, '').slice(-10) : '';
const open = { $in: ['waiting', 'pending'] };
const erase = { email: '', phone: '', tokenHash: '', due: '', name: '', items: '' };
const warn = () => console.warn('Checkout reminder unavailable');

// Only new storefront requests enter the queue. No backfill from customer history.
function requested(req) {
  // Accept the flag only from a new SNERA checkout, never from older clients.
  const origin = req.get('Origin');
  return ['https://snera.in', 'https://www.snera.in'].includes(origin) &&
    (req.body.checkoutReminder === true || req.body.checkoutReminder === 'true');
}

async function cancel({ email, phone }) {
  if (mongoose.connection.readyState !== 1) return;
  const conditions = [];
  if (normalEmail(email)) conditions.push({ _id: hash(normalEmail(email)) });
  if (normalPhone(phone).length === 10) conditions.push({ phone: normalPhone(phone) });
  if (!conditions.length) return;
  await jobs().updateMany({ $or: conditions, state: open }, { $set: { state:'cancelled' }, $unset: erase });
}

async function schedule({ kind, customer, requested, order, cartItems, started = new Date() }) {
  const email = normalEmail(customer.email);
  const phone = normalPhone(customer.phone);
  await cancel({ email, phone });
  if (!enabled() || requested !== true || !validRecipient(email) || !/^[6-9]\d{9}$/.test(phone)) return;
  if (kind === 'razorpay') {
    if (!order?._id || order.status !== 'pending' || order.payment?.method !== kind) return;
  } else if (kind !== 'whatsapp') return;

  const token = randomBytes(32).toString('hex');
  const row = {
    _id: hash(email), kind, email, phone, started, tokenHash: hash(token),
    state: order ? 'waiting' : 'pending', due: new Date(+started + IDLE),
    expires: new Date(+started + DAY), ...(order ? { orderId: order._id } : {
      name: typeof customer.name === 'string' ? customer.name.trim().slice(0, 80) : '',
      items: enquiryReferences(cartItems),
    }),
  };
  // Unique recipient key also caps repeated attempts to one submission per day.
  try {
    await jobs().replaceOne({ _id: row._id, $or: [
      { state: { $in:['cancelled','pending','waiting','suppressed'] }, started: { $lte: started } },
      { expires: { $lte: started } },
    ] }, row, { upsert:true });
    return token;
  } catch (e) {
    if (e.code !== 11000) throw e;
  }
}

// A merchant order without the gateway's order ID is never eligible.
async function arm(order) {
  if (!enabled() || !order?.payment?.razorpayOrderId || !order.updatedAt) return;
  const now = new Date();
  await jobs().updateOne({ orderId: order._id, state:'waiting', expires: { $gt:now } }, {
    $set: { state:'pending', providerId:order.payment.razorpayOrderId, orderUpdated:order.updatedAt,
      due: new Date(+now + IDLE) },
  });
}

async function touch(token, stop = false) {
  if (!enabled() || typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return false;
  const now = new Date();
  const result = await jobs().updateOne({ tokenHash:hash(token), state:open, expires:{ $gt:now } },
    stop ? { $set:{state:'cancelled'}, $unset:erase } : { $max:{ due:new Date(+now + IDLE) } });
  return !!result.matchedCount;
}

async function orderFor(job) {
  return Order.findOne({ _id:job.orderId, updatedAt:job.orderUpdated, status:'pending',
    'payment.method':'razorpay', 'payment.status':{ $in:['pending','failed'] },
    'payment.razorpayOrderId':job.providerId, 'payment.razorpayPaymentId':{ $in:[null,''] },
  }).select('orderNumber total customer.name customer.email customer.phone status payment ' +
    'items.productId items.qty items.size items.colour').lean();
}

// Repeat these checks after the provider read. A payment, order edit, admin response
// or newer checkout wins over a reminder, even when two workers are running.
async function unchanged(job) {
  const byContact = [{ phone:job.phone }, { email:job.email }];
  const changed = await mongoose.connection.collection('growthleads').findOne({
    $and: [{ $or:byContact }, { $or:[
      { updated: { $gt:job.started } }, { stage: { $ne:'New' } }, { callOnly:true },
      { approvedAt: { $exists:true } }, { orderNumber: { $exists:true } },
    ] }],
  }, { projection:{ _id:1 } });
  if (changed) return false;
  if (job.orderId && !(await orderFor(job))) return false;
  const others = await Order.find({
    $or:[{ 'customer.phone':job.phone }, { 'customer.email':job.email }],
  }).collation({locale:'en',strength:2}).select('_id updatedAt createdAt').lean();
  if (others.some(row => String(row._id) !== String(job.orderId) &&
    (row.createdAt >= job.started || row.updatedAt >= job.started))) return false;
  const ids = others.map(o => o._id);
  const paymentsToCheck = [{ orderId:{ $in:ids }, $or:[
    { verifiedAt:{ $gte:job.started } }, { paidAt:{ $gte:job.started } },
  ] }];
  if (job.orderId) paymentsToCheck.push({ orderId:job.orderId });
  return !(await Receipt.exists({ $or:paymentsToCheck }));
}

async function processDue(job) {
  const identity = { _id:job._id, tokenHash:job.tokenHash, state:'pending', due:job.due };
  const finish = state => jobs().updateOne(identity, { $set:{state}, $unset:erase });
  let { name, items } = job;
  let orderNumber;
  if (job.kind === 'razorpay') {
    const order = await orderFor(job);
    if (!order || normalEmail(order.customer.email) !== job.email || normalPhone(order.customer.phone) !== job.phone ||
        await Receipt.exists({ orderId:job.orderId }) || !(await payments.isUnpaidForReminder(order))) {
      await finish('suppressed');
      return;
    }
    name = order.customer.name;
    orderNumber = order.orderNumber;
    items = order.items;
  }
  const products = await reminderProducts(items);
  if (!await unchanged(job)) { await finish('cancelled'); return; }
  const now = new Date();
  if (!enabled() || job.expires <= now || job.due > now) return;
  // Commit the one allowed attempt before calling the mail service. Never retry
  // an ambiguous result or a process crash that might have followed delivery.
  const claimed = await jobs().updateOne(identity, { $set:{
    state:'sending', attemptedAt:now, expires:new Date(+now + DAY),
  }, $unset:erase });
  if (!claimed.modifiedCount) return;
  let state = 'uncertain';
  try {
    if (await mail.sendCheckoutReminder({email:job.email,kind:job.kind,name,products,...(orderNumber ? {orderNumber} : {})})) state = 'sent';
  } catch { console.warn('Checkout reminder delivery uncertain'); }
  await jobs().updateOne({ _id:job._id, state:'sending', attemptedAt:now }, { $set:{state} });
}

async function drain() {
  if (!enabled()) return;
  const now = new Date();
  const due = await jobs().find({ state:'pending', due:{ $lte:now }, expires:{ $gt:now } })
    .sort({ due:1 }).limit(20).toArray();
  for (const item of due) await processDue(item).catch(warn);
}

async function prepare() {
  await jobs().createIndexes([
    { key:{expires:1}, expireAfterSeconds:0 }, { key:{state:1,due:1} },
    { key:{tokenHash:1}, sparse:true }, { key:{phone:1}, sparse:true }, { key:{orderId:1}, sparse:true },
  ]);
}

let timer, running = false;
async function start() {
  if (timer || !enabled()) return;
  await prepare();
  async function tick() {
    if (running) return;
    running = true;
    try { await drain(); } catch { warn(); } finally { running = false; }
  }
  timer = setInterval(tick, 30000);
  timer.unref();
  tick();
}

module.exports = { requested, validRecipient, schedule, cancel, arm, touch, drain, prepare, start, warn };
