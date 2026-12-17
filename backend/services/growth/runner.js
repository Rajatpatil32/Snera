'use strict';
const crypto = require('node:crypto');
const Product = require('../../models/Product');
const Collection = require('../../models/Collection');
const { Job, Report, Task } = require('../../models/Growth');
const { prepare, enabled, problem } = require('./access');
const { DAY, evaluate, executeOne, maintain, propose } = require('./workflow');
const { measure } = require('./analytics');
const { auditSite } = require('./siteAudit');
const { collect } = require('./connectors');
const { reconcile } = require('./payments');
const { plan } = require('./agents');

const ID = 'audit';
const MINUTE = 60000;
const LEASE = 10 * MINUTE;
const available = now => ({ $or: [{ leaseUntil: null }, { leaseUntil: { $lte: now } }] });

// Never treat a zero budget as proof of zero spend. A recorded cost ledger
// needs an explicitly covered interval, even when there are no costs.
function spendFor(from, to) {
  if (!from || !process.env.GROWTH_COSTS_JSON) return null;
  try {
    const { since, through, costs } = JSON.parse(process.env.GROWTH_COSTS_JSON);
    if (!(Date.parse(since) <= +from && Date.parse(through) >= +to) || !Array.isArray(costs)) return null;
    let amount = 0;
    for (const cost of costs) {
      const at = Date.parse(cost.at);
      if (!Number.isFinite(at) || !Number.isSafeInteger(cost.paise) || cost.paise < 0) return null;
      if (at >= +from && at < +to) amount += cost.paise;
    }
    return Number.isSafeInteger(amount) ? amount : null;
  } catch { return null; }
}

async function windows(now) {
  const seven = new Date(+now - 7 * DAY);
  const periods = {
    week: [seven, now], previous: [new Date(+now - 14 * DAY), seven],
    month: [new Date(+now - 30 * DAY), now], lifetime: [null, now],
  };
  const result = {};
  // Keep peak memory bounded on the existing small VPS.
  for (const [key, [from, to]] of Object.entries(periods)) {
    result[key] = await measure({ from, to, spendPaise: spendFor(from, to) });
  }
  return result;
}

async function ensureJob() {
  await Job.updateOne({ _id: ID }, { $setOnInsert: { nextAt: new Date() } }, { upsert: true });
}

async function requestRun(actor) {
  const now = new Date();
  await ensureJob();
  const changed = await Job.updateOne({
    _id: ID, $and: [available(now), {
      $or: [{ lastStarted: null }, { lastStarted: { $lte: new Date(+now - 10 * MINUTE) } }],
    }],
  }, { $set: { nextAt: now, requestedBy: actor, requestedAt: now } });
  if (!changed.matchedCount) throw problem(429, 'An audit is active or has run within the last ten minutes.');
}

async function runAudit(job, assertLease) {
  // Expire the optional order link alongside the event TTL. A raw update
  // deliberately leaves operational order timestamps and fulfilment intact.
  const Order = require('../../models/Order');
  await Order.collection.updateMany({ growthSession: { $exists: true }, createdAt: { $lt: new Date(Date.now() - 90 * DAY) } },
    { $unset: { growthSession: '' } });
  const reconciliation = await reconcile();
  const now = new Date();
  const recent = await Report.findOne().sort({ generatedAt: -1 }).select('sources').lean();
  const sources = { ...await collect(recent?.sources || {}) };
  await assertLease();
  const periods = await windows(now);
  await evaluate(now, measure);
  const past = await Task.find({ 'outcome.measuredAt': { $exists: true } })
    .sort({ completedAt: -1 }).select('agent kind title metric outcome').limit(40).lean();
  const history = past.map(t => ({ agent: t.agent, kind: t.kind, title: t.title, metric: t.metric, ...t.outcome }));
  const products = await Product.find({ isActive: true })
    .select('name slug category gender price comparePrice description fabric careInstructions sizes sizePricing soldSizes colorGroups images designMode designColors isActive isFeatured tags seo updatedAt')
    .sort({ _id: 1 }).limit(2001).maxTimeMS(10000).lean();
  if (products.length > 2000) throw new Error('Catalogue requires batched audits.');
  const collections = await Collection.find({ isActive: true })
    .select('name slug products description isActive group seo image').lean();
  await assertLease();
  sources.site = await auditSite(products, now);
  const result = await plan({ now, products, collections, sources, history, metrics: periods.week,
    previous: periods.previous, lifetime: periods.lifetime });
  await assertLease();
  const doc = new Report({
    generatedAt: now, actor: job.requestedBy || 'scheduler', sources, ...periods,
    reconciliation, agents: result.agents, strategy: result.strategy, audit: result.audit, ai: result.ai,
  });
  doc.taskCount = await propose(result.tasks, doc._id, now);
  await doc.save();
  return doc;
}

async function auditIfDue() {
  const now = new Date();
  const lease = crypto.randomUUID();
  const job = await Job.findOneAndUpdate({ _id: ID, nextAt: { $lte: now }, ...available(now) }, {
    $set: { lease, leaseUntil: new Date(+now + LEASE), lastStarted: now },
  }, { returnDocument: 'after' }).lean();
  if (!job) return false;
  async function renew() {
    const current = new Date();
    const claimed = await Job.updateOne({ _id: ID, lease, leaseUntil: { $gt: current } },
      { $set: { leaseUntil: new Date(+current + LEASE) } });
    if (!claimed.matchedCount) throw new Error('Audit no longer owned.');
  }
  const release = { lease: 1, leaseUntil: 1, requestedBy: 1, requestedAt: 1 };
  try {
    await runAudit(job, renew);
    await Job.updateOne({ _id: ID, lease }, {
      $set: { lastSuccess: new Date(), nextAt: new Date(+now + DAY), attempts: 0 },
      $unset: { ...release, lastError: 1 },
    });
  } catch (err) {
    const delay = Math.min(DAY, 15 * MINUTE * 2 ** Math.min(7, job.attempts || 0));
    await Job.updateOne({ _id: ID, lease }, {
      $set: { lastError: 'Audit failed. Last successful report retained. A retry is scheduled.',
        nextAt: new Date(Date.now() + delay) }, $inc: { attempts: 1 }, $unset: release,
    });
    throw err;
  }
  return true;
}

let loop;
let pending = false;
let initialised = false;
async function tick() {
  if (!enabled() || process.env.GROWTH_WORKER_DISABLED === 'true' || pending) return;
  pending = true;
  try {
    await prepare();
    if (!initialised) { await ensureJob(); initialised = true; }
    await maintain(new Date());
    // Atomic task claims, including across application restarts or processes.
    for (let i = 0; i < 3; i++) if (!await executeOne()) break;
    await auditIfDue();
  } catch (error) {
    // Avoid logging provider responses, order IDs, tokens or customer details.
    console.error('[growth] Worker cycle failed', error.name, Number(error.code) || '');
  } finally { pending = false; }
}
function start() {
  if (loop || !enabled() || process.env.GROWTH_WORKER_DISABLED === 'true') return;
  loop = setInterval(tick, MINUTE);
  loop.unref();
  setImmediate(tick);
  // Directory timeouts must never hold up the approval queue.
  const findLeads = () => require('./discovery').discover().catch(() => console.warn('Prospect search unavailable'));
  setInterval(findLeads, 5 * MINUTE).unref();
  setImmediate(findLeads);
}
module.exports = { start, tick, requestRun, ensureJob, auditIfDue, windows, spendFor };
