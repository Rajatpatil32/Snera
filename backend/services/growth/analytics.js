'use strict';

const { createHmac, randomBytes } = require('node:crypto');
const Order = require('../../models/Order');
const Receipt = require('../../models/GrowthReceipt');
const Event = require('../../models/GrowthEvent');

const DAY = 86400000;
const OPTIONS = { maxTimeMS: 8000, batchSize: 200 };
const channels = new Set(Event.schema.path('channel').enumValues);
const validSession = value => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
const range = (from, to) => from ? { $gte: from, $lt: to } : { $lt: to };
const percent = (part, whole) => whole ? Math.round(10000 * part / whole) / 100 : null;

// Fail the report, never publish a silently truncated KPI. The job runner can
// keep the last good snapshot and alert the operator if rollups are needed.
function checkSize(n, limit) {
  if (n > limit) throw new Error('Growth report exceeded the aggregation limit.');
}

// Guest checkout has no account ID. Use a run-specific digest of the normalised
// email, falling back to a phone number. No contact data or digest leaves here.
function buyerKey(customer, salt) {
  const email = String(customer?.email || '').trim().toLowerCase();
  const phone = String(customer?.phone || '').replace(/\D/g, '').replace(/^(?:91|0)(?=\d{10}$)/, '');
  const id = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? 'e:' + email
    : /^\d{10,15}$/.test(phone) ? 'p:' + phone : null;
  return id && createHmac('sha256', salt).update(id).digest('hex');
}

// The customer paid shipping separately. Product revenue excludes it and
// apportions partial refunds pro rata. Cumulative rounding preserves paise.
function addProducts(products, receipt) {
  const { order, netPaise, amountPaise } = receipt;
  let gross = 0;
  let allocated = 0;
  const counted = new Set();
  for (const item of order.items || []) {
    if (!Number.isSafeInteger(item.qty) || item.qty < 1 || !(item.price > 0)) continue;
    const price = Math.round(item.price * 100);
    if (!Number.isSafeInteger(price)) continue;
    const productId = item.productId ? String(item.productId) : null;
    const name = String(item.name || 'Unnamed item').slice(0, 180);
    const key = productId || 'legacy:' + name;
    const row = products.get(key) || { productId, name, units: 0, paidOrders: 0, revenuePaise: 0 };
    gross += price * item.qty;
    const share = Math.round(Math.min(gross, amountPaise) * netPaise / amountPaise);
    row.revenuePaise += share - allocated;
    row.units += item.qty;
    if (!counted.has(key)) row.paidOrders++;
    products.set(key, row);
    counted.add(key);
    allocated = share;
  }
  checkSize(products.size, 20000);
  return counted;
}

