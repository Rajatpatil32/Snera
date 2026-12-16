'use strict';
const crypto = require('node:crypto');
const { Task } = require('../../models/Growth');
const Order = require('../../models/Order');
const Receipt = require('../../models/GrowthReceipt');
const { permissions, problem, enabled } = require('./access');
const payments = require('./payments');
const publishing = require('./publish');

const DAY = 86400000;
const digest = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const target = (mode, payload) => mode === 'instagram' ? process.env.GROWTH_INSTAGRAM_ID
  : mode === 'seo' ? String(payload.productId) : mode === 'receipt' ? payload.orderId : 'manual';

function approval(task) {
  const { _id, kind, mode, payload, scheduledFor, expiresAt, title } = task;
  return digest([_id, kind, mode, payload, scheduledFor, expiresAt, title, task.target,
    mode === 'seo' ? digest(process.env.GROWTH_REBUILD_HOOK_URL || '') : '']);
}

function checkTarget(task) {
  const current = task.kind === 'receipt' ? 'receipt' : publishing.mode(task.kind, task.payload);
  if (current !== task.mode || target(current, task.payload) !== task.target) {
    throw problem(409, 'Integration changed. Reject this task and run a new audit.');
  }
}

async function propose(drafts, reportId, now) {
  let added = 0;
  for (const draft of drafts.slice(0, 32)) {
    const { agent, kind, title, reason, priority, metric } = draft;
    if (!['seo','social','action'].includes(kind) || !title || !draft.payload) continue;
    // An agent may propose content. It cannot set approval state, credentials,
    // a publishing account or any payment data.
    const payload = JSON.parse(JSON.stringify(draft.payload));
    const mode = publishing.mode(kind, payload);
    const scheduledFor = draft.scheduledFor ? new Date(draft.scheduledFor) : now;
    if (!Number.isFinite(+scheduledFor) || scheduledFor - now > 31 * DAY) continue;
    const destination = target(mode, payload);
    // Each channel has one calendar slot. A fresh product ranking, weekly
    // rollover or newly connected publisher must not create a second post.
    const fingerprint = kind === 'social'
      ? digest([kind, payload.channel || 'instagram', scheduledFor.toISOString()])
      : digest([agent, kind, mode, destination, title, payload.productId || '', Math.floor(+now / (7 * DAY))]);
    // Avoid everyday repeats and overlapping approvals for the same item.
    const outstanding = { agent, kind, mode, target: destination, title,
      status: { $in: ['approved','pending','running','uncertain'] } };
    if (payload.productId) outstanding['payload.productId'] = payload.productId;
    if (kind === 'social') outstanding.scheduledFor = scheduledFor;
    if (await Task.exists(outstanding)) continue;
    try {
      await Task.create({
        reportId, agent, kind, mode, target: destination, title, reason, priority, metric,
        payload, fingerprint, scheduledFor,
        expiresAt: new Date(Math.max(+scheduledFor, +now) + (kind === 'social' ? DAY : 7 * DAY)),
        log: [{ action: 'proposed', actor: agent, at: now }],
      });
      added++;
    } catch (e) {
      if (e.code !== 11000) throw e;
    }
  }
  return added;
}

async function proposeReceipt(body, actor) {
  const { orderId, amountPaise, paidAt, reference } = body || {};
  if (typeof orderId !== 'string' || !/^[0-9a-f]{24}$/i.test(orderId) ||
      typeof reference !== 'string' || !/^[a-z0-9][a-z0-9._/-]{3,79}$/i.test(reference.trim()) ||
      typeof paidAt !== 'string' || !/T.+(?:Z|[+-]\d\d:\d\d)$/.test(paidAt) ||
      !Number.isSafeInteger(amountPaise) || amountPaise <= 0 || !Number.isFinite(Date.parse(paidAt)) ||
      Date.parse(paidAt) > Date.now()) throw problem(400, 'Check order ID, receipt reference, total and date.');
  const order = await Order.findById(orderId).select('payment.method payment.status orderNumber status total createdAt').lean();
  if (!order || !['cod','whatsapp'].includes(order.payment?.method) || order.status === 'cancelled' ||
      order.payment.status === 'refunded' || amountPaise !== Math.round(order.total * 100) ||
      +new Date(paidAt) < +order.createdAt || await Receipt.exists({ orderId })) {
    throw problem(409, 'Check the order method, status, time, total and previous receipts.');
  }
  const now = new Date();
  const payload = { orderId: String(order._id), amountPaise, paidAt: new Date(paidAt).toISOString(),
    reference: reference.trim().toUpperCase(), method: order.payment.method };
  return Task.create({
    title: 'Verify payment for ' + order.orderNumber, priority: 5, agent: 'analytics',
    kind: 'receipt', mode: 'receipt', target: payload.orderId, status: 'pending', payload,
    reason: 'Check the actual payment receipt before confirming this offline payment.',
    scheduledFor: now, expiresAt: new Date(+now + DAY), fingerprint: digest([payload, now]),
    log: [{ action: 'submitted', actor, at: now }],
  });
}