// Receipt creation already verifies live captures or an explicit offline
// receipt, and the database enforces unique orderId and method/reference.
// Payment flags alone never qualify, including legacy "paid" callbacks.
async function sales(from, to, daily = null) {
  const salt = randomBytes(32);
  const people = new Map();
  const products = new Map();
  const purchases = [];
  const seenOrders = new Set();
  const seenReceipts = new Set();
  let revenuePaise = 0, unidentifiedOrders = 0, excludedReceipts = 0;
  // Include earlier receipts to identify existing buyers. Never fetch their
  // order items or expose gateway IDs or customer contacts in the report.
  const rows = Receipt.collection.aggregate([
    { $match: { paidAt: { $lt: to }, netPaise: { $gt: 0 } } },
    { $lookup: { from: Order.collection.name, localField: 'orderId', foreignField: '_id', as: 'order' } },
    { $unwind: { path: '$order', preserveNullAndEmptyArrays: true } },
    { $project: {
      _id: 0, orderId: 1, paidAt: 1, amountPaise: 1, netPaise: 1, refundedPaise: 1, method: 1, reference: 1,
      'order.customer.email': 1, 'order.customer.phone': 1, 'order.createdAt': 1, 'order.growthSession': 1,
      'order.total': 1, 'order.status': 1, 'order.payment.status': 1, 'order.payment.method': 1,
      lines: { $cond: [daily ? false : from ? { $gte: ['$paidAt', from] } : true, { $map: {
        input: '$order.items', as: 'line', in: { productId: '$$line.productId', name: '$$line.name', price: '$$line.price', qty: '$$line.qty' },
      } }, []] },
    } },
  ], OPTIONS);
  let read = 0;
  for await (const row of rows) {
    checkSize(++read, 100000);
    const { order, paidAt, method, reference, orderId, amountPaise, netPaise, refundedPaise } = row;
    if (!paidAt || paidAt >= to || netPaise <= 0) continue;
    const receiptKey = method + ':' + reference;
    const inPeriod = !from || paidAt >= from;
    if (!order || !reference || !orderId || order.status === 'cancelled' || order.payment?.status === 'refunded' ||
        order.payment?.method !== method || !Number.isSafeInteger(netPaise) || !Number.isSafeInteger(refundedPaise) ||
        refundedPaise < 0 || amountPaise !== Math.round(order.total * 100) || netPaise + refundedPaise !== amountPaise ||
        seenOrders.has(String(orderId)) || seenReceipts.has(receiptKey)) {
      if (inPeriod) excludedReceipts++;
      continue;
    }
    seenOrders.add(String(orderId));
    seenReceipts.add(receiptKey);
    if (daily && !inPeriod) continue;
    const key = buyerKey(order.customer, salt);
    if (daily) {
      const day = daily[Math.floor((paidAt - from) / DAY)];
      day.orders++;
      if (key) day.buyers.add(key);
      else day.unknown++;
      continue;
    }
    if (key) {
      const buyer = people.get(key) || { previous: 0, current: 0 };
      if (inPeriod) buyer.current++;
      else buyer.previous++;
      people.set(key, buyer);
    } else if (inPeriod) unidentifiedOrders++;
    if (!inPeriod) continue;
    revenuePaise += netPaise;
    if (!Number.isSafeInteger(revenuePaise)) throw new Error('Invalid growth revenue total.');
    const lines = addProducts(products, { order: { items: row.lines }, amountPaise, netPaise });
    purchases.push({ session: order.growthSession, orderedAt: order.createdAt, netPaise, lines });
  }
  let payingCustomers = 0, firstTimeCustomers = 0, repeatCustomers = 0;
  for (const buyer of people.values()) {
    if (!buyer.current) continue;
    payingCustomers++;
    if (!buyer.previous) firstTimeCustomers++;
    if (buyer.previous + buyer.current > 1) repeatCustomers++;
  }
  return { purchases, metrics: {
    paidOrders: purchases.length, revenuePaise, payingCustomers, firstTimeCustomers, repeatCustomers,
    returningCustomers: payingCustomers - firstTimeCustomers, unidentifiedOrders, excludedReceipts,
    products: [...products.values()].sort(rank).slice(0, 12),
  } };
}

const rank = (a, b) => b.paidOrders - a.paidOrders || b.revenuePaise - a.revenuePaise ||
  (b.visitors || 0) - (a.visitors || 0) || (b.units || 0) - (a.units || 0);

// Legacy paid flags have no payment timestamp. This one diagnostic uses order
// creation time. Exclude orders with a receipt, even a fully refunded one.
async function unverified(from, to) {
  const [row] = await Order.collection.aggregate([
    { $match: { 'payment.status': 'paid', status: { $ne: 'cancelled' }, createdAt: range(from, to) } },
    { $lookup: { from: Receipt.collection.name, localField: '_id', foreignField: 'orderId', as: 'proof' } },
    { $match: { 'proof.0': { $exists: false } } },
    { $count: 'total' },
  ], OPTIONS).toArray();
  return row?.total || 0;
}

function source(row) {
  const channel = channels.has(row.channel) ? row.channel : 'other';
  const campaign = /^[a-z][a-z0-9_-]{1,39}$/.test(row.campaign || '') && !/\d{7}/.test(row.campaign) ? row.campaign : '';
  return { channel, campaign };
}

async function sessions(from, to) {
  // All events in one tab session carry the same first-touch attribution.
  const field = (kind, name) => ({ $cond: [{ $eq: ['$kind', kind] }, name, null] });
  const cursor = Event.collection.aggregate([
    { $match: { createdAt: range(from, to) } },
    { $sort: { createdAt: 1 } },
    { $group: {
      _id: '$session', firstVisit: { $min: field('visit', '$createdAt') }, last: { $max: '$createdAt' },
      channel: { $first: '$channel' }, campaign: { $first: '$campaign' }, kinds: { $addToSet: '$kind' },
      views: { $addToSet: field('product', '$productId') }, carts: { $addToSet: field('cart', '$productId') },
    } },
  ], OPTIONS);
  const seen = new Map();
  for await (const row of cursor) {
    if (!row.firstVisit || !validSession(row._id)) continue;
    checkSize(seen.size + 1, 100000);
    seen.set(row._id, { ...source(row), firstVisit: row.firstVisit, last: row.last, kinds: row.kinds,
      views: row.views.filter(Boolean).map(String), carts: new Set(row.carts.filter(Boolean).map(String)) });
  }
  return seen;
}

// One indexed batch per 500 old cart sessions, never a per-session database read.
// Even a pending order reached order placement. Track incomplete payments separately.
async function countAbandoned(candidates, to) {
  let abandoned = 0;
  for (let i = 0; i < candidates.length; i += 500) {
    const batch = candidates.slice(i, i + 500);
    const orders = await Order.collection.distinct('growthSession', {
      growthSession: { $in: batch }, createdAt: { $lt: to },
    }, { maxTimeMS: OPTIONS.maxTimeMS });
    abandoned += batch.length - orders.length;
  }
  return abandoned;
}

// A customer may finish paying in a later reporting window. Give the channel
// credit if its original consented visit is still retained, without adding a
// visitor to this window or inflating the session conversion denominator.
async function previousVisits(purchases, seen, from) {
  const prior = new Map();
  if (!from) return prior;
  const needed = [...new Set(purchases.filter(p => validSession(p.session) &&
    !(seen.get(p.session)?.firstVisit <= p.orderedAt)).map(p => p.session))];
  for (let i = 0; i < needed.length; i += 500) {
    const cursor = Event.collection.aggregate([
      { $match: { kind: 'visit', session: { $in: needed.slice(i, i + 500) }, createdAt: { $lt: from } } },
      { $sort: { createdAt: 1 } },
      { $group: { _id: '$session', firstVisit: { $first: '$createdAt' }, channel: { $first: '$channel' }, campaign: { $first: '$campaign' } } },
    ], OPTIONS);
    for await (const row of cursor) prior.set(row._id, { ...source(row), firstVisit: row.firstVisit });
  }
  return prior;
}