async function decide(id, action, version, actor) {
  if (!/^[a-f\d]{24}$/i.test(id) || !['approve','reject','complete'].includes(action) ||
      typeof version !== 'string' || !Number.isFinite(Date.parse(version))) throw problem(400, 'Invalid review.');
  const now = new Date();
  const match = { _id: id, updatedAt: new Date(version), expiresAt: { $gt: now } };
  if (action === 'complete') Object.assign(match, { status: 'approved', mode: 'manual' });
  else match.status = action === 'reject' ? { $in: ['pending','approved'] } : 'pending';
  const task = await Task.findOne(match).lean();
  if (!task) throw problem(409, 'Task has changed or expired. Refresh before reviewing.');
  const set = {};
  if (action === 'approve') {
    checkTarget(task);
    Object.assign(set, { status: 'approved', approvedBy: actor.adminId, approvedUser: actor.id,
      approvedAt: now, approvalHash: approval(task) });
  } else if (action === 'reject') {
    set.status = 'rejected';
  } else {
    if (!task.approvalHash || task.approvalHash !== approval(task)) throw problem(409, 'Approved content changed.');
    Object.assign(set, { status: 'completed', completedAt: now, result: { message: 'Marked complete by an admin.' } });
  }
  const changed = await Task.updateOne({ ...match, status: task.status }, {
    $set: set, $push: { log: { action, actor: actor.adminId, at: now } },
  });
  if (!changed.modifiedCount) throw problem(409, 'Another admin reviewed this task. Refresh.');
  return set.status;
}

async function executeOne(now = new Date()) {
  if (!enabled()) return false;
  const task = await Task.findOneAndUpdate({
    status: 'approved', mode: { $in: ['receipt','instagram','seo'] },
    scheduledFor: { $lte: now }, expiresAt: { $gt: now },
  }, {
    $set: { status: 'running', startedAt: now },
    $push: { log: { action: 'started', actor: 'worker', at: now } },
  }, { sort: { priority: -1, scheduledFor: 1 }, returnDocument: 'after' }).lean();
  if (!task) return false;
  const updates = {};
  let dispatched = false;
  try {
    const access = await permissions({ id: task.approvedUser, adminId: task.approvedBy });
    if (!access?.canApprove || !task.approvalHash || task.approvalHash !== approval(task)) {
      throw problem(403, 'Approval no longer valid.');
    }
    checkTarget(task);
    dispatched = true;
    if (task.kind === 'receipt') {
      await payments.verifyOffline(task.payload, task.approvedBy);
      updates.result = { message: 'Offline payment recorded. Included in the next report.' };
    } else {
      updates.result = await publishing.execute(task);
    }
    updates.status = 'completed';
    updates.completedAt = new Date();
  } catch (error) {
    updates.status = error.uncertain || (dispatched && !error.status && !error.publicMessage) ? 'uncertain' : 'failed';
    updates.result = { message: error.publicMessage || (updates.status === 'uncertain'
      ? 'Check the provider before taking any further action.' : 'Action failed. Review the evidence and configuration.') };
  }
  await Task.updateOne({ _id: task._id, status: 'running' }, {
    $set: updates, $push: { log: { action: updates.status, actor: 'worker', at: new Date() } },
  });
  return true;
}

async function maintain(now) {
  await Task.updateMany({ status: { $in: ['pending','approved'] }, expiresAt: { $lte: now } },
    { $set: { status: 'expired' }, $push: { log: { action: 'expired', actor: 'worker', at: now } } });
  // No automatic retry after a crash between an external side effect and
  // its acknowledgement. The provider may already have published the post.
  await Task.updateMany({ status: 'running', startedAt: { $lt: new Date(+now - 15 * 60000) } }, {
    $set: { status: 'uncertain', result: { message: 'Interrupted. Check the provider manually.' } },
    $push: { log: { action: 'uncertain', actor: 'worker', at: now } },
  });
}

// Compare like-for-like seven day windows around completion. Changes are
// observational, never evidence that one task caused the change.
async function evaluate(now, measure) {
  const due = await Task.find({ status: 'completed', kind: { $ne: 'receipt' }, outcome: { $exists: false },
    completedAt: { $lte: new Date(+now - 7 * DAY), $gte: new Date(+now - 80 * DAY) } })
    .sort({ completedAt: 1 }).limit(4).lean();
  for (const task of due) {
    const at = +task.completedAt;
    const metric = ['paidOrders','conversionRate','repeatCustomers','attributedOrders','revenuePaise',
      'abandonedCarts','payingCustomers'].includes(task.metric) ? task.metric : 'paidOrders';
    const before = await measure({ from: new Date(at - 7 * DAY), to: task.completedAt });
    const after = await measure({ from: task.completedAt, to: new Date(at + 7 * DAY) });
    await Task.updateOne({ _id: task._id, outcome: { $exists: false } }, {
      $set: { outcome: { metric, before: before[metric] ?? null, after: after[metric] ?? null, measuredAt: now } },
    });
  }
}
module.exports = { approval, propose, proposeReceipt, decide, executeOne, evaluate, maintain, DAY };