async function traffic(seen, purchases, from, to) {
  const sources = new Map(), campaigns = new Map(), pages = new Map(), linked = new Map();
  const pipeline = { visits: seen.size, product: 0, cart: 0, checkout: 0, whatsapp: 0, enquiry: 0, payment_attempt: 0, paid: 0 };
  let trackingStart = null, attributedOrders = 0;
  function credit({ channel, campaign }, purchase) {
    function add(group, key, dimensions) {
      const row = group.get(key) || { ...dimensions, visitors: channel === 'unattributed' ? null : 0, paidOrders: 0, revenuePaise: 0 };
      if (purchase) {
        row.paidOrders++;
        row.revenuePaise += purchase.netPaise;
      } else row.visitors++;
      group.set(key, row);
    }
    add(sources, channel, { channel });
    if (campaign) add(campaigns, channel + ':' + campaign, { channel, campaign });
  }
  const prior = await previousVisits(purchases, seen, from);
  for (const purchase of purchases) {
    const current = seen.get(purchase.session);
    const active = current && current.firstVisit <= purchase.orderedAt;
    const touch = active ? current : prior.get(purchase.session);
    if (touch && touch.firstVisit <= purchase.orderedAt) {
      credit(touch, purchase);
      attributedOrders++;
    } else credit({ channel: 'unattributed' }, purchase);
    if (active) {
      const bought = linked.get(purchase.session) || new Set();
      for (const productId of purchase.lines) bought.add(productId);
      linked.set(purchase.session, bought);
    }
  }
  const candidates = [];
  for (const [id, session] of seen) {
    if (!trackingStart || session.firstVisit < trackingStart) trackingStart = session.firstVisit;
    credit(session);
    for (const kind of session.kinds) {
      if (kind !== 'paid' && kind !== 'visits' && Object.hasOwn(pipeline, kind)) pipeline[kind]++;
    }
    if (!linked.has(id) && session.kinds.includes('cart') && to - session.last >= DAY) candidates.push(id);
    for (const productId of session.views) {
      const page = pages.get(productId) || { productId, visitors: 0, carts: 0, conversions: 0 };
      page.visitors++;
      if (session.carts.has(productId)) page.carts++;
      if (linked.get(id)?.has(productId)) page.conversions++;
      pages.set(productId, page);
    }
    checkSize(pages.size, 20000);
  }
  pipeline.paid = linked.size;
  if (!seen.size) for (const key of Object.keys(pipeline)) pipeline[key] = null;
  return {
    visitors: seen.size || null, organicVisitors: seen.size ? sources.get('organic_search')?.visitors || 0 : null,
    trackingStart, attributedOrders, linkedPaidSessions: pipeline.paid, conversionRate: percent(linked.size, seen.size),
    abandonedCarts: seen.size ? await countAbandoned(candidates, to) : null, pipeline,
    channels: [...sources.values()].sort(rank), campaigns: [...campaigns.values()].sort(rank).slice(0, 20),
    productFunnel: [...pages.values()].sort((a, b) => b.visitors - a.visitors).slice(0, 20),
  };
}

async function measure({ from = null, to = new Date(), spendPaise = null } = {}) {
  const valid = d => d instanceof Date && Number.isFinite(+d);
  if (!valid(to) || (from !== null && (!valid(from) || from >= to))) throw new RangeError('Invalid growth report dates');
  if (spendPaise !== null && (!Number.isSafeInteger(spendPaise) || spendPaise < 0)) throw new RangeError('Invalid acquisition spend');
  const [{ metrics, purchases }, unverifiedOrders, seen] = await Promise.all([
    sales(from, to), unverified(from, to), sessions(from, to),
  ]);
  const cacPaise = spendPaise !== null && metrics.firstTimeCustomers && !metrics.unidentifiedOrders && !unverifiedOrders
    ? Math.round(spendPaise / metrics.firstTimeCustomers) : null;
  return {
    from, to, ...metrics, unverifiedOrders, cacPaise, spendPaise,
    ...await traffic(seen, purchases, from, to),
  };
}

// Count a repeat buyer once per IST date. Keep buyer keys inside the request.
async function dailyBuyers(to = new Date()) {
  const offset = 330 * 60000;
  const from = new Date(Math.floor((+to + offset) / DAY) * DAY - offset - 7 * DAY);
  const days = Array.from({ length: 8 }, (_, i) => ({
    date: new Date(+from + offset + i * DAY).toISOString().slice(0, 10),
    orders: 0, buyers: new Set(), unknown: 0,
  }));
  const { metrics } = await sales(from, to, days);
  return {
    excluded: metrics.excludedReceipts,
    days: days.reverse().map(({ date, orders, buyers, unknown }) =>
      ({ date, orders, customers: buyers.size, unknown })),
  };
}

module.exports = { measure, dailyBuyers };
